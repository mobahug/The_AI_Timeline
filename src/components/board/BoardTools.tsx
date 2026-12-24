import React from 'react';
import { ChevronDown, Filter, LayoutGrid, Rows3 } from 'lucide-react';
import { CATEGORIES, NOW } from '../../lib/data';
import { chapters } from '../../lib/chapters';
import { useMode } from '../../lib/mode';
import { useNav } from '../kit';
import '../../styles/map.css';

interface Props {
  dates: [number, number];
  count: number;
  grouped: boolean;
  onGroup: (group: boolean) => void;
  jump: (year: number) => void;
}

export function BoardTools({ dates, count, grouped, onGroup, jump }: Props) {
  const { route, navigate } = useNav();
  const [, setMode, full] = useMode();
  function filter(category: string) {
    navigate({ view: 'board', category, query: '' });
  }
  const range = dates[0] === dates[1] ? dates[0] : dates.join('–');
  return (
    <div className="map-tools case-tools">
      <h1>Connections</h1>
      <span className="map-count">{count} entries</span>
      <label className="map-control">
        <select value="" aria-label="Jump to era" onChange={e => jump(Number(e.currentTarget.value))}>
          <option value="" disabled>{count ? range : 'Jump to era'}</option>
          {chapters.map(c => <option value={c.year} key={c.year}>{c.range} · {c.label}</option>)}
          <option value={NOW + 1}>Scenarios</option>
        </select>
        <ChevronDown size={16} />
      </label>
      <label className="map-control">
        <Filter size={15} />
        <select value={route.category} aria-label="Filter by category" onChange={e => filter(e.target.value)}>
          <option value="all">All topics</option>
          {CATEGORIES.map(c => <option value={c.id} key={c.id}>{c.label}</option>)}
        </select>
        <ChevronDown size={16} />
      </label>
      {route.query && <button className="map-query" title="Clear search" onClick={() => filter(route.category)}>{route.query} ×</button>}
      <div className="segmented" role="group" aria-label="Events shown">
        <button aria-pressed={!full} onClick={() => setMode('brief')}>Highlights</button>
        <button aria-pressed={full} onClick={() => setMode('full')}>All</button>
      </div>
      <button className="icon-control" aria-pressed={grouped} aria-label="Group by topic" title={grouped ? 'Arrange by date' : 'Group by topic'} onClick={() => onGroup(!grouped)}>
        {grouped ? <LayoutGrid size={18} /> : <Rows3 size={18} />}
      </button>
    </div>
  );
}
