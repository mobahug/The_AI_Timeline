// Refresh the local text used beside Wikipedia citations. The photographs
// have their own source list in data/photos.json.
import { readFile, writeFile } from 'node:fs/promises';
import { citedTitle } from '../src/lib/citation';
import type { EventRaw, WikiCache, WikiPage } from '../src/lib/types';
import { span } from '../data/threads.json';

const output = new URL('../public/wiki-cache.json', import.meta.url);
const events = JSON.parse(await readFile(new URL('../data/events.json', import.meta.url), 'utf8')) as EventRaw[];
const titles = new Set(events.filter(e => e.year <= span.now).map(e => citedTitle(e.url)).filter(t => t !== null));
const previous = await readFile(output, 'utf8').catch((error: NodeJS.ErrnoException) => {
  if (error.code === 'ENOENT') return '{}';
  throw error;
});
const cache = JSON.parse(previous) as WikiCache;

const UA = 'the-ai-timeline/1.0 (https://github.com/mobahug/The_AI_Timeline)';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Wikimedia requests at most one call per 250 ms. Respect a 429 and
// leave the last good cache in place when a publisher is unavailable.
const GAP_MS = 250;
let nextAt = 0;
let halted = false;
async function ask(url: string): Promise<Response> {
  for (let tries = 1; ; tries++) {
    if (halted) throw new Error('not asked, Wikimedia wants a pause');
    const wait = nextAt - Date.now();
    if (wait > 0) await sleep(wait);
    nextAt = Date.now() + GAP_MS;
    const res = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(10_000) });
    if (res.status !== 429) return res;
    await res.body?.cancel();
    const pause = (Number(res.headers.get('retry-after')) || 5) * 1000;
    if (tries === 3 || pause > 30_000) {
      halted = true;
      console.warn('Wikimedia asked for a pause; no more requests this run');
      throw new Error('429');
    }
    nextAt = Date.now() + pause;
  }
}

const summary = async (title: string): Promise<WikiPage> => {
  const res = await ask('https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(title.replace(/ /g, '_')));
  if (!res.ok) { await res.body?.cancel(); throw new Error(String(res.status)); }
  const page = await res.json() as { extract?: string };
  if (!page.extract?.trim()) throw new Error('Empty extract for ' + title);
  return { extract: page.extract };
};

// Process in a stable order. Only replace the cache after all missing
// citations have been retrieved, so failures never erase any evidence.
const next: WikiCache = Object.create(null);
let fetched = 0;
for (const title of [...titles].sort()) {
  const extract = cache[title]?.extract;
  if (extract) next[title] = { extract };
  else {
    next[title] = await summary(title);
    fetched++;
  }
}
const json = JSON.stringify(next) + '\n';
if (json !== previous) await writeFile(output, json);
console.log(Object.keys(next).length + ' cited articles, ' + fetched + ' new extracts.');
