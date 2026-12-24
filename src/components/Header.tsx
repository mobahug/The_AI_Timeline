import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Bookmark, ChevronRight, Clock3, FolderOpen, ListTree, Menu, Network, Search } from 'lucide-react';
import { Link, useNav } from './kit';
import { Drawer, SaveButton } from './Drawer';
import { useMode } from '../lib/mode';
import { useSaved } from '../lib/saved';
import { BASE } from '../lib/url';
import { whenOf } from '../lib/data';
import { photoOf } from '../lib/wiki';
import type { Graph, ViewId } from '../lib/types';
import '../styles/navigation.css';

const SearchPanel = lazy(() => import('./Search'));

const primary = [
  { view: 'landing', label: 'Evidence board', icon: Network, views: ['landing', 'board'] },
  { view: 'archive', label: 'Timeline', icon: ListTree, views: ['archive', 'plates', 'mosaic', 'card'] },
  { view: 'leads', label: 'Case files', icon: FolderOpen, views: ['leads', 'lead', 'questions', 'question', 'checks', 'check'] },
  { view: 'latest', label: 'Latest', icon: Clock3, views: ['latest'] }
] as const;

const sections: [string, [ViewId, string][]][] = [
  ['Explore', [['board', 'All connections'], ['line', 'History by chapter'], ['machines', 'Try the machines'], ['charts', 'Charts'], ['horizon', 'Future scenarios']]],
  ['Investigate', [['case', 'State of the case'], ['questions', 'Open questions'], ['checks', 'Headline checks'], ['predictions', 'Past predictions'], ['promises', 'Promises']]],
  ['Reference', [['files', 'People and organisations'], ['glossary', 'Glossary'], ['corrections', 'Corrections'], ['start', 'Board guide'], ['about', 'About and credits']]]
];

const clean = { category: 'all', query: '' };
type Panel = 'menu' | 'saved' | 'search';

function MenuLinks({ close }: { close: () => void }) {
  const [mode, setMode] = useMode();
  const { route } = useNav();
  return (
    <div className="drawer-content">
      <nav className="menu-primary" aria-label="Main views">
        {primary.map(({ view, label, icon: Icon }) =>
          <Link to={{ view, ...clean }} key={view} onClick={close}><Icon size={18} /> {label}</Link>
        )}
      </nav>
      <div className="menu-mode">
        <span>Reading detail</span>
        <div className="segmented">
          {(['brief', 'full'] as const).map(m => <button key={m} onClick={() => setMode(m)} aria-pressed={mode === m}>{m === 'brief' ? 'Brief' : 'Full'}</button>)}
        </div>
      </div>
      {sections.map(([title, items]) => (
        <nav key={title} aria-label={title} className="menu-links">
          <h3 className="overline">{title}</h3>
          {items.map(([view, label]) => <Link key={view} to={{ view, ...clean }} aria-current={route.view === view ? 'page' : undefined}
            onClick={close}>{label}<ChevronRight size={16} /></Link>)}
        </nav>
      ))}
    </div>
  );
}

function SavedEvents({ graph, close }: { graph: Graph; close: () => void }) {
  const ids = useSaved().filter(id => Object.hasOwn(graph.index, id));
  return (
    <div className="drawer-content">
      {ids.length === 0 && <div className="drawer-empty">
        <Bookmark size={36} strokeWidth={1.4} /><h3>No saved events yet</h3>
        <p>Use the bookmark on an event to keep it here on this device.</p>
        <Link to={{ view: 'archive', ...clean }} onClick={close} className="ctl">Browse the timeline <ChevronRight size={17} /></Link>
      </div>}
      {ids.map(id => {
        const card = graph.index[id];
        const photo = photoOf(id);
        return (
          <div className="saved-row" key={id}>
            <Link to={{ view: 'card', id, ...clean }} onClick={close}>
              {photo && <img loading="lazy" src={photo.thumb} data-drawing={photo.drawing} alt="" width="62" height="56" />}
              <span><small>{card.future ? 'Scenario' : whenOf(card)}</small>{card.title}</span>
            </Link>
            <SaveButton id={id} compact />
          </div>
        );
      })}
    </div>
  );
}

export default function Header({ graph, barRef }: { graph: Graph; barRef: React.RefObject<HTMLDivElement | null> }) {
  const { route } = useNav();
  const saved = useSaved();
  const [panel, setPanel] = useState<Panel | null>(null);
  const close = () => setPanel(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || document.querySelector('dialog[open]')) return;
      const shortcut = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k';
      if (!shortcut && (e.key !== '/' || e.altKey || (e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable]')))) return;
      e.preventDefault();
      setPanel('search');
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('popstate', close);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('popstate', close); };
  }, []);
  return (
    <>
      <header className="masthead" data-chrome="header">
        <Link to={{ view: 'landing', ...clean }} className="brand" aria-label="The AI Timeline home">
          <img width="37" height="41" src={BASE + 'favicon.svg'} alt="" />The AI Timeline
        </Link>
        <nav className="primary-nav" aria-label="Primary">
          {primary.map(({ view, label, icon: Icon, views }) =>
            <Link key={view} to={{ view, ...clean }} aria-current={(views as readonly string[]).includes(route.view) ? 'page' : undefined}>
              <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
            </Link>
          )}
        </nav>
        <div className="mast-tools">
          <button className="search-control" onClick={() => setPanel('search')} aria-label="Search timeline" aria-keyshortcuts="/ Control+k Meta+k" aria-haspopup="dialog">
            <Search size={18} /><span>Search…</span><kbd>/</kbd>
          </button>
          <button className="icon-control" aria-label="Saved events" title="Saved events" aria-haspopup="dialog" onClick={() => setPanel('saved')}>
            <Bookmark size={21} strokeWidth={1.75} />{saved.length > 0 && <i aria-hidden="true" />}
          </button>
          <button className="icon-control" aria-label="Open menu" title="Menu" aria-haspopup="dialog" onClick={() => setPanel('menu')}><Menu size={24} strokeWidth={1.8} /></button>
        </div>
        <div className="read-progress" ref={barRef} />
      </header>
      {panel && <Drawer title={panel === 'menu' ? 'Menu' : panel === 'saved' ? 'Saved events' : 'Search'} close={close} kind={'drawer-' + panel}>
        {panel === 'menu' && <MenuLinks close={close} />}
        {panel === 'saved' && <SavedEvents graph={graph} close={close} />}
        {panel === 'search' && <Suspense fallback={<p role="status" className="drawer-content">Opening search…</p>}>
          <SearchPanel graph={graph} close={close} />
        </Suspense>}
      </Drawer>}
    </>
  );
}
