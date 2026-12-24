import React, { useEffect, useMemo, useRef, useState } from 'react';
import { catLabel } from '../lib/data';
import { LEADS } from '../lib/leads';
import { ALL_ENTITIES, searchText } from '../lib/files';
import { loadSearch, usePapers } from '../lib/papers';
import { ArrowRight, Search, X } from 'lucide-react';
import { Link, useNav } from './kit';
import type { Entity, Graph, RoutePatch } from '../lib/types';

const norm = (s: string | number | null | undefined) => String(s || '').toLowerCase();

/** One hit in the list: what it is, what to show, and where it goes. */
export interface SearchItem { kind: string; id: string; label: string; sub: string; to: RoutePatch }
export interface SearchGroup { group: string; items: SearchItem[] }

/* The fields a hit is ranked on, whichever kind of entity carries them. */
type Ranked = { role?: string; short?: string };

/** Rank a match: a title that starts with the query outranks one that contains
 *  it, which outranks a hit in the body. */
function score(q: string, primary: string, secondary: string) {
  const p = norm(primary);
  if (p.startsWith(q)) return 3;
  if (p.includes(q)) return 2;
  if (norm(secondary).includes(q)) return 1;
  return 0;
}

export function searchAll(graph: Graph, query: string, limit = 6): SearchGroup[] {
  const q = norm(query).trim();
  if (!q || q.length < 2) return [];
  const cards = graph.all
    .map((e) => ({ s: score(q, e.title, searchText(e)), e }))
    .filter((x) => x.s).sort((a, b) => b.s - a.s || a.e.year - b.e.year).slice(0, limit)
    .map(({ e }): SearchItem => ({ kind: 'card', id: e.id, label: e.title, sub: e.year + ' · ' + catLabel(e.category), to: { view: 'card', id: e.id } }));
  const leads = LEADS
    .map((l) => ({ s: score(q, l.title, l.question + ' ' + l.blurb), l }))
    .filter((x) => x.s).sort((a, b) => b.s - a.s).slice(0, 3)
    .map(({ l }): SearchItem => ({ kind: 'lead', id: l.id, label: l.title, sub: 'Case file · ' + l.rungs.length + ' events', to: { view: 'lead', id: l.id } }));
  const names = ALL_ENTITIES
    .map((x: Entity & Ranked) => ({ s: score(q, [x.label, ...(x.aka || [])].join(' '), x.role || x.short || ''), x }))
    .filter((y) => y.s).sort((a, b) => b.s - a.s).slice(0, limit)
    .map(({ x }): SearchItem => ({ kind: x.kind, id: x.id, label: x.label, sub: x.kind === 'term' ? 'Term · ' + (x.short || '') : (x.kind === 'person' ? 'Person · ' : 'Organisation · ') + (x.role || ''), to: { view: x.kind, id: x.id } }));
  return [
    { group: 'Cards', items: cards },
    { group: 'Leads', items: leads },
    { group: 'Names and terms', items: names }
  ].filter((g) => g.items.length);
}

export default function SearchPanel({ graph, close }: { graph: Graph; close: () => void }) {
  const { navigate } = useNav();
  const [value, setValue] = useState('');
  const [cursor, setCursor] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const papers = usePapers();
  const groups = useMemo(() => searchAll(graph, value), [graph, value, papers]);
  const flat = groups.flatMap(g => g.items);
  const trimmed = value.trim();
  const archive = { view: 'archive', query: trimmed, category: 'all' } as const;

  useEffect(() => { inputRef.current?.focus(); }, []);
  useEffect(() => {
    if (trimmed.length > 1) loadSearch().catch(() => {});
  }, [trimmed.length > 1]);
  useEffect(() => {
    if (cursor >= 0) document.getElementById('hit-' + cursor)?.scrollIntoView({ block: 'nearest' });
  }, [cursor]);
  const change = (q: string) => { setCursor(-1); setValue(q); inputRef.current?.focus(); };
  return (
    <div className="drawer-content">
      <div className="lookup">
        <Search size={20} />
        <input ref={inputRef} role="combobox" aria-controls="search-results" aria-expanded={flat.length > 0}
          aria-activedescendant={flat[cursor] ? 'hit-' + cursor : undefined}
          aria-label="Search events, people and terms" autoComplete="off" placeholder="Events, people, terms…" value={value}
          onChange={e => change(e.currentTarget.value)}
          onKeyDown={e => {
            if (e.nativeEvent.isComposing) return;
            if (flat.length && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
              e.preventDefault();
              setCursor(c => e.key === 'ArrowUp' ? (c < 1 ? flat.length - 1 : c - 1) : (c + 1) % flat.length);
            } else if (e.key === 'Enter' && trimmed) {
              e.preventDefault();
              navigate(flat[cursor] ? { category: 'all', query: '', ...flat[cursor].to } : archive);
              close();
            }
          }} />
        {value && <button className="icon-control" aria-label="Clear search" onClick={() => change('')}><X size={16} /></button>}
      </div>
      {!trimmed && <div className="search-starters">
        <h3 className="overline">Try a search</h3>
        {['Alan Turing', 'Neural networks', 'ChatGPT', '2026'].map(term =>
          <button key={term} onClick={() => change(term)}>{term}<ArrowRight size={17} /></button>)}
      </div>}
      {trimmed && !flat.length && <p role="status">{trimmed.length < 2 ? 'Enter at least two characters.' : 'No matches. Try a name, year or shorter term.'}</p>}
      <div id="search-results" role="listbox" aria-label="Search results" hidden={!flat.length}>
        {groups.map(g => <div key={g.group} role="group" aria-label={g.group}>
          <div className="overline">{g.group === 'Cards' ? 'Events' : g.group === 'Leads' ? 'Case files' : g.group}</div>
          {g.items.map(item => {
            const index = flat.indexOf(item);
            return <Link key={item.kind + item.id} to={{ ...item.to, category: 'all', query: '' }} className="search-hit" role="option"
              id={'hit-' + index} aria-selected={cursor === index} onClick={close}>
              <span>{item.label}</span><small>{item.sub}</small>
            </Link>;
          })}
        </div>)}
      </div>
      {trimmed.length > 1 && <Link className="ctl" to={archive} onClick={close}>Search the timeline <ArrowRight size={17} /></Link>}
    </div>
  );
}
