import React, { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { createPortal } from 'react-dom';
import { CATEGORIES, FIRST, LAST, NOW, accent } from '../lib/data';
import { TABS, tabOf, viewById } from '../lib/views';
import { useMode } from '../lib/mode';
import { useMatch } from '../lib/dom';
import { Btn, Link } from './kit';
import SearchBox from './Search';
import { INK, MONO, SANS, SERIF, GOLD, ROW_RULE, GUTTER, FADE, ink, micro } from '../lib/styles';
import type { Graph, Mode, Route, RoutePatch, ViewId } from '../lib/types';
import type { Navigate } from '../lib/url';
import type { SegmentItem } from './kit';

/* One row. The wordmark, then the pages a reader moves between: the latest
   first, because most readers who come back came for what is new, then the six
   doors — the line (the argument in order), the board (the wall with the
   strings), the leads, the charts, the archive, the files. Start here and
   About sit to the right with the search and the brief / full switch. The
   category filter is a second, slimmer row, and only on the pages it filters
   (the board, the archive, the horizon) or while a filter is set, so that
   every other page keeps a quiet header. */
const DOORS: SegmentItem[] = [viewById.latest, ...TABS].map((v) => ({ id: v.id, label: v.label, to: { view: v.id }, hint: v.hint }));
const ASIDE: SegmentItem[] = (['start', 'about'] as const).map((id) => ({ id, label: viewById[id].label, to: { view: id }, hint: viewById[id].hint }));
const FILTERED: ViewId[] = ['board', 'archive', 'plates', 'mosaic', 'horizon'];

/* Both chromes are in the document at once and CSS chooses between them, so the
   page the server sends is already the page the reader gets: no width is
   measured, nothing is swapped after hydration. The breakpoint lives in
   base.css — .chrome-narrow / .chrome-desk at 1180, the narrowest window the
   one row holds in.

   The one width the script still asks about is the sheet's: it is a modal
   portalled outside both wrappers, and widening the window past the breakpoint
   with it up must release the page. That query is the same string as the CSS
   rule — a fractional width must not leave the Menu button visible and dead. */
const PHONE_Q = '(max-width: 1179.98px)';

/** The brief / full switch. Brief is the outline; full is the whole file. */
function ModeSwitch({ size }: { size?: 'lg' | 'md' }) {
  const [mode, setMode] = useMode();
  const items: [Mode, string][] = [['brief', 'Brief'], ['full', 'Full']];
  return (
    <div role="group" aria-label="Detail" title="Brief shows the landmark cards and one quote per card; Full shows every card, string, figure, name and source" style={{ display: 'flex', gap: 2, padding: 2, background: 'rgba(243,240,234,0.08)', borderRadius: 5, flex: 'none' }}>
      {items.map(([id, label]) => {
        const on = mode === id;
        return (
          <button
            key={id}
            type="button"
            className="ix ix-seg"
            aria-pressed={on}
            onClick={() => setMode(id)}
            style={{
              font: '500 13px/1.2 ' + SANS, padding: size === 'lg' ? '11px 16px' : '7px 12px', borderRadius: 4, border: 'none', cursor: 'pointer',
              background: on ? INK : 'transparent', color: on ? '#0a0a0b' : ink(3)
            }}
          >{label}</button>
        );
      })}
    </div>
  );
}

/** The heading above each block of the sheet. */
const sheetLabel = { ...micro(5, 'section'), margin: '28px 0 8px' };

export interface HeaderProps {
  route: Route;
  navigate: Navigate;
  year: string;
  barRef: RefObject<HTMLDivElement | null>;
  status: string;
  graph: Graph;
}

export default function Header({ route, navigate, year, barRef, status, graph }: HeaderProps) {
  const activeView = tabOf(route.view);
  // Only the sheet asks, and only about itself — see PHONE_Q.
  const phone = useMatch(PHONE_Q);
  const filterRow = FILTERED.includes(route.view) || route.category !== 'all';
  const [open, setOpen] = useState(false);

  // A focused row must never land under the sticky chrome: the document's
  // scroll padding follows the header's measured height.
  const headerRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = headerRef.current;
    if (!el || !window.ResizeObserver) return;
    const apply = () => { document.documentElement.style.scrollPaddingTop = el.offsetHeight + 8 + 'px'; };
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    apply();
    return () => { ro.disconnect(); document.documentElement.style.scrollPaddingTop = ''; };
  }, []);

  // Choosing anything closes the sheet, so the board is never left behind it.
  const close = () => setOpen(false);
  const go = (patch: RoutePatch, replace?: boolean) => { navigate(patch, replace); close(); };

  // The sheet is modal in fact, not just in name. While it is up the page behind
  // it is inert, focus starts on Close and cycles inside, and closing hands focus
  // back to the Menu button it came from. Keyed on the sheet actually showing —
  // widening the window past the breakpoint with it open must release the page.
  const sheet = phone && open;
  const menuBtn = useRef<HTMLElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!sheet) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const page = document.getElementById('root');
    if (page) page.inert = true;
    const focusable = () => [...(sheetRef.current ? sheetRef.current.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])') : [])];
    const first = focusable()[0];
    if (first) first.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); return; }
      if (e.key !== 'Tab') return;
      const items = focusable();
      if (!items.length) return;
      const a = items[0];
      const z = items[items.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      if (page) page.inert = false;
      window.removeEventListener('keydown', onKey);
      if (menuBtn.current) menuBtn.current.focus();
    };
  }, [sheet]);

  /* A filter is a refinement of the page, not a new page: it replaces the entry.
     The chips are built twice — once for the desk row, once for the sheet — and
     the difference between them is settled here, at the call site, rather than
     by a width the script has to measure. */
  const filtersFor = (place: 'desk' | 'sheet') => (
    <div style={{
      display: 'flex', gap: 5, minWidth: 0,
      // On a desk the chips take what the row leaves and scroll sideways past
      // it, so the doors, the filter and the search always hold one line.
      ...(place === 'sheet'
        ? { flexWrap: 'wrap' as const }
        : { flex: '1 1 0', flexWrap: 'nowrap' as const, overflowX: 'auto' as const, scrollbarWidth: 'none' as const, paddingBottom: 1,
            // The row is cut at the edge while it scrolls; the fade says there is more.
            maskImage: 'linear-gradient(to right, #000 calc(100% - 28px), transparent)',
            WebkitMaskImage: 'linear-gradient(to right, #000 calc(100% - 28px), transparent)' })
    }}>
      {[{ id: 'all', label: 'All' }, ...CATEGORIES].map((c) => {
        const on = route.category === c.id;
        return (
          <button
            key={c.id}
            type="button"
            className="ix ix-seg"
            aria-pressed={on}
            onClick={() => go({ category: c.id }, true)}
            style={{
              font: '500 13px/1.2 ' + SANS, padding: place === 'sheet' ? '12px 14px' : '7px 12px', borderRadius: 999, cursor: 'pointer',
              whiteSpace: 'nowrap',
              border: '1px solid ' + (on ? 'transparent' : 'rgba(243,240,234,0.22)'),
              background: on ? (c.id === 'all' ? INK : accent(c.id, 0)) : 'transparent',
              color: on ? '#0a0a0b' : ink(3)
            }}
          >
            {c.id !== 'all' && (
              <span style={{
                display: 'inline-block', width: 8, height: 8, borderRadius: '50%', marginRight: 7,
                verticalAlign: 'middle', background: accent(c.id, 0),
                border: on ? '1px solid rgba(0,0,0,0.35)' : 'none'
              }} />
            )}
            {c.label}
          </button>
        );
      })}
    </div>
  );

  /* Both fields are in the document; only one of them is ever on screen. They
     carry different ids so the two listboxes cannot claim the same one, and the
     shortcut only answers the field a reader can actually see. */
  const searchFor = (place: 'desk' | 'sheet') => (
    <SearchBox
      id={'search-' + place}
      graph={graph}
      value={route.query}
      onChange={(v) => navigate({ query: v }, true)}
      narrow={place === 'sheet'}
    />
  );

  const wordmark = (spaced: string) => (
    <Link to={{ view: 'landing' }} style={{ font: '400 ' + spaced + '/1 ' + SERIF, letterSpacing: '-0.01em', color: INK, textDecoration: 'none', whiteSpace: 'nowrap', padding: '6px 0' }}>
      The AI Timeline
    </Link>
  );

  const yearMark = (place: 'desk' | 'narrow') => (
    <span style={{
      // Longhands, not the `font` shorthand: the two chromes set different
      // sizes, and React will not update a shorthand beside a longhand.
      fontFamily: SERIF, fontWeight: 400, fontSize: place === 'desk' ? 22 : 20, lineHeight: 0.9, letterSpacing: '-0.02em',
      fontVariantNumeric: 'tabular-nums', minWidth: 52, textAlign: 'right',
      color: Number(year) > NOW ? ink(3) : INK
    }}>{year}</span>
  );

  return (
    <header ref={headerRef} data-chrome="header" style={{
      position: 'sticky', top: 0, zIndex: 40, background: 'rgba(10,10,11,0.9)',
      backdropFilter: 'blur(18px) saturate(1.4)', borderBottom: '1px solid rgba(243,240,234,0.1)'
    }}>
      {/* ── the narrow chrome: one row and a way into the sheet ── */}
      <div className="chrome chrome-narrow" style={{ maxWidth: 1400, margin: '0 auto', padding: '8px ' + GUTTER + ' 8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'nowrap' }}>
          {wordmark('21px')}
          <span style={{ flex: 1 }} />
          {yearMark('narrow')}
          <Btn
            ref={menuBtn}
            size="lg"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-label={open ? 'Close menu' : 'Open menu'}
          >{open ? 'Close' : 'Menu'}</Btn>
        </div>
      </div>

      {/* ── the desk chrome: one row, and the filter's row where it applies ── */}
      <div className="chrome chrome-desk" style={{ maxWidth: 1400, margin: '0 auto', padding: '10px ' + GUTTER, flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
          {wordmark('23px')}
          <nav aria-label="Primary" style={{ display: 'flex', gap: 2, marginLeft: 18, flex: 'none' }}>
            {DOORS.map((d) => {
              const on = activeView === d.id;
              return (
                <Link
                  key={d.id}
                  to={d.to}
                  className="ix-seg"
                  title={d.hint}
                  aria-current={on ? 'page' : undefined}
                  style={{
                    font: '500 14.5px/1.2 ' + SANS, padding: '9px 11px', borderRadius: 5, whiteSpace: 'nowrap', textDecoration: 'none',
                    background: on ? 'rgba(243,240,234,0.12)' : 'transparent', color: on ? INK : ink(3)
                  }}
                >{d.label}</Link>
              );
            })}
          </nav>
          <span style={{ flex: 1 }} />
          <nav aria-label="Secondary" style={{ display: 'flex', gap: 2, flex: 'none' }}>
            {ASIDE.map((d) => {
              const on = activeView === d.id;
              return (
                <Link
                  key={d.id}
                  to={d.to}
                  className="ix-seg"
                  title={d.hint}
                  aria-current={on ? 'page' : undefined}
                  style={{
                    font: '500 14.5px/1.2 ' + SANS, padding: '9px 10px', borderRadius: 5, whiteSpace: 'nowrap', textDecoration: 'none',
                    background: on ? 'rgba(243,240,234,0.12)' : 'transparent', color: on ? INK : d.id === 'start' ? GOLD : ink(3)
                  }}
                >{d.label}</Link>
              );
            })}
          </nav>
          {searchFor('desk')}
          <ModeSwitch />
        </div>

        {filterRow && (
          <div style={{ display: 'flex', gap: 12, flexWrap: 'nowrap', alignItems: 'center', minWidth: 0 }}>
            <span style={{ font: '400 13px/1.2 ' + SANS, color: ink(4), flex: 'none' }}>Show</span>
            {filtersFor('desk')}
            <span style={{ font: '400 13px/1.2 ' + MONO, color: ink(4), whiteSpace: 'nowrap', flex: 'none' }}>{status}</span>
            {yearMark('desk')}
          </div>
        )}
      </div>

      {sheet && createPortal(
        <div
          ref={sheetRef}
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          style={{
            position: 'fixed', inset: 0, zIndex: 80, background: 'rgba(10,10,11,0.97)',
            backdropFilter: 'blur(18px)', overflowY: 'auto', overscrollBehavior: 'contain',
            padding: '10px ' + GUTTER + ' calc(24px + env(safe-area-inset-bottom))', display: 'flex', flexDirection: 'column',
            animation: FADE
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 40 }}>
            <span style={{ font: '400 21px/1 ' + SERIF, color: INK }}>The AI Timeline</span>
            <span style={{ flex: 1 }} />
            <Btn tone="dim" size="lg" onClick={close} aria-label="Close menu">Close</Btn>
          </div>

          <div style={sheetLabel}>Go to</div>
          <nav aria-label="Primary">
            <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
              {[ASIDE[0], ...DOORS, ASIDE[1]].map((d) => {
                const on = activeView === d.id;
                return (
                  <li key={d.id}>
                    <Link
                      to={d.to}
                      className="ix-row"
                      onClick={close}
                      aria-current={on ? 'page' : undefined}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 12, minHeight: 56, padding: '7px 0 7px 12px',
                        borderBottom: ROW_RULE, borderLeft: '2px solid ' + (on ? INK : 'transparent')
                      }}
                    >
                      <span style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
                        <span style={{ font: '400 20px/1.2 ' + SERIF, letterSpacing: '-0.015em', color: on ? INK : d.id === 'start' ? GOLD : ink(2) }}>{d.label}</span>
                        {d.hint && <span style={{ font: '400 13px/1.35 ' + MONO, color: ink(5) }}>{d.hint}</span>}
                      </span>
                      {on && <span style={{ ...micro(5), marginLeft: 'auto', paddingRight: 4 }}>here</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div style={sheetLabel}>Detail</div>
          <ModeSwitch size="lg" />

          <div style={sheetLabel}>Show only · category</div>
          {filtersFor('sheet')}

          <div style={sheetLabel}>Search</div>
          {searchFor('sheet')}

          <div style={{ marginTop: 'auto', paddingTop: 30, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ font: '400 13px/1.6 ' + MONO, color: ink(5) }}>{status}</span>
          </div>
        </div>,
        document.body
      )}

      <div style={{ height: 1, background: 'rgba(243,240,234,0.1)' }}>
        <div ref={barRef} style={{ height: 1, width: '0%', background: GOLD }} />
      </div>
    </header>
  );
}
