import { chapterOf, firstCase } from './chapters';
import { FIRST, LAST } from './data';
import { findingByNumber, spanOf } from './spine';
import { leadById } from './leads';
import { questionById } from './questions';
import { checkById, VERDICTS } from './checks';
import { FORETOLD, predictionById } from './predictions';
import { PLEDGED, pledgeById } from './pledges';
import { entityById } from './files';
import { paperOf } from './papers';
import { listingSummary, listingTitle } from './listing';
import { viewById } from './views';
import { BASE, hrefFor, PUBLISHED } from './url';
import type { Entity, Graph, PageMeta, Route } from './types';

const SITE = 'The AI Timeline';
const TAGLINE = 'Explore the history of artificial intelligence, from Turing and the first neural networks to ChatGPT and AI policy. Follow the evidence behind each connection.';

// Titles and descriptions live in the view registry.

/* Most pages are described from what every page holds. Two kinds are described
   from words only their own pages print: a name's page, from its bio or its
   definition, and a clue, from its string's case note. Those words come in the
   chunks of the pages that print them (lib/bodies/), which lend them here as
   they arrive. The server holds every chunk before it describes a page, and
   the browser a page's own chunk before it draws it, so both describe it
   alike; a page drawn before its words arrive is described without them. */
interface Lent { body?: (entity: Entity) => string; note?: (from: string, to: string) => string | undefined }
const lent: Lent = {};
/** Lend the describer the words a chunk brings. */
export const describeWith = (words: Lent): void => { Object.assign(lent, words); };

/** A search result shows about sixty-five characters of a title. A page's own
 *  words, its verdict where it has one, and the site's name stay; the words that
 *  say what kind of page it is (a lead, a headline check) repeat what the page
 *  says first, and go from a title that would be cut. */
const FIT = 65;
function titled(own: string, ...kinds: string[]): string {
  const parts = [own, ...kinds];
  while (parts.length > 1 && (parts.join(' · ') + ' · ' + SITE).length > FIT) parts.pop();
  return parts.join(' · ') + ' · ' + SITE;
}

/** The title and description a page should carry, derived from the route. */
export function metaFor(route: Route, graph?: Graph | null): PageMeta {
  const { title, description } = describe(route, graph);
  return { title, description: clip(description), route };
}

/** A description short enough for a search result or a link preview. Most are
 *  a summary and a reading run together — up to 619 characters — and a search
 *  engine cuts them mid-word at about 160. Cut at the last whole sentence that
 *  fits, or failing that at a word, with an ellipsis. */
export function clip(text: string, max = 160): string {
  if (text.length <= max) return text;
  const head = text.slice(0, max);
  const stop = Math.max(head.lastIndexOf('. '), head.lastIndexOf('? '), head.lastIndexOf('! '));
  if (stop >= max / 2) return head.slice(0, stop + 1);
  const space = head.lastIndexOf(' ', max - 1);
  return head.slice(0, space > 0 ? space : max - 1).replace(/[\s,;:—–-]+$/, '') + '…';
}

function describe(route: Route, graph?: Graph | null): { title: string; description: string } {
  if (route.view === 'landing' && !route.missing) {
    const era = chapterOf(route.era);
    if (era && era !== firstCase) return { title: titled(era.title + ' · ' + era.range), description: era.description };
  }
  if (route.view === 'board' && route.clue && graph) {
    const a = graph.index[route.clue.from];
    const b = graph.index[route.clue.to];
    const clue = route.clue;
    const link = graph.edges.find((l) => l.from === clue.from && l.to === clue.to);
    const note = link && lent.note ? lent.note(link.from, link.to) : undefined;
    if (a && b) {
      return {
        title: a.year + ' ' + a.title + ' → ' + b.year + ' ' + b.title + ' · ' + SITE,
        description: link ? a.title + ' ' + link.claim + ' ' + b.title + '.' + (note ? ' ' + note : '') : TAGLINE
      };
    }
  }
  if (route.view === 'board' && route.lead) {
    const l = leadById[route.lead];
    if (l) return { title: titled(l.title, 'on the board'), description: l.question };
  }
  if ((route.view === 'card' || route.view === 'board') && route.id && graph) {
    const e = graph.index[route.id];
    if (e) {
      const why = route.view === 'card' ? paperOf(e, 'why') : undefined;
      return {
        title: (e.future ? listingTitle(e) : e.year + ' · ' + e.title) + ' · ' + SITE,
        description: listingSummary(e) + (why ? ' ' + why : '')
      };
    }
  }
  if (route.view === 'finding' && route.finding) {
    const f = findingByNumber(route.finding);
    if (f) {
      const span = spanOf(f, graph && graph.all.length ? graph.all[graph.all.length - 1].year : LAST);
      const years = span.from === span.to ? String(span.from) : span.from + '–' + span.to;
      return { title: String(f.n).padStart(2, '0') + ' ' + f.title + ' (' + years + ') · ' + SITE, description: f.blurb };
    }
  }
  if (route.view === 'lead' && route.id) {
    const l = leadById[route.id];
    if (l) return { title: titled(l.title, 'a lead'), description: l.question + ' ' + l.blurb };
  }
  if (route.view === 'question' && route.id) {
    const q = questionById[route.id];
    if (q) return { title: q.question + ' · ' + SITE, description: q.short };
  }
  if (route.view === 'check' && route.id) {
    const c = checkById[route.id];
    if (c) return { title: titled(c.title + ' · ' + VERDICTS[c.verdict].label, 'a headline check'), description: c.short };
  }
  if (route.view === 'prediction' && route.id) {
    const p = predictionById[route.id];
    if (p) return { title: titled(p.title + ' · ' + FORETOLD[p.verdict].label, 'said in advance'), description: p.short };
  }
  if (route.view === 'promise' && route.id) {
    const p = pledgeById[route.id];
    if (p) return { title: titled(p.title + ' · ' + PLEDGED[p.verdict].label, 'a promise made'), description: p.short };
  }
  if ((route.view === 'person' || route.view === 'org' || route.view === 'term') && route.id) {
    const x = entityById(route.view, route.id);
    if (x) {
      const kind = route.view === 'person' ? 'Person of interest' : route.view === 'org' ? 'Organisation' : 'Term';
      const lead = x.kind === 'term' ? x.short : x.role;
      const body = lent.body ? lent.body(x) : '';
      return { title: titled(x.label, kind), description: [lead, body].filter(Boolean).join(' ') };
    }
  }
  // A later page of the corrections register is described as the register is.
  if (route.view === 'register' && route.id) {
    const v = viewById.corrections;
    return { title: (v.title || 'Corrections') + ', page ' + route.id + ' · ' + SITE, description: v.description || TAGLINE };
  }
  if (route.missing) return { title: 'Nothing filed here · ' + SITE, description: TAGLINE };
  const v = viewById[route.view];
  if (v && v.title) return { title: v.title + ' · ' + SITE, description: v.description || TAGLINE };
  return { title: SITE + ' | AI history and scenarios, ' + FIRST + '–' + LAST, description: TAGLINE };
}

/** Write the meta into the document. Idempotent; safe to call on every route change. */
export function applyMeta(meta: PageMeta): void {
  if (typeof document === 'undefined') return;
  if (document.title !== meta.title) document.title = meta.title;
  const set = (selector: string, attr: string, value: string) => {
    let el = document.head.querySelector(selector);
    if (!el) {
      el = document.createElement('meta');
      const [k, v] = selector.replace(/^meta\[|\]$/g, '').split('=');
      el.setAttribute(k, v.replace(/"/g, ''));
      document.head.appendChild(el);
    }
    if (el.getAttribute(attr) !== value) el.setAttribute(attr, value);
  };
  set('meta[name="description"]', 'content', meta.description);
  set('meta[property="og:title"]', 'content', meta.title);
  set('meta[property="og:description"]', 'content', meta.description);
  // The canonical is the page's own address — no filter, no search, no
  // fragment, and for the board no open card — the same one the prerenderer
  // wrote, so a crawler never sees two canonicals for one document.
  const { view, id, finding, era } = meta.route;
  if (meta.route.missing) {
    set('meta[name="robots"]', 'content', 'noindex');
    return;
  }
  document.head.querySelector('meta[name="robots"][content="noindex"]')?.remove();
  const canonical = new URL(hrefFor({
    view, id: view === 'board' || view === 'landing' ? null : id, finding, era: view === 'landing' ? era : null
  }), PUBLISHED).toString();
  set('meta[property="og:url"]', 'content', canonical);
  let canon = document.head.querySelector('link[rel="canonical"]');
  if (!canon) { canon = document.createElement('link'); canon.setAttribute('rel', 'canonical'); document.head.appendChild(canon); }
  // Keep the full build-time structured data and descriptive photo credits
  // during hydration and changes to search, filters or the open panel.
  if (canon.getAttribute('href') === canonical) return;
  canon.setAttribute('href', canonical);
  const article = view === 'card' || view === 'lead' || view === 'check';
  const own = (view === 'card' || view === 'lead') && id;
  const path = own ? 'og/' + view + '/' + encodeURIComponent(own) + '.png' : 'og.png';
  const image = new URL(BASE + path, PUBLISHED).toString();
  const alt = own ? meta.title : 'The AI Timeline. Red thread connects three photographs on a dark evidence board.';
  set('meta[property="og:type"]', 'content', article ? 'article' : 'website');
  set('meta[property="og:image"]', 'content', image);
  set('meta[property="og:image:alt"]', 'content', alt);
  set('meta[name="twitter:image:alt"]', 'content', alt);
  // An in-app navigation reuses the document. Discard the previous article
  // and breadcrumbs when the new page takes its place.
  const ld = document.head.querySelector('script[type="application/ld+json"]') || document.createElement('script');
  ld.setAttribute('type', 'application/ld+json');
  ld.textContent = JSON.stringify({
    '@context': 'https://schema.org', '@type': 'WebPage', url: canonical,
    name: meta.title, description: meta.description, image
  });
  if (!ld.isConnected) document.head.appendChild(ld);
}
