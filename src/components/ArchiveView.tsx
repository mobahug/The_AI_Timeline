import React from 'react';
import { ArrowUpRight, ArrowDownWideNarrow, ArrowUpWideNarrow, ChevronDown, Image, LayoutGrid, List, Search, X } from 'lucide-react';
import { AHEAD, CATEGORIES, LAST, NOW } from '../lib/data';
import { chapterFor, chapters } from '../lib/chapters';
import { EventList } from './EventList';
import { NewsDesk } from './NewsDesk';
import { Link } from './kit';
import type { Event, Route, ViewId } from '../lib/types';
import type { Navigate } from '../lib/url';
import '../styles/reading.css';

const modes = [
  { id: 'archive', label: 'List', icon: List },
  { id: 'plates', label: 'Gallery', icon: LayoutGrid },
  { id: 'mosaic', label: 'Photos', icon: Image }
] as const;

const scenarios = { year: NOW + 1, end: LAST, title: 'Future scenarios', range: AHEAD + '–' + LAST };
const periods = [...chapters, scenarios];
const defaults = { category: 'all', query: '', era: null, newest: false };

export interface ArchiveViewProps { mode: ViewId; items: Event[]; route: Route; navigate: Navigate }

function ArchiveView({ mode, items, route, navigate }: ArchiveViewProps) {
  const active = periods.find(p => p.year === route.era);
  const groups = periods.filter(p => !active || active === p).map(p => ({
    ...p, events: items.filter(e => (chapterFor(e) || scenarios) === p)
  })).filter(p => p.events.length);
  if (route.newest) {
    groups.forEach(p => p.events.reverse());
    groups.sort((a, b) => Number(a.year > NOW) - Number(b.year > NOW) || b.year - a.year);
  }
  const visible = groups.flatMap(g => g.events);
  const total = visible.filter(e => !e.future).length;
  const future = visible.length - total;
  const filtered = !!(route.category !== 'all' || route.query || active);
  const Sort = route.newest ? ArrowDownWideNarrow : ArrowUpWideNarrow;
  const count = [
    (total || !future) && total + (total === 1 ? ' event' : ' events'),
    future && future + (future === 1 ? ' scenario' : ' scenarios')
  ].filter(Boolean).join(' · ');
  return (
    <div className="reading-page timeline">
      <div className="section-lead">
        <h1>Timeline</h1>
        <nav className="segmented" aria-label="Timeline layout">
          {modes.map(({ id, label, icon: Icon }) =>
            <Link key={id} to={{ view: id, era: route.era, newest: route.newest }} aria-label={label} title={label} aria-current={mode === id ? 'page' : undefined}>
              <Icon size={16} /><span>{label}</span>
            </Link>
          )}
        </nav>
      </div>
      <div className="time-filters" role="search" aria-label="Filter the timeline">
        <div className="lookup">
          <Search size={18} />
          <input type="text" aria-label="Find an event" placeholder="Find an event…" value={route.query}
            onChange={e => navigate({ query: e.currentTarget.value }, true)}
            onKeyDown={e => { if (e.key === 'Escape') navigate({ query: '' }, true); }} />
          {route.query && <button className="icon-control" aria-label="Clear search" onClick={() => navigate({ query: '' }, true)}><X size={17} /></button>}
        </div>
        <label className="field-control">
          <select value={active?.year || ''} aria-label="Era" onChange={e => navigate({ era: Number(e.target.value) || null })}>
            <option value="">All eras</option>
            {periods.map(p => <option key={p.year} value={p.year}>{p.range} · {p.title}</option>)}
          </select>
          <ChevronDown size={16} />
        </label>
        <label className="field-control">
          <select value={route.category} aria-label="Category" onChange={e => navigate({ category: e.target.value })}>
            <option value="all">All categories</option>
            {CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
          <ChevronDown size={16} />
        </label>
        <button className="ctl sort-control" onClick={() => navigate({ newest: !route.newest }, true)}>
          <Sort size={17} /> {route.newest ? 'Newest first' : 'Oldest first'}
        </button>
      </div>
      <div className="results-meta">
        <span role="status">{count}</span>
        {filtered && <button onClick={() => navigate(defaults)}><X size={14} />Clear filters</button>}
      </div>
      {mode === 'archive' && route.newest && !filtered && <NewsDesk compact />}
      {groups.length === 0 && <div className="drawer-empty">
        <h2>No matching events</h2><p>Try a different search or clear the filters.</p>
        <button className="ctl" onClick={() => navigate(defaults)}>Show all events</button>
      </div>}
      {groups.map(g => (
        <section key={g.year} className="period" id={'era-' + g.year}>
          <div className="period-head">
            <h2>{g.title}</h2><span>{g.range}</span>
            {g.year <= NOW
              ? <Link to={{ view: 'landing', era: g.year, category: 'all', query: '' }}>View board <ArrowUpRight size={15} /></Link>
              : <Link to={{ view: 'horizon', category: 'all', query: '' }}>Explore scenarios <ArrowUpRight size={15} /></Link>}
          </div>
          {g.year > NOW && <p className="section-note">These are possible outcomes. Years are illustrative.</p>}
          <EventList items={g.events} layout={mode} />
        </section>
      ))}
    </div>
  );
}

export default React.memo(ArchiveView);
