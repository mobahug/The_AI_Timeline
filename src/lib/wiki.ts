import { useCallback, useEffect, useState } from 'react';
import photos from '../../data/photos.json?heads';
import { thumbnailWidth } from './photoSize';
import { BASE } from './url';
import type { Event, Media, Shot, WikiCache } from './types';

const photoByEvent = new Map(photos.flatMap(p => p.events.map(id => [id, p] as const)));

export function photoOf(event: string) {
  const photo = photoByEvent.get(event);
  if (!photo) return undefined;
  const { id, width, height, subject, drawing } = photo;
  const url = BASE + 'photos/' + id + '.webp';
  const small = thumbnailWidth(photo);
  const thumb = import.meta.env.PROD && small < width ? BASE + 'thumbnails/' + id + '.webp' : url;
  return { id, url, thumb, width, height, subject, drawing, small };
}

type Photo = NonNullable<ReturnType<typeof photoOf>>;

export function photoAttrs(photo: Photo, sizes?: string) {
  const { id, width, height, drawing, small, thumb, url } = photo;
  const srcSet = sizes && thumb !== url ? thumb + ' ' + small + 'w, ' + url + ' ' + width + 'w' : undefined;
  return { src: sizes ? url : thumb, srcSet, sizes: srcSet ? sizes : undefined, width, height, 'data-photo': id, 'data-drawing': drawing };
}

// Pictures are local and immediately available. Only pages quoting Wikipedia
// need the separately cached article extracts. Keep source and subject distinct.
let cache: WikiCache = {};
let recording: Set<string> | null = null;
let pending: Promise<void> | null = null;
if (typeof document !== 'undefined') {
  const inline = document.getElementById('wiki-inline');
  if (inline?.textContent) {
    try { cache = JSON.parse(inline.textContent); } catch { /* use the local cache */ }
  }
}

export function primeMedia(pages?: WikiCache | null): void {
  cache = pages || {};
  recording = new Set();
}

export function usedMedia(): WikiCache {
  const out: WikiCache = {};
  recording?.forEach(title => {
    if (cache[title]) out[title] = { img: '', extract: cache[title].extract };
  });
  return out;
}

function readExtracts(): Promise<void> {
  return pending ??= fetch(BASE + 'wiki-cache.json')
    .then(res => { if (!res.ok) throw new Error('Article cache unavailable'); return res.json(); })
    .then(pages => { cache = pages; })
    .catch(() => { pending = null; });
}

/** The article a citation URL points at. Deliberately not the same as wikiTitle:
 *  wikiTitle chooses the illustration, the URL is the evidence. After the source
 *  audit repointed several citations the two differ on purpose, and text shown to
 *  a reader must come from the page we cite — never from the page we borrowed a
 *  photograph from. */
export function citedTitle(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (!/(^|\.)wikipedia\.org$/.test(u.hostname)) return null;
    if (!u.pathname.startsWith('/wiki/')) return null;
    return decodeURIComponent(u.pathname.slice('/wiki/'.length)).replace(/_/g, ' ');
  } catch {
    return null;
  }
}

/**
 * Split prose into sentences without breaking on abbreviations. Boundaries are
 * computed on a masked copy — every non-terminal period is swapped for a
 * placeholder of the same width — and each sentence is then sliced from the
 * ORIGINAL by offset, so a quote taken from here is byte-exact. A naive
 * /(?<=[.!?])\s+/ turns "Mata v. Avianca, Inc. was a case" into four fragments.
 */
export function splitSentences(text: string | null | undefined): string[] {
  if (!text) return [];
  let masked = text;
  const mask = (re: RegExp) => { masked = masked.replace(re, (m) => m.replace(/\./g, '\u0001')); };
  mask(/\{\\displaystyle[^}]*\}/g);                       // LaTeX in maths articles
  mask(/\b(?:[A-Za-z]\.){2,}/g);                           // R.U.R., U.S., e.g., i.e.
  mask(/\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|Inc|Ltd|Co|Corp|No|vs|v|al|Fig|Rev|Gen|Sen|Rep|approx|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\./gi);
  mask(/\d\.\d/g);                                        // 3.57
  mask(/\b[A-Z]\.(?=\s)/g);                               // middle initials

  const out: string[] = [];
  let start = 0;
  const re = /[.!?]+(?=\s|$)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(masked)) !== null) {
    const end = m.index + m[0].length;
    const slice = text.slice(start, end).trim();
    if (slice) out.push(slice);
    start = end;
  }
  const tail = text.slice(start).trim();
  if (tail) out.push(tail);
  return out;
}

/** Does this lead actually speak to this entry, or is it a topic page that merely
 *  happens to be cited? Returns the sentences that mention the entry so a caller
 *  can lead with them — and be honest when there are none. */
export function bearingOn(event: Event | null | undefined, extract: string | null | undefined): { sentences: string[]; hits: string[]; mentions: boolean } {
  if (!extract || !event) return { sentences: [], hits: [], mentions: false };
  const stop = new Set(['the', 'a', 'an', 'of', 'and', 'or', 'in', 'on', 'to', 'is', 'are', 'it', 'its',
    'for', 'with', 'by', 'at', 'as', 'that', 'this', 'first', 'into', 'from', 'gets', 'goes', 'his', 'her', 'their']);
  const terms = String(event.title).toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/)
    .filter((w) => w.length > 2 && !stop.has(w));
  const year = String(event.year);
  const sentences = splitSentences(extract);
  const hits = sentences.filter((s) => {
    const low = s.toLowerCase();
    return s.includes(year) || terms.some((w) => low.includes(w));
  });
  return { sentences, hits, mentions: hits.length > 0 };
}

/** A dossier or a finding may need one or more extracts. The static page
 * carries those already. Fetch the remaining text only on client navigation. */
export function useMedia(needExtracts: boolean, currentId?: string | null): Media {
  const [version, bump] = useState(0);
  const [first] = useState(currentId);
  useEffect(() => {
    if (!needExtracts || (currentId === first && Object.keys(cache).length)) return;
    let active = true;
    void readExtracts().then(() => { if (active) bump(v => v + 1); });
    return () => { active = false; };
  }, [needExtracts, currentId, first]);

  return useCallback((event): Shot => {
    if (!event || event.future) return { img: '', extract: '', cited: null };
    const title = citedTitle(event.url);
    if (needExtracts && title) recording?.add(title);
    const extract = title ? cache[title]?.extract || '' : '';
    const cited = !event.url ? null : {
      title: title || event.source || '', url: event.url, extract, wikipedia: !!title
    };
    const photo = photoOf(event.id);
    return { img: photo?.url || '', borrowed: photo?.subject, extract, cited };
  }, [needExtracts, version]);
}
