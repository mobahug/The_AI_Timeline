import { citedTitle } from './citation';
import rawEvents from '../../data/events.json?cards';
import rawLinks from '../../data/links.json?heads';
import meta from '../../data/threads.json';
import { LEAD_CARD_IDS } from './leads';
import { chapters } from './chapters';
import { paperOf } from './papers';
import type {
  Accent, Adjacent, Category, Chain, Dossier, Edge, Era, Event, EventHead, EventRaw, ForwardLedger, Graph, Horizon, HorizonLedger,
  LinkHead, LinkRaw, LoadRow, Parent, Roads, Hop, Source, SourceKind, SourceStrength, Standing, Step, Strand, Thread, ThreadRow, EraGroup
} from './types';

/* The span of the board — the first year drawn, the present, the last year drawn —
   is data, read here once and never retyped. `now` is the last year the record
   covers. A scenario is told by its confidence, never by its year: once `now`
   reaches a year a scenario named, the two stand in that year side by side. */
export const FIRST: number = meta.span.first;
export const NOW: number = meta.span.now;
export const LAST: number = meta.span.last;
/** The day the record was last brought up to date (YYYY-MM-DD). A timeline of a
 *  field that moves weekly should say how current it is; the author sets it
 *  when the record is reviewed, and a test keeps it from predating a card. */
export const AS_OF: string = meta.span.asOf;
export const THREADS: Thread[] = meta.threads;
export const ERAS: Era[] = meta.eras;
export const CATEGORIES: Category[] = meta.categories;
const WALL_CARD_IDS = new Set(chapters.flatMap(c => c.cards.map(card => card.id)));

const catById: Record<string, Category> = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));

export const catLabel = (id: string): string => (catById[id] ? catById[id].label : id);
export const catHue = (id: string): number => (catById[id] ? catById[id].hue : 250);
export const threadOf = (id: string): string => (catById[id] ? catById[id].thread : THREADS[0].id);

// The cards come without their papers — see papers.ts. A card the graph is
// given beside the file (`buildGraph`'s `extra`) keeps its own.
const raise = (e: EventHead | EventRaw): Event => ({ ...e, thread: threadOf(e.category), future: !!e.confidence });

export const events: Event[] = rawEvents.map(raise);

/** A string as every page holds it: whether it carries a case note, never the
 *  note, which the pages that print one read by its ends (bodies/links.ts). A
 *  string that comes with its note — one a test writes, or the file as a script
 *  reads it whole, with no query answered — is marked the same way. */
const headOf = ({ note, ...l }: LinkHead & { note?: string }): LinkHead => (note ? { ...l, noted: true } : l);

export const links: LinkHead[] = rawLinks.map(headOf);

/** Warm-to-cool accent for a category, faded as a projection gets further out. */
export const fade = (year: number): number => (year <= NOW ? 0 : Math.min(1, (year - NOW) / (LAST - NOW)));
export const accent: Accent = (cat, f = 0) =>
  'oklch(' + (0.8 - f * 0.16).toFixed(2) + ' ' + (0.14 - f * 0.1).toFixed(3) + ' ' + catHue(cat) + ')';

/** Non-linear time axis: the last fifteen years get as much room as the first ninety. */
const ANCHORS: [number, number][] = [[FIRST, 0], [1950, 0.05], [1980, 0.11], [2000, 0.19], [2010, 0.29], [2015, 0.4],
  [2018, 0.48], [2020, 0.55], [2022, 0.62], [2023, 0.69], [2024, 0.755], [2025, 0.815],
  [NOW, 0.865], [2030, 0.915], [2040, 0.96], [LAST, 1]];

export const yearFraction = (year: number): number => {
  if (year <= ANCHORS[0][0]) return 0;
  for (let i = 1; i < ANCHORS.length; i++) {
    if (year <= ANCHORS[i][0]) {
      const [ay, af] = ANCHORS[i - 1];
      const [by, bf] = ANCHORS[i];
      return af + ((bf - af) * (year - ay)) / (by - ay);
    }
  }
  return 1;
};

export const yearAtFraction = (v: number): number => {
  for (let i = 1; i < ANCHORS.length; i++) {
    if (v <= ANCHORS[i][1]) {
      const [ay, af] = ANCHORS[i - 1];
      const [by, bf] = ANCHORS[i];
      return Math.round(ay + ((by - ay) * (v - af)) / Math.max(1e-6, bf - af));
    }
  }
  return LAST;
};

export const TICKS = ANCHORS.map(([y]) => y);

/* ─── When ───────────────────────────────────────────────────────────────
   The year is the board's axis and always was. A date is the order inside a
   year, where the record knows it: 2024 alone holds fifteen cards, and without
   one they fall in the order someone happened to type them, which is how two
   strings came to run backwards down a single lane.

   An undated record card sorts FIRST in its year. A card written at year scale
   — the datacentre buildout, the year coding agents arrived — is not an event
   on a day, and it reads as the ground the year's dated incidents happen on.

   The month names are written out here rather than asked of `Intl`, which
   answers by locale: the server renders once, in whatever locale the build
   machine has, and the client must not disagree with it. */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** `2022-11-30` → `30 Nov 2022`; `2022-11` → `Nov 2022`; nothing → the year. */
export function whenOf(e: { year: number; date?: string }, opts?: { year?: boolean }): string {
  const withYear = !opts || opts.year !== false;
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(e.date || '');
  if (!m) return String(e.year);
  const month = MONTHS[Number(m[2]) - 1];
  if (!month) return String(e.year);
  const head = m[3] ? String(Number(m[3])) + ' ' + month : month;
  return withYear ? head + ' ' + m[1] : head;
}

/** A day as the board writes it, from `YYYY-MM-DD` (or a timestamp that begins
 *  with one), `YYYY-MM` or `YYYY`: `15 Oct 2026`, `Oct 2026`, `2026`. */
export const dayText = (iso: string): string => whenOf({ year: Number(iso.slice(0, 4)), date: iso.length > 4 ? iso.slice(0, 10) : undefined });

/** Oldest first: by year, then by date where both carry one, then by the order
 *  they are written in the file. An undated card leads its year; a scenario,
 *  whose year is a placeholder, closes it. */
interface When { year: number; date?: string; confidence?: string }
export const byWhen = (a: When, b: When): number =>
  a.year - b.year || Number(!!a.confidence) - Number(!!b.confidence) || (a.date || '').localeCompare(b.date || '');

/** The graph: every card and string in data/, indexed and joined. The board
 *  changes in the data and nowhere else. `extra` — `{ nodes, edges }` — is
 *  for the tests, which prove the derivations are data-driven by adding a card
 *  and a string that the files do not contain. */
export interface GraphExtra { nodes?: EventRaw[]; edges?: LinkRaw[] }

export function buildGraph(extra?: GraphExtra): Graph {
  const x = extra || {};
  const more = (x.nodes || []).map(raise);
  const all: Event[] = [...events, ...more].map((e) => ({ ...e })).sort(byWhen);
  const index: Record<string, Event> = Object.fromEntries(all.map((e) => [e.id, e]));

  const canon: Edge[] = links.map((l, i) => ({ ...l, id: 'c' + i }));
  const added: Edge[] = (x.edges || []).map((l, i) => ({ ...headOf(l), id: 'x' + i }));
  const edges = [...canon, ...added].filter((l) => index[l.from] && index[l.to] && l.from !== l.to);

  const adjacency: Record<string, Adjacent[]> = {};
  edges.forEach((l) => {
    (adjacency[l.from] = adjacency[l.from] || []).push({ id: l.to, claim: l.claim, noted: l.noted, out: true, edge: l.id });
    (adjacency[l.to] = adjacency[l.to] || []).push({ id: l.from, claim: l.claim, noted: l.noted, out: false, edge: l.id });
  });

  // Every connection has a note. Keep the overview focused on curated
  // highlights, including every card on the era boards and in the case files.
  all.forEach((e) => { e.landmark = !!(e.featured || LEAD_CARD_IDS.has(e.id) || WALL_CARD_IDS.has(e.id)); });

  return { all, index, edges, adjacency, landmarks: all.filter((e) => e.landmark).length };
}

/** Walk backwards then forwards from an event to assemble one chain of connections.
 *  `via` names a preferred first parent. Without it the walk takes whichever
 *  string was authored first, so a shared ?clue=a>b link naming any other
 *  parent of `id` would build a chain that does not contain the requested
 *  string at all — and open nothing. */
export function buildChain(graph: Graph, id: string, via?: string | null): Chain {
  const steps: Step[] = [];
  const seen = [id];
  let cur = id;
  for (let i = 0; i < 10; i++) {
    const incoming = (graph.adjacency[cur] || []).filter((a) => !a.out && !seen.includes(a.id));
    if (!incoming.length) break;
    const pick = (i === 0 && via && incoming.find((a) => a.id === via)) || incoming[0];
    steps.unshift({ from: pick.id, to: cur, claim: pick.claim });
    cur = pick.id;
    seen.push(cur);
  }
  const startIndex = steps.length;
  cur = id;
  for (let i = 0; i < 10; i++) {
    const outgoing = (graph.adjacency[cur] || []).filter((a) => a.out && !seen.includes(a.id));
    if (!outgoing.length) break;
    steps.push({ from: cur, to: outgoing[0].id, claim: outgoing[0].claim });
    cur = outgoing[0].id;
    seen.push(cur);
  }
  return { steps, start: Math.min(startIndex, Math.max(0, steps.length - 1)) };
}

/* ─── The forward horizons ────────────────────────────────────────────────────
   Three bands derived from NOW, so they move when NOW does. Everything below is
   a fact about the strings that have been drawn, never a judgement about the
   world: how many parents a scenario has, how far back they reach, and the two
   states worth naming out loud — a chain that passes through an uncited entry,
   and a chain that rests on another scenario.                                  */

export const projections = events.filter((e) => e.future);

/** The first year a scenario may stand in: the next one, or the present while
 *  a scenario that named it is still open. */
export const AHEAD: number = Math.min(NOW + 1, ...projections.map((e) => e.year));

export const HORIZONS: Horizon[] = [
  { id: 'near', label: 'Near', from: AHEAD, to: NOW + 4 },
  { id: 'mid', label: 'Mid', from: NOW + 5, to: NOW + 9 },
  { id: 'far', label: 'Far', from: NOW + 10, to: LAST }
];

export const CONFIDENCE: string[] = ['Likely', 'Uncertain', 'Speculative'];

export const parentsOf = (graph: Graph, id: string): Adjacent[] => (graph.adjacency[id] || []).filter((a) => !a.out);

/** The strings on one card, split by direction and ordered by the other end's
 *  year — what led to this, and what this led to. */
export function stringsOf(graph: Graph, id: string): { into: Adjacent[]; outOf: Adjacent[] } {
  // The same key the graph is sorted by, so a card's own string lists never
  // disagree with the order the board draws them in.
  const byYear = (a: Adjacent, b: Adjacent) => byWhen(graph.index[a.id] || { year: 0 }, graph.index[b.id] || { year: 0 });
  const links = (graph.adjacency[id] || []).filter((a) => graph.index[a.id]);
  return {
    into: links.filter((a) => !a.out).sort(byYear),
    outOf: links.filter((a) => a.out).sort(byYear)
  };
}

/** Entries grouped under the era heading they fall in; empty eras are skipped. */
export function groupByEra(items: Event[]): EraGroup[] {
  return ERAS.map((era, i) => {
    const next = ERAS[i + 1] ? ERAS[i + 1].year : Infinity;
    return { era, items: items.filter((e) => e.year >= era.year && e.year < next) };
  }).filter((g) => g.items.length);
}

/** Every string behind one projection — all of them, not one path. */
export function strandOf(graph: Graph, id: string): Strand {
  const self = graph.index[id];
  const parents: Parent[] = parentsOf(graph, id)
    .map((a) => ({ event: graph.index[a.id], claim: a.claim, noted: a.noted }))
    .sort((a, b) => a.event.year - b.event.year);

  const depth: Record<string, number> = { [id]: 0 };
  const queue = [id];
  let hops = 0;
  while (queue.length) {
    const cur = queue.shift() as string;
    parentsOf(graph, cur).forEach((p) => {
      if (depth[p.id] !== undefined) return;
      depth[p.id] = depth[cur] + 1;
      hops = Math.max(hops, depth[p.id]);
      queue.push(p.id);
    });
  }

  const memo: Record<string, number> = {};
  const countPaths = (node: string, guard: Set<string>): number => {
    if (memo[node] !== undefined) return memo[node];
    if (guard.has(node)) return 0;
    guard.add(node);
    const up = parentsOf(graph, node);
    const n = up.length ? up.reduce((sum, p) => sum + countPaths(p.id, guard), 0) : 1;
    guard.delete(node);
    memo[node] = n;
    return n;
  };

  const ancestors = Object.keys(depth).filter((k) => k !== id).map((k) => graph.index[k]);
  const record = ancestors.filter((a) => !a.future).sort((a, b) => a.year - b.year);
  const newest = parents.filter((p) => !p.event.future).map((p) => p.event.year).sort((a, b) => b - a)[0];

  return {
    parents,
    hops,
    paths: parents.length ? countPaths(id, new Set()) : 0,
    record,
    restsOn: ancestors.filter((a) => a.future).sort((a, b) => a.year - b.year),
    uncited: record.filter((a) => !a.url),
    roots: ancestors.filter((a) => !parentsOf(graph, a.id).length).sort((a, b) => a.year - b.year),
    notes: parents.filter((p) => p.noted).length,
    jump: newest ? self.year - newest : null
  };
}

/** What one horizon is made of. Counts only — no score, no ranking. */
export function horizonLedger(graph: Graph, horizon: Horizon): HorizonLedger {
  const set = graph.all.filter((e) => e.future && e.year >= horizon.from && e.year <= horizon.to);
  const strands = set.map((e) => ({ event: e, strand: strandOf(graph, e.id) }));
  const argued = strands.filter((s) => s.strand.parents.length);
  const jumps = argued.map((s) => s.strand.jump).filter((j): j is number => j !== null).sort((a, b) => a - b);
  const reach = argued.flatMap((s) => s.strand.record).map((r) => r.year);
  const live = new Set(set.map((e) => e.thread));
  return {
    strands,
    total: set.length,
    argued: argued.length,
    confidence: CONFIDENCE.map((c): [string, number] => [c, set.filter((e) => e.confidence === c).length]).filter((p) => p[1]),
    medianJump: jumps.length ? jumps[Math.floor(jumps.length / 2)] : null,
    reachesBackTo: reach.length ? Math.min(...reach) : null,
    silentThreads: THREADS.filter((t) => !live.has(t.id))
  };
}

/** Board-wide facts the horizon view opens with, both halves of each. */
export function forwardLedger(graph: Graph): ForwardLedger {
  const future = graph.all.filter((e) => e.future);
  const record = graph.all.filter((e) => !e.future);
  const touched = new Set<string>();
  graph.edges.forEach((l) => { touched.add(l.from); touched.add(l.to); });
  const landing = graph.edges.filter((l) => graph.index[l.to].future);
  return {
    total: future.length,
    span: future.length ? future[future.length - 1].year - NOW : 0,
    argued: future.filter((e) => parentsOf(graph, e.id).length).length,
    landing: landing.length,
    crossing: landing.filter((l) => !graph.index[l.from].future).length,
    internal: landing.filter((l) => graph.index[l.from].future).length,
    recordTotal: record.length,
    recordUnstrung: record.filter((e) => !touched.has(e.id)).length
  };
}

/* ─── The case as it stands ───────────────────────────────────────────────────
   The forward view above asks what is coming. This asks the other half: why the
   present looks the way it does, and which parts of the record are actually
   load-bearing. Same rule as everything else here — these are facts about the
   strings that were drawn, never judgements about the world.                   */

/** Record entries that carry at least one string across NOW. The present as the
 *  board argues it, rather than whatever happens to be dated most recently. */
export function standingNow(graph: Graph): Standing[] {
  return graph.all
    .filter((e) => !e.future)
    .map((e) => ({
      event: e,
      into: (graph.adjacency[e.id] || [])
        .filter((a) => a.out && graph.index[a.id] && graph.index[a.id].future)
        .map((a) => ({ event: graph.index[a.id], claim: a.claim, noted: a.noted }))
        .sort((a, b) => a.event.year - b.event.year)
    }))
    .filter((s) => s.into.length)
    .sort((a, b) => b.event.year - a.event.year || b.into.length - a.into.length);
}

/** Every backward path from an event to a root, oldest hop first, so the road
 *  can be typeset in the author's own claim verbs. Capped, and it says so. */
export function roadsTo(graph: Graph, id: string, limit = 6, maxDepth = 12): Roads {
  const roads: Hop[][] = [];
  let truncated = false;

  const walk = (node: string, hops: Hop[], seen: Set<string>) => {
    if (roads.length >= limit) { truncated = true; return; }
    const ups = parentsOf(graph, node);
    if (!ups.length || hops.length >= maxDepth) {
      if (hops.length) roads.push(hops.slice().reverse());
      if (ups.length && hops.length >= maxDepth) truncated = true;
      return;
    }
    ups.forEach((p) => {
      if (seen.has(p.id)) return;
      seen.add(p.id);
      walk(p.id, hops.concat({ from: graph.index[p.id], claim: p.claim, noted: p.noted, to: graph.index[node] }), seen);
      seen.delete(p.id);
    });
  };

  walk(id, [], new Set([id]));
  roads.sort((a, b) => b.length - a.length || a[0].from.year - b[0].from.year);
  return { roads, truncated, longest: roads.length ? roads[0].length : 0 };
}

/** Where the other roads start, one name per card: two roads out of the same
 *  card are one origin, and the card the longest road starts from is already
 *  printed at the head of it. */
export function otherOrigins(roads: Hop[][]): Event[] {
  const seen = new Set<string>(roads.length ? [roads[0][0].from.id] : []);
  const origins: Event[] = [];
  roads.slice(1).forEach((road) => {
    const origin = road[0].from;
    if (seen.has(origin.id)) return;
    seen.add(origin.id);
    origins.push(origin);
  });
  return origins;
}

/** One row per thread: what the board projects onto that front, and whether it
 *  argued for any of it. A thread that projects but never strings is the point. */
export function threadLedger(graph: Graph): ThreadRow[] {
  return THREADS.map((thread) => {
    const scenarios = graph.all.filter((e) => e.future && e.thread === thread.id).sort((a, b) => a.year - b.year);
    const record = graph.all.filter((e) => !e.future && e.thread === thread.id);
    return {
      thread,
      scenarios,
      argued: scenarios.filter((e) => parentsOf(graph, e.id).length).length,
      recordCount: record.length,
      recordEndsAt: record.length ? Math.max(...record.map((e) => e.year)) : null
    };
  }).filter((row) => row.scenarios.length || row.recordCount);
}

/** The load-bearing record: entries the most futures depend on, by descendants. */
export function loadBearing(graph: Graph, top = 6): LoadRow[] {
  const reach = (id: string): Event[] => {
    const seen = new Set<string>();
    const queue = [id];
    while (queue.length) {
      const cur = queue.shift() as string;
      (graph.adjacency[cur] || []).filter((a) => a.out).forEach((a) => {
        if (seen.has(a.id)) return;
        seen.add(a.id);
        queue.push(a.id);
      });
    }
    return [...seen].map((k) => graph.index[k]).filter(Boolean);
  };
  return graph.all
    .filter((e) => !e.future)
    .map((e) => { const d = reach(e.id); return { event: e, futures: d.filter((x) => x.future).length, all: d.length }; })
    .filter((r) => r.futures > 0)
    .sort((a, b) => b.futures - a.futures || b.all - a.all || a.event.year - b.event.year)
    .slice(0, top);
}

/* ─── Sources ─────────────────────────────────────────────────────────────────
   An entry may carry a `sources` array; those that do not still have the legacy
   `source` + `url` pair. sourcesOf() hands callers one shape either way, so the
   migration can proceed entry by entry without a flag day.

   The rule that makes this worth doing: a source only counts as supporting the
   entry's claim if it carries a verbatim quote. You cannot manufacture a quote
   from a topic page, which is exactly how 65% of this board came to be cited to
   pages that merely mention the event.                                          */

/** The kinds a source can be, and the word each is labelled with. */
export const SOURCE_KIND_LABEL: Record<SourceKind, string> = { primary: 'Primary', paper: 'Paper', article: 'Article', video: 'Video', podcast: 'Podcast', interview: 'Interview', encyclopedia: 'Encyclopaedia' };
export const SOURCE_KINDS: string[] = Object.keys(SOURCE_KIND_LABEL);
/** A source's kind as its label, or as written when it is not one of the kinds. */
export const kindLabel = (kind: string | undefined): string => (kind && (SOURCE_KIND_LABEL as Record<string, string>)[kind]) || kind || '';

export function sourcesOf(event: Dossier | null | undefined): Source[] {
  if (!event) return [];
  const written = paperOf(event, 'sources');
  const listed = Array.isArray(written) ? written : [];
  if (listed.length) {
    return listed.map((s): Source => ({
      kind: s.kind || 'article',
      publisher: s.publisher || '',
      title: s.title || '',
      url: s.url || '',
      date: s.date || '',
      at: s.at || '',
      quote: s.quote || '',
      // A quote is the price of claiming support. Without one this is context.
      supports: s.quote && s.supports === 'claim' ? 'claim' : 'context',
      legacy: false
    }));
  }
  if (!event.url) return [];
  return [{
    kind: /wikipedia\.org/.test(event.url) ? 'encyclopedia' : 'article',
    publisher: event.source || '', title: citedTitle(event.url) || event.source || '',
    url: event.url, date: '', at: '', quote: '', supports: 'context', legacy: true
  }];
}

/** How well an entry is actually sourced, in terms a reader can check. */
export function sourceStrength(event: Dossier | null | undefined): SourceStrength {
  const list = sourcesOf(event);
  const claim = list.filter((s) => s.supports === 'claim');
  return {
    total: list.length,
    supporting: claim.length,
    context: list.length - claim.length,
    migrated: list.length > 0 && !list[0].legacy,
    media: list.filter((s) => s.kind === 'video' || s.kind === 'podcast' || s.kind === 'interview').length,
    state: claim.length ? 'quoted' : (list.length ? 'cited' : 'unsourced')
  };
}
