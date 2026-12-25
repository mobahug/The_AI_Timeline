import { appendFile, readFile, rename, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { collectNews, feeds } from './news';
import { prepareNews } from './pages-news';
import type { Headline } from './news';
import type { EventRaw } from '../src/lib/types';

const file = fileURLToPath(new URL('../data/news.json', import.meta.url));
const events = JSON.parse(await readFile(new URL('../data/events.json', import.meta.url), 'utf8')) as EventRaw[];
const snapshot = await readFile(file, 'utf8');
const committed = JSON.parse(snapshot) as Headline[];
const dry = process.argv.includes('--dry-run');
const pages = process.argv.includes('--pages');

async function run() {
  const now = Date.now();
  const { GITHUB_SHA, GITHUB_OUTPUT, GITHUB_STEP_SUMMARY, GITHUB_EVENT_NAME, REFRESH_NEWS } = process.env;
  const mode = GITHUB_EVENT_NAME === 'push' ? 'push' : REFRESH_NEWS === 'false' ? 'offline' : 'refresh';
  if (pages && (dry || !GITHUB_SHA || !GITHUB_OUTPUT)) throw new Error('Use news:check for a local preview.');
  const { picks, warnings, publish } = pages
    ? await prepareNews({ mode, revision: GITHUB_SHA!, committed, events, now })
    : { ...await collectNews(events, committed, now), publish: false };

  for (const warning of warnings) console.warn(warning);
  if (pages) {
    // Only the boolean publish decision goes to the workflow. Do not copy
    // publisher-controlled titles, URLs or markup into runner commands.
    const message = [
      mode === 'refresh' ? 'Checked ' + feeds.length + ' publisher feeds.' :
        mode === 'push' ? 'Carried forward current headlines.' : 'Using the checked-in edition.',
      picks.length + (picks.length === 1 ? ' headline' : ' headlines') + ' selected with ' + warnings.length + (warnings.length === 1 ? ' warning.' : ' warnings.'),
      publish ? 'Ready for release checks.' : 'Already live. Skipping the build and deployment.'
    ].join(' ');
    console.log(message);
    if (GITHUB_STEP_SUMMARY) await appendFile(GITHUB_STEP_SUMMARY, message + '\n');
    if (!publish) {
      await appendFile(GITHUB_OUTPUT!, 'publish=false\n');
      return;
    }
  } else {
    console.log((feeds.length - warnings.length) + ' of ' + feeds.length + ' feeds available');
    for (const p of picks) console.log([p.published.slice(0, 10), p.publisher, p.title, p.url].join(' · '));
  }

  const next = JSON.stringify(picks, null, 2) + '\n';
  if (next === snapshot) console.log('News is unchanged.');
  else if (dry) console.log('Preview only. Run npm run news:sync to refresh the headlines.');
  else {
    const temporary = file + '.' + process.pid + '.tmp';
    await writeFile(temporary, next, { flag: 'wx' });
    await rename(temporary, file);
    console.log('Updated data/news.json. The event record is unchanged.');
  }
  if (pages) await appendFile(GITHUB_OUTPUT!, 'publish=true\n');
}

run().catch(error => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
