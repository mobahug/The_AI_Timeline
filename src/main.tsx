import React from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import App from './App';
import { loadBoard } from './components/boardChunk';
import { chunkOf } from './components/viewChunks';
import { registerFor } from './lib/corrections';
import { papersFor } from './lib/papers';
import { parse } from './lib/url';

declare global {
  interface Window { __hydration?: string[] }
}

/* A prerendered page hydrates: the HTML already on the page becomes live. The
   board is the exception — its canvas is nothing like the listing the server
   wrote for crawlers, so that page is marked and rendered afresh. */
const root = document.getElementById('root') as HTMLElement;
// A filter or a search in the address changes what the page shows, and an
// old-form ?view= address names a different page than the one served: the
// server rendered neither, so such a page is drawn afresh, not hydrated.
const q = new URLSearchParams(window.location.search);
const refined = ['cat', 'q', 'view', 'era', 'id', 'clue', 'order'].some(key => q.has(key));
const prerendered = root.hasChildNodes() && !refined && !document.documentElement.hasAttribute('data-client-render');
if (prerendered) {
  const hydrate = () => hydrateRoot(root, <App />, {
    // A mismatch between the prerendered HTML and the first client render is
    // recovered by React and recorded here, so a build can be checked for them.
    onRecoverableError: (err: unknown) => {
      (window.__hydration = window.__hydration || []).push(String(err && (err as Error).message || err));
      if (import.meta.env.DEV) console.warn('hydration', err);
    }
  });
  // The page's own chunk is fetched apart from this script (viewChunks.ts),
  // with the words it prints (lib/bodies/), and a page of the corrections
  // register its entries beside it (lib/corrections.ts); the printed page
  // stays up until they are here, so the first render is the one the server made.
  const here = parse(window.location.pathname, window.location.search, window.location.hash);
  const own = chunkOf(here.view);
  const entries = registerFor(here);
  if (own || entries) Promise.all([own ? own.load() : null, entries]).then(hydrate, hydrate);
  else hydrate();
} else {
  const draw = () => {
    root.innerHTML = '';
    createRoot(root).render(<App />);
  };
  // The board's address arrives with a listing for crawlers and without its
  // canvas. Wiping the listing first left a blank page and "loading the
  // canvas…" for as long as the chunk took, and the chunk was only asked for
  // once this script had run. The page now names the chunk (prerender.ts),
  // the listing stays up until it is here, and the page is drawn once. A page
  // drawn afresh that reads papers the document did not bring — a search, a
  // card opened on the board, an old address — waits for those the same way.
  const here = parse(window.location.pathname, window.location.search, window.location.hash);
  const board = here.view === 'board' ? loadBoard() : null;
  const papers = papersFor(here, null);
  const own = chunkOf(here.view);
  const chunk = own ? own.load() : null;
  const entries = registerFor(here);
  if (board || papers || chunk || entries) Promise.all([board, papers, chunk, entries]).then(draw, draw);
  else draw();
}

// Give a pointer time to settle on a link before downloading anything.
// Touch and keyboard intent is immediate. Respect reduced-data preferences.
function warm(a: HTMLAnchorElement) {
  const to = parse(a.pathname, a.search, a.hash);
  if (to.view === 'board') void loadBoard().catch(() => {});
  void papersFor(to, null);
  const own = chunkOf(to.view);
  if (own && !own.now()) void own.load().catch(() => {});
  registerFor(to)?.catch(() => {});
}

if (!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) {
  const link = (target: EventTarget | null) => target instanceof Element ? target.closest('a[href]') : null;
  let timer: ReturnType<typeof setTimeout>;
  const cancel = () => clearTimeout(timer);
  const intent = (e: Event) => {
    const a = link(e.target);
    if (!(a instanceof HTMLAnchorElement) || a.origin !== location.origin || a.hasAttribute('data-preview')) return;
    if (e instanceof PointerEvent && link(e.relatedTarget) === a) return;
    cancel();
    if (e.type === 'pointerover') timer = setTimeout(() => warm(a), 140);
    else warm(a);
  };
  document.addEventListener('pointerout', e => { if (link(e.target) !== link(e.relatedTarget)) cancel(); });
  for (const type of ['pointerover', 'focusin', 'touchstart']) document.addEventListener(type, intent, { passive: true });
}
