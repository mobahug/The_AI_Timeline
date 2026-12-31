// Feed contents are untrusted. Only a title, an allowed article address,
// the publisher name from this table and a UTC timestamp reach the website.
import { SaxesParser } from 'saxes';
import { decodeHTML } from 'entities';
import { storiesOf } from '../src/lib/news';
import type { Headline } from '../src/lib/news';
import type { EventRaw } from '../src/lib/types';

/** `articles` is where a publisher's stories live, if not beside its feed;
 *  `leaveOut` the sections that are opinion or culture and not news. */
export interface Feed { publisher: string; url: string; articles?: string; leaveOut?: RegExp }
export const feeds: Feed[] = [
  { publisher: 'MIT Technology Review', url: 'https://www.technologyreview.com/topic/artificial-intelligence/feed' },
  { publisher: 'MIT News', url: 'https://news.mit.edu/rss/topic/artificial-intelligence2' },
  { publisher: 'Ars Technica', url: 'https://arstechnica.com/ai/feed/' },
  { publisher: 'TechCrunch', url: 'https://techcrunch.com/category/artificial-intelligence/feed/' },
  { publisher: 'WIRED', url: 'https://www.wired.com/feed/tag/ai/latest/rss' },
  { publisher: 'BBC', url: 'https://feeds.bbci.co.uk/news/technology/rss.xml', articles: 'https://www.bbc.co.uk' },
  { publisher: 'The Guardian', url: 'https://www.theguardian.com/technology/artificialintelligenceai/rss', leaveOut: /^\/(commentisfree|culture|books|film|music|stage|tv-and-radio|games|lifeandstyle|fashion|food|travel|artanddesign|news\/audio|technology\/audio|[a-z-]+\/(ng-interactive|audio|gallery))\// },
  { publisher: 'OpenAI', url: 'https://openai.com/news/rss.xml' },
  { publisher: 'Google DeepMind', url: 'https://deepmind.google/blog/rss.xml' },
  { publisher: 'Google', url: 'https://blog.google/innovation-and-ai/technology/ai/rss/' },
  { publisher: 'Hugging Face', url: 'https://huggingface.co/blog/feed.xml' }
];
export type { Headline };
export type Source = Pick<EventRaw, 'url' | 'sources' | 'title'>;
const MAX_BYTES = 3_000_000;
const TWO_WEEKS = 14 * 86400_000;
/** Stories only one publisher carries; a story others confirm is not counted. */
const PER_PUBLISHER = 3;
export const MAX_HEADLINES = 24;

export function articleUrl(raw: string, feed?: Feed): string | null {
  if (!raw || raw.length > 1500 || /[\u0000-\u0020\\]/.test(raw)) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    if (feed && (url.origin !== new URL(feed.articles || feed.url).origin || url.pathname === '/' || feed.leaveOut?.test(url.pathname))) return null;
    url.hash = '';
    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_.+|fbclid|gclid|mc_cid|mc_eid|ref_src|at_medium|at_campaign)$/i.test(key)) url.searchParams.delete(key);
    }
    url.searchParams.sort();
    return url.href;
  } catch {
    return null;
  }
}

function validTitle(raw: string): string | null {
  const title = decodeHTML(raw).normalize('NFC').replace(/\s+/g, ' ').trim();
  // Prefer discarding markup and directional overrides to guessing what a
  // reader was supposed to see. Rendering uses ordinary React text nodes.
  if (title.length < 10 || title.length > 190 || /[<>\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(title)) return null;
  return title;
}

/** RSS 2.0. Read only immediate children of channel/item, including CDATA. */
export function parseFeed(feed: Feed, xml: string): Headline[] {
  if (Buffer.byteLength(xml) > MAX_BYTES) throw new Error('Feed is too large');
  const parser = new SaxesParser();
  const items: Headline[] = [];
  const stack: string[] = [];
  let row: { title: string; link: string; pubdate: string } | null = null;
  let count = 0;
  parser.on('doctype', () => { throw new Error('A feed cannot declare a DTD'); });
  parser.on('opentag', tag => {
    stack.push(tag.name.toLowerCase());
    if (stack.length > 40) throw new Error('Invalid XML depth');
    if (stack.length === 3 && stack.join('/') === 'rss/channel/item') {
      if (++count > 5000) throw new Error('Too many articles');
      row = { title: '', link: '', pubdate: '' };
    }
  });
  const capture = (text: string) => {
    const key = stack[3];
    if (row && stack.length === 4 && (key === 'title' || key === 'link' || key === 'pubdate')) row[key] += text;
  };
  parser.on('text', capture);
  parser.on('cdata', capture);
  parser.on('closetag', () => {
    if (row && stack.length === 3) {
      const title = validTitle(row.title);
      const url = articleUrl(row.link.trim(), feed);
      // Do not guess the publisher's local time zone or the year.
      const stamp = row.pubdate.trim();
      const time = /\b\d{4}\b.+(?:GMT|UTC|[+-]\d{4})$/i.test(stamp) ? Date.parse(stamp) : NaN;
      if (title && url && Number.isFinite(time)) {
        items.push({ publisher: feed.publisher, published: new Date(time).toISOString(), title, url });
      }
      row = null;
    }
    stack.pop();
  });
  parser.write(xml).close();
  if (!count) throw new Error('No RSS items');
  return items;
}

/** Both the feeds and the previous Pages edition come from fixed origins.
 * Cap the decoded response, including responses without Content-Length. */
export async function readText(url: string, accept: string, maxBytes: number, request: typeof fetch) {
  const result = await request(url, {
    redirect: 'error', signal: AbortSignal.timeout(15_000),
    headers: {
      'User-Agent': 'The-AI-Timeline/1.0 (+https://github.com/mobahug/The_AI_Timeline)',
      Accept: accept
    }
  });
  if (!result.ok || !result.body) throw new Error('HTTP ' + result.status);
  const bytes: Uint8Array[] = [];
  let length = 0;
  for await (const chunk of result.body) {
    length += chunk.byteLength;
    if (length > maxBytes) throw new Error('Response is too large');
    bytes.push(chunk);
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(bytes));
}

/** Never follow URLs in the XML. */
export async function fetchFeed(feed: Feed, request: typeof fetch = fetch): Promise<Headline[]> {
  const xml = await readText(feed.url, 'application/rss+xml, application/xml, text/xml;q=0.9', MAX_BYTES, request);
  const parsed = parseFeed(feed, xml);
  if (!parsed.length) throw new Error('No readable items');
  return parsed;
}

const keyOf = (title: string) => title.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const urlKey = (url: string) => articleUrl(url)?.replace(/\/$/, '');

// Feeds include product tips, retrospectives and unrelated articles. Keep a
// short list of likely leads. A match never implies an editorial endorsement.
const topical = /\b(ai|artificial intelligence|machine learning|deep learning|neural|llms?|language models?|large models?|robot(?:ic)?s?|generative|chatbots?|agents?|chatgpt|openai|deepmind|nvidia|deepseek|anthropic|claude|gemini|gpt|transformers?|data cent(?:er|re)s?|inference|reasoning models?|machine vision|training data|humanoids?|embeddings?|synthetic media|deepfakes?)\b/i;
const skip = /\b(podcast|webinar|quiz|episode|ep \d+|gift guide|newsletter|year in review|annual recap|roundup|round-up|tips|how to use|promo code|sponsored|black friday|we announced|announcements)\b|^how to\b/i;

const newestFirst = (a: Headline, b: Headline) => b.published.localeCompare(a.published) || a.url.localeCompare(b.url, 'en');

export function selectNews(items: Headline[], events: Source[], now: number): Headline[] {
  const urls = new Set<string>();
  const titles = new Set<string>();
  for (const event of events) {
    for (const s of [event, ...event.sources || []]) {
      const url = s.url && urlKey(s.url);
      if (url) urls.add(url);
      if (s.title) titles.add(keyOf(s.title));
    }
  }
  const leads: Headline[] = [];
  const sorted = items.slice().sort(newestFirst);
  for (const item of sorted) {
    const time = Date.parse(item.published);
    if (!Number.isFinite(time) || time > now || now - time > TWO_WEEKS) continue;
    const feed = feeds.find(f => f.publisher === item.publisher);
    const url = feed && articleUrl(item.url, feed);
    const title = validTitle(item.title);
    if (!url || !title || !topical.test(title) || skip.test(title)) continue;
    const key = urlKey(url)!;
    const name = keyOf(title);
    if (urls.has(key) || titles.has(name)) continue;
    urls.add(key);
    titles.add(name);
    leads.push({ publisher: item.publisher, published: new Date(time).toISOString(), title, url });
  }
  // Room goes first to what several publishers report, then to the newest of
  // the rest, a few from each publisher so that none fills the list.
  const stories = storiesOf(leads);
  const counts = new Map<string, number>();
  const picks: Headline[] = [];
  for (const story of [...stories.filter(s => s.length > 1), ...stories.filter(s => s.length === 1)]) {
    if (picks.length + story.length > MAX_HEADLINES) continue;
    if (story.length === 1) {
      const count = counts.get(story[0].publisher) || 0;
      if (count >= PER_PUBLISHER) continue;
      counts.set(story[0].publisher, count + 1);
    }
    picks.push(...story);
  }
  return picks.sort(newestFirst);
}

/** An unavailable publisher keeps its recent entries. Complete outages
 * and unexpectedly empty results leave the tracked snapshot untouched. */
export async function collectNews(events: Source[], previous: Headline[], now: number, read = fetchFeed) {
  const results = await Promise.allSettled(feeds.map(feed => read(feed)));
  const warnings: string[] = [];
  const items = results.flatMap((result, index) => {
    if (result.status === 'fulfilled') return result.value;
    const name = feeds[index].publisher;
    warnings.push(name + ' — ' + String(result.reason));
    return previous.filter(h => h.publisher === name);
  });
  if (warnings.length === feeds.length) throw new Error('All feeds failed. ' + warnings.join(' / '));
  const picks = selectNews(items, events, now);
  if (!picks.length) throw new Error('No recent AI headlines. Keeping existing news.');
  return { picks, warnings };
}
