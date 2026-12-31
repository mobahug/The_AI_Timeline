/* Publisher headlines, read by rule. Nothing here understands a story: two
   headlines are taken to report the same one when they share enough telling
   words, and a headline is about a name on file when it uses it. The news
   sync (scripts/news.ts), the to-do list (scripts/desk.ts) and the pages all
   read these, so a story is the same story everywhere. */
import { speaks } from './names.ts';
import type { Entity } from './types';

export interface Headline { publisher: string; published: string; title: string; url: string }
/** One headline from each publisher that carried it, the newest first. */
export type Story = Headline[];

const HOUR = 3600_000;
/** Reports of one event come within days of each other. */
const SAME_NEWS = 72 * HOUR;

/* Words that say a headline is about this subject, or that it is a headline,
   and so say nothing about which story it tells. */
const COMMON = new Set((
  'a an and are as at be been but by can could for from had has have he her his how if in into is it its just may more most ' +
  'new no not now of off on one or our out over own say said she so than that the their them they this to up us was we were ' +
  'what when where which who why will with would you your about after all also amid back before being big get got make made off ' +
  'first last year month week day today report reports reportedly tell told show use used using way work world people human ' +
  'ai artificial intelligence model tech technology company firm startup chief boss ceo agent chatbot tool data system 2025 2026 2027 2028'
).split(' '));

/** A word cut to the part its forms share, with US and British spelling
 *  brought together: apologizes, apologises and apologised are one word. */
const stem = (word: string): string => word
  .replace(/['’]s$/, '').replace(/(.{4,})(?:ing|ed|es|s)$/, '$1').replace(/(.{3,})s$/, '$1')
  .replace(/iz$/, 'is').replace(/(.{4,})e$/, '$1');

const COMMON_STEMS = new Set([...COMMON].map(stem));
const wordsIn = (title: string): Set<string> => new Set(
  (title.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}.'’$-]*/gu) || [])
    .flatMap((w) => w.split('-')).map((w) => stem(w.replace(/[.'’-]+$/, '')))
    .filter((w) => w.length > 1 && !COMMON.has(w) && !COMMON_STEMS.has(w))
);

/** Whether two titles tell one story: three telling words in common, and
 *  those a good part of the shorter title. Missing a pair leaves two rows;
 *  joining two stories would say something false, so the rule is strict. */
export function sameStory(a: string, b: string): boolean {
  const one = wordsIn(a);
  const two = wordsIn(b);
  const shared = [...one].filter((w) => two.has(w)).length;
  return shared >= 3 && shared / Math.min(one.size, two.size) >= 0.4;
}

/** Headlines, newest first, as stories in the same order. Each is compared
 *  with the headline that opened a story, never with a later one, so a chain
 *  of near matches cannot join two events. A publisher's second report of a
 *  story is left out: its newest stands for it. */
export function storiesOf(headlines: Headline[]): Story[] {
  const stories: Story[] = [];
  for (const h of headlines) {
    const story = stories.find(([first]) =>
      Math.abs(Date.parse(first.published) - Date.parse(h.published)) <= SAME_NEWS && sameStory(first.title, h.title));
    if (!story) stories.push([h]);
    else if (!story.some((x) => x.publisher === h.publisher)) story.push(h);
  }
  return stories;
}

/** The desk's order: stories several publishers carry, most widely reported
 *  first, then the rest, newest first. */
export const ranked = (stories: Story[]): Story[] =>
  [...stories.filter((s) => s.length > 1).sort((a, b) => b.length - a.length), ...stories.filter((s) => s.length === 1)];

/* Short names the files use that a headline is likelier to mean another way:
   Apollo the investor, Redwood the city, Samuel the first name. */
const AMBIGUOUS = new Set(['Apollo', 'Palisade', 'Redwood', 'Epoch', 'Clay', 'ARPA', 'Samuel', 'McCarthy', 'Turing', 'Simon', 'Newell', 'Shannon']);

/** The stories that name a person or an organisation on file, or that its own
 *  newsroom published. */
export function newsNaming(stories: Story[], entities: Entity[]): Story[] {
  const sought = entities.filter((e) => e.kind !== 'term')
    .map((e) => ({ ...e, id: e.id + ':news', aka: (e.aka || []).filter((a) => !AMBIGUOUS.has(a)) }) as Entity);
  return stories.filter((story) => story.some((h) => sought.some((e) =>
    h.publisher === e.label || speaks(h.title, h.title.toLowerCase(), e))));
}
