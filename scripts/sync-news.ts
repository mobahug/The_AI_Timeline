import { readFile, rename, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { collectNews, feeds } from './news';
import type { Headline } from './news';
import type { EventRaw } from '../src/lib/types';

const file = fileURLToPath(new URL('../data/news.json', import.meta.url));
const events = JSON.parse(await readFile(new URL('../data/events.json', import.meta.url), 'utf8')) as EventRaw[];
const snapshot = await readFile(file, 'utf8');
const previous = JSON.parse(snapshot) as Headline[];
const dry = process.argv.includes('--dry-run');

try {
  const { picks, warnings } = await collectNews(events, previous, Date.now());
  for (const warning of warnings) console.warn(warning);
  console.log((feeds.length - warnings.length) + ' of ' + feeds.length + ' feeds available');
  for (const p of picks) console.log([p.published.slice(0, 10), p.publisher, p.title, p.url].join(' · '));
  const next = JSON.stringify(picks, null, 2) + '\n';
  if (next === snapshot) console.log('News is unchanged.');
  else if (dry) console.log('Preview only. Run npm run news:sync to refresh the headlines.');
  else {
    const temporary = file + '.' + process.pid + '.tmp';
    await writeFile(temporary, next, { flag: 'wx' });
    await rename(temporary, file);
    console.log('Updated data/news.json. The event record is unchanged.');
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
