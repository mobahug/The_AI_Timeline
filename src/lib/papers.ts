import { useSyncExternalStore } from 'react';
import { PAPER_FIELDS } from './types';
import cards from '../../data/events.json?cards';
import loaders from '../../data/events.json?loaders';
import links from '../../data/links.json?heads';
import { findings } from '../../data/spine.json';
import { span } from '../../data/threads.json';
import { PER_PART, searchWordsOf } from './paperParts';
import { viewById } from './views';
import type { Dossier, PaperField, Papers, Route } from './types';

// The prerenderer records the fields a page actually read. The browser
// hydrates from those fields, then loads additional dossiers in small batches.
export interface Carried { at: string; papers: Record<string, { [K in PaperField]?: Papers[K] | null }> }

let all: Record<string, Papers> | null = null;
const partOf = new Map(cards.map((card, i) => [card.id, Math.floor(i / PER_PART)]));
const loaded = new Map<string, Papers>();
const pending = new Map<number, Promise<void>>();
let search: Record<string, string> | null = null;
let searching: Promise<void> | null = null;

/** What the page was printed with, until the rest arrive. */
let carried: Carried['papers'] = {};
let carriedAt = '';
/** Server side: per card, the fields read since the last prime. */
let recording: Map<string, Set<PaperField>> | null = null;
let version = 0;
const listeners = new Set<() => void>();
const isBrowser = typeof window !== 'undefined';

/** The page a route names. Two routes of one page — a search typed, a section
 *  linked, a card pinned on the board — are not a turn. */
const pageOf = (route: Route): string =>
  (route.view === 'board' ? 'board' : route.view + '|' + (route.id || '') + '|' + (route.finding || ''));

/** Take the papers a page was printed with. The browser reads its own block,
 *  below; a test hands one over to read as a browser would. */
export function carryPapers(block: Carried | null): void {
  carried = (block && block.papers) || {};
  carriedAt = (block && block.at) || '';
}

try {
  const el = typeof document !== 'undefined' ? document.getElementById('papers-inline') : null;
  if (el) carryPapers(JSON.parse(el.textContent || 'null'));
} catch { carryPapers(null); }

/** Server side: every card's papers, and start noting which are read. `null`
 *  forgets them — only a test does that, to read as a browser would. */
export function primePapers(papers: Record<string, Papers> | null): void {
  all = papers;
  recording = papers ? new Map() : null;
  loaded.clear();
  pending.clear();
  search = null;
  searching = null;
}

/** Server side: what the render since `primePapers` read, for its page to
 *  carry. A page the registry says reads papers carries a block even when this
 *  one read none — a stretch of the line with no lead card — so a turn back to
 *  it knows it has what it needs. */
export function carriedPapers(route: Route): Carried | null {
  const have = all;
  const view = viewById[route.view];
  if (!recording || !have || (!recording.size && !(view && view.papers))) return null;
  const papers: Carried['papers'] = {};
  recording.forEach((fields, id) => {
    const out: Record<string, unknown> = {};
    fields.forEach((f) => { const v = have[id] ? have[id][f] : undefined; out[f] = v === undefined ? null : v; });
    papers[id] = out;
  });
  return { at: pageOf(route), papers };
}

export function paperOf<K extends PaperField>(card: Dossier | null | undefined, field: K): Papers[K] | undefined {
  if (!card) return undefined;
  const own = card[field];
  if (own !== undefined) return own;
  const id = card.id;
  if (!id) return undefined;
  if (recording) {
    const fields = recording.get(id);
    if (fields) fields.add(field); else recording.set(id, new Set([field]));
  }
  if (all) return all[id] ? all[id][field] : undefined;
  const local = loaded.get(id);
  if (local) return local[field];
  const page = carried[id];
  if (page && field in page) return (page[field] ?? undefined) as Papers[K] | undefined;
  if (isBrowser) void requestCard(id).catch(() => {});
  return undefined;
}

function publish() {
  version++;
  listeners.forEach(l => l());
}

function requestCard(id: string): Promise<void> {
  const part = partOf.get(id);
  if (all || loaded.has(id) || part === undefined) return Promise.resolve();
  const waiting = pending.get(part);
  if (waiting) return waiting;
  const request = loaders[part]().then(module => {
    for (const [key, papers] of Object.entries(module.default)) loaded.set(key, papers);
    publish();
  }).finally(() => { pending.delete(part); });
  pending.set(part, request);
  return request;
}

// A keystroke must never initiate one request per event. Until the text
// index arrives, search still finds titles, summaries, names and dates.
export function searchWords(card: Dossier): string {
  return search?.[card.id] ?? searchWordsOf(all?.[card.id] ?? loaded.get(card.id) ?? card);
}

export function loadSearch(): Promise<void> {
  if (all || search) return Promise.resolve();
  return searching ??= import('../../data/events.json?search').then(module => {
    search = module.default;
    publish();
  }).finally(() => { searching = null; });
}

export const papersVersion = (): number => version;

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** Draw again when the papers arrive. The server, and the hydration, say 0. */
export const usePapers = (): number => useSyncExternalStore(subscribe, papersVersion, () => 0);

const knows = (id: string) => loaded.has(id) || (!!carried[id] && PAPER_FIELDS.every(f => f in carried[id]));

function required(route: Route): string[] {
  switch (route.view) {
    // Board summaries and connections are already in the graph. The
    // details panel subscribes to notes if a reader opens the full file.
    case 'card':
    case 'landing':
      return route.id ? [route.id] : [];
    case 'finding': {
      const lead = findings.find(f => f.n === Number(route.finding))?.lead;
      return lead ? [lead] : [];
    }
    case 'horizon':
      return cards.filter(e => e.year > span.now).map(e => e.id);
    case 'case': {
      const future = new Set(cards.filter(e => e.year > span.now).map(e => e.id));
      return [...new Set(links.filter(l => future.has(l.to) && !future.has(l.from)).map(l => l.from))];
    }
    default:
      return [];
  }
}

function needsSearch(route: Route): boolean {
  return !search && !!(route.query.trim() || route.missing);
}

export function hasPapers(route: Route): boolean {
  if (all) return true;
  if (needsSearch(route)) return false;
  if (pageOf(route) === carriedAt && route.view !== 'board') return true;
  return required(route).every(knows);
}

/** Wait only when turning to a new page. Within a page, panel components
 * subscribe to arrivals and can display the event summary immediately. */
export function papersFor(next: Route, prev: Route | null): Promise<void> | null {
  if ((prev && pageOf(prev) === pageOf(next)) || hasPapers(next)) return null;
  const requests = required(next).filter(id => !knows(id)).map(requestCard);
  if (needsSearch(next)) requests.push(loadSearch());
  return Promise.all(requests).then(() => undefined, () => undefined);
}
