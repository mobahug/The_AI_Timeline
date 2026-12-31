/* The to-do list. Rules can say that something needs a person, never what to
   write, so this keeps one GitHub issue up to date with what is waiting:
   stories several publishers carry that no card covers, dates that have
   passed, forecasts and scenarios that fall due, and quotes no longer on the
   pages they cite. It changes nothing on the board.

     npm run desk                      print the list
     npm run desk -- --quotes=<file>   and read check:quotes output from a file
     npm run desk -- --issue           update the issue (the desk workflow)

   Without --quotes the issue keeps the quotes section it has: that check reads
   over a thousand pages and runs once a week. */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { sameStory, storiesOf } from '../src/lib/news';
import type { Story } from '../src/lib/news';
import type { EventRaw, Prediction, Watch } from '../src/lib/types';
import { publishedNews } from './pages-news';
import { ORIGIN } from './site';

export const TITLE = 'Editorial desk: what is waiting for a person';
const OPEN = '<!-- quotes -->';
const CLOSE = '<!-- /quotes -->';
const DAY = 86400_000;

/** A publisher's words as plain text in an issue: no mention, reference, link
 *  or markup of theirs may take effect. */
export const plain = (s: string): string => s.replace(/\s+/g, ' ').replace(/[\\`*_{}[\]()<>#+!|~&:]/g, '\\$&').replace(/@/g, '@\u200b');
const address = (url: string): string => new URL(url).href.replace(/[<>\s]/g, encodeURIComponent).replace(/\(/g, '%28').replace(/\)/g, '%29');

/** The card that seems to cover a story: dated within ten days of it, and
 *  titled, or citing an article titled, in much the same words. */
export function coveredBy(story: Story, events: EventRaw[]): EventRaw | undefined {
  const when = Date.parse(story[0].published);
  return events.find((e) => e.date?.length === 10 && Math.abs(Date.parse(e.date) - when) <= 10 * DAY &&
    [e.title, ...(e.sources || []).map((s) => s.title || '')].some((t) => story.some((h) => sameStory(t, h.title))));
}

/** Quotes that check:quotes could not find, by the record they are on. A page
 *  it could not read is no finding: publishers turn GitHub's machines away. */
export function lostQuotes(output: string): { id: string; line: string }[] {
  const out: { id: string; line: string }[] = [];
  let id = '';
  for (const line of output.split('\n')) {
    if (/^[a-z0-9]+(-[a-z0-9]+)*$/.test(line)) id = line;
    else if (line.startsWith('  ✗  ')) out.push({ id, line: line.slice(5) });
  }
  return out;
}

export interface Waiting { stories: Story[]; watch: Watch[]; predictions: Prediction[]; scenarios: EventRaw[] }

export function waiting(day: string, stories: Story[], events: EventRaw[], watch: Watch[], predictions: Prediction[]): Waiting {
  const year = Number(day.slice(0, 4));
  return {
    stories: stories.filter((s) => s.length > 1 && !coveredBy(s, events)),
    watch: watch.filter((w) => w.date && w.date < day.slice(0, w.date.length)),
    predictions: predictions.filter((p) => p.verdict === 'open' && p.by < year),
    scenarios: events.filter((e) => e.confidence && e.year < year)
  };
}

const section = (title: string, rows: string[]): string => rows.length ? '## ' + title + '\n\n' + rows.map((r) => '- [ ] ' + r).join('\n') + '\n' : '';
const card = (id: string): string => ORIGIN + 'card/' + id + '/';

export function quotesSection(lost: { id: string; line: string }[]): string {
  return section('Quotes no longer on their pages', lost.map((q) => '`' + q.id + '` — ' + plain(q.line)));
}

/** The issue's text, or nothing if nothing waits. */
export function bodyOf(w: Waiting, quotes: string): string {
  const lists = [
    section('Stories without a card', w.stories.map((s) => s.map((h, i) => '[' + plain(i ? h.publisher : h.title + ' (' + h.publisher + ')') + '](' + address(h.url) + ')').join(' · '))),
    section('Dates that have passed', w.watch.map((x) => x.date + ' — ' + plain(x.what) + ' [Card](' + card(x.event) + ')')),
    section('Predictions due a verdict', w.predictions.map((p) => plain(p.title) + ' (' + p.by + ') [Open](' + ORIGIN + 'prediction/' + p.id + '/)')),
    section('Scenarios whose year has passed', w.scenarios.map((e) => plain(e.title) + ' (' + e.year + ') [Open](' + card(e.id) + ')'))
  ].filter(Boolean);
  if (!lists.length && !quotes.trim()) return '';
  return ['Kept by the [desk workflow](https://github.com/mobahug/The_AI_Timeline/actions/workflows/desk.yml). It rewrites this text, so ticks and edits here do not last; an item leaves when the board deals with it. Stories are grouped by the words their headlines share and nobody has checked them.\n',
    ...lists, OPEN + '\n' + quotes.trim() + '\n' + CLOSE + '\n'].join('\n');
}

/** The quotes section an issue already has. */
export function keptQuotes(body: string): string {
  const from = body.indexOf(OPEN);
  const to = body.indexOf(CLOSE);
  return from >= 0 && to > from ? body.slice(from + OPEN.length, to).trim() : '';
}

interface Issue { number: number; title: string; body: string | null; pull_request?: unknown }

async function run() {
  const load = async <T>(file: string): Promise<T> => JSON.parse(await readFile(new URL('../data/' + file, import.meta.url), 'utf8')) as T;
  const events = await load<EventRaw[]>('events.json');
  const { watch } = await load<{ watch: Watch[] }>('watch.json');
  const { predictions } = await load<{ predictions: Prediction[] }>('predictions.json');
  const { headlines } = await publishedNews(Date.now());
  const now = waiting(new Date().toISOString().slice(0, 10), storiesOf(headlines), events, watch, predictions);

  const file = process.argv.find((a) => a.startsWith('--quotes='))?.slice('--quotes='.length);
  let quotes: string | null = null;
  if (file) {
    const output = await readFile(file, 'utf8');
    // The check ends with its count; without one it was cut short.
    if (!/^\d+ quotes?: \d+ found/m.test(output)) throw new Error('The quote check did not finish.');
    quotes = quotesSection(lostQuotes(output));
  }

  if (!process.argv.includes('--issue')) {
    console.log(bodyOf(now, quotes || '') || 'Nothing is waiting.');
    return;
  }
  const { GITHUB_TOKEN, GITHUB_REPOSITORY } = process.env;
  if (!GITHUB_TOKEN || !GITHUB_REPOSITORY) throw new Error('--issue is for the desk workflow.');
  const api = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
    const res = await fetch('https://api.github.com/repos/' + GITHUB_REPOSITORY + path, {
      method, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20_000),
      headers: { Authorization: 'Bearer ' + GITHUB_TOKEN, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }
    });
    if (!res.ok) throw new Error(method + ' ' + path + ': HTTP ' + res.status);
    return await res.json() as T;
  };
  // Only an issue this workflow opened: anyone may open one with its title.
  const open = await api<Issue[]>('GET', '/issues?state=open&per_page=100&creator=' + encodeURIComponent('github-actions[bot]'));
  const issue = open.find((i) => i.title === TITLE && !i.pull_request);
  const body = bodyOf(now, quotes ?? keptQuotes(issue?.body || ''));
  if (issue && !body) {
    await api('PATCH', '/issues/' + issue.number, { state: 'closed', body: 'Nothing is waiting.' });
    console.log('Nothing is waiting. Closed the issue.');
  } else if (issue && body !== issue.body) {
    await api('PATCH', '/issues/' + issue.number, { body });
    console.log('Updated the issue.');
  } else if (!issue && body) {
    await api('POST', '/issues', { title: TITLE, body });
    console.log('Opened the issue.');
  } else console.log('Nothing has changed.');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run().catch((error) => { console.error(error instanceof Error ? error.message : String(error)); process.exitCode = 1; });
}
