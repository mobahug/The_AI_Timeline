import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { ArrowUpRight, ChevronLeft, ChevronRight, CircleHelp, Expand, Minus, Plus, RotateCcw } from 'lucide-react';
import { Drawer } from './Drawer';
import { Link, useNav } from './kit';
import { Neuron, PencilRing, Question } from './wall/Illustrations';
import { Threads, poses } from './wall/Threads';
import { useWall } from './wall/useWall';
import { chapterFor, chapterOf, chapters, firstCase, nameOf } from '../lib/chapters';
import { whenOf } from '../lib/data';
import { photoOf, photoAttrs } from '../lib/wiki';
import type { Chapter } from '../lib/chapters';
import type { Clue, Edge, Graph } from '../lib/types';
import type { CSSProperties } from 'react';
import '../styles/wall.css';

const Evidence = lazy(() => import('./wall/Evidence'));

function EraRail({ active }: { active: Chapter }) {
  const { navigate } = useNav();
  const rail = useRef<HTMLDivElement>(null);
  const position = chapters.indexOf(active);
  const go = (era: Chapter) => navigate({ view: 'landing', era: era.year, category: 'all', query: '' });
  useEffect(() => {
    const center = () => {
      const row = rail.current;
      const link = row?.querySelector<HTMLElement>('[aria-current]');
      if (row && link) row.scrollLeft = link.offsetLeft - (row.clientWidth - link.offsetWidth) / 2;
    };
    center();
    window.addEventListener('resize', center);
    return () => window.removeEventListener('resize', center);
  }, [active]);
  return (
    <nav className="eras" aria-label="Choose an era">
      <button className="step-era" aria-label="Previous era" disabled={position === 0} onClick={() => go(chapters[position - 1])}>
        <ChevronLeft size={22} />
      </button>
      <div className="era-track" ref={rail}>
        {chapters.map(era => (
          <Link to={{ view: 'landing', era: era.year, category: 'all', query: '' }} key={era.year}
            className="era-link" aria-current={era === active ? 'step' : undefined}>
            <span className="era-years">{era.range}</span>
            <i aria-hidden="true" />
            <span className="era-label">{era.label}</span>
          </Link>
        ))}
      </div>
      <button className="step-era" aria-label="Next era" disabled={position === chapters.length - 1} onClick={() => go(chapters[position + 1])}>
        <ChevronRight size={22} />
      </button>
    </nav>
  );
}

function Help({ close }: { close: () => void }) {
  return (
    <Drawer title="How to explore" close={close}>
      <div className="drawer-content board-guide">
        <h3>Open a card</h3><p>Read the event, check its sources or save it for later.</p>
        <h3>Follow the red string</h3><p>Select a thread to read why two events are linked. Some connections trace an influence. Others compare two ideas.</p>
        <h3>Move through time</h3><p>Choose an era below the board. The timeline lists every event in that period.</p>
        <div className="desktop-guide"><h3>Rearrange the board</h3><p>Drag a photograph or the wall. Use the zoom controls for a closer look. Reset restores the original arrangement.</p></div>
        <Link to={{ view: 'board', query: '', category: 'all' }} className="ctl" onClick={close}>Explore all connections <ArrowUpRight size={17} /></Link>
      </div>
    </Drawer>
  );
}

export default function Landing({ graph }: { graph: Graph }) {
  const { route, navigate } = useNav();
  const selected = route.id && Object.hasOwn(graph.index, route.id) ? graph.index[route.id] : null;
  const clue = route.clue && graph.edges.find(e => e.from === route.clue?.from && e.to === route.clue.to);
  const chapter = (route.era ? chapterOf(route.era) : chapterFor(selected)) || firstCase;
  const number = String(chapters.indexOf(chapter) + 1).padStart(2, '0');
  const count = graph.all.filter(e => chapterFor(e) === chapter).length;
  const [hovered, setHovered] = useState<string | null>(null);
  const [help, setHelp] = useState(false);
  const raised = graph.edges.find(e => e.id === hovered);
  const wall = useWall(chapter.year);
  const opened = useRef(false);

  useEffect(() => { setHovered(null); setHelp(false); }, [chapter, route.id, route.clue]);
  const inspect = (id: string | null, edge: Clue | null) => {
    if (!selected && !clue) opened.current = true;
    navigate({ id, clue: edge ? { from: edge.from, to: edge.to } : null, era: chapter.year }, !!(selected || clue));
  };
  const clear = () => {
    if (opened.current) { opened.current = false; window.history.back(); }
    else navigate({ id: null, clue: null, era: chapter.year }, true);
  };
  const connect = (edge: Edge) => inspect(null, edge);
  const detail = selected || clue;
  return (
    <section className="wall" aria-label="The AI Timeline investigation board">
      <div className="wall-main">
        <div className="case-heading">
          <div className="file-title" aria-live="polite" aria-atomic="true">
            <div className="case-index"><span>Era {number}</span><b aria-hidden="true" />{chapter.range}</div>
            <h1>{chapter.title}</h1>
          </div>
          <Link to={{ view: 'archive', era: chapter.year, query: '', category: 'all' }} className="ctl events-link">
            <span><span className="view-all">View all </span>{count} events</span><ArrowUpRight size={16} />
          </Link>
        </div>

        <div className="pin-surface" {...wall.controls} data-dragging={wall.dragging !== null || undefined}>
          <div className="pin-canvas" ref={wall.canvas}
            style={{ transform: 'translate(' + wall.pan.x + 'px, ' + wall.pan.y + 'px) scale(' + wall.zoom + ')' }}>
            <Question text={chapter.question} />
            {chapter === firstCase &&
              <svg aria-hidden="true" className="chalk" viewBox="0 0 142 76" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
                <path d="M135 7Q76 1 43 23Q23 36 11 66M5 43L10 67Q18 59 34 52" strokeWidth="2.3" />
                <path d="M125 6Q43-1 16 53M7 49L9 67 28 54" strokeWidth="1.1" />
              </svg>}
            {chapter.cards.map(({ id, label }, i) => {
              const event = graph.index[id];
              const photo = photoOf(id);
              const p = poses[i];
              const shift = wall.offsets[i];
              const lit = raised && (raised.from === id || raised.to === id);
              const style = {
                '--x': p.x + (shift?.x || 0) + '%', '--y': p.y + (shift?.y || 0) + '%',
                '--mx': p.mx + '%', '--my': p.my + '%', '--turn': p.angle + 'deg',
                '--width': p.w, '--height': p.h
              } as CSSProperties;
              return (
                <Link to={{ view: 'card', id, query: '', category: 'all' }} key={id}
                  className={'proof' + (lit ? ' signal' : '') + (wall.dragging === i ? ' moving' : '')}
                  data-slot={i} data-photo={photo?.id} style={style} data-preview="" aria-haspopup="dialog"
                  onClick={e => {
                    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                    e.preventDefault();
                    inspect(id, null);
                  }}
                  onPointerEnter={e => { if (e.pointerType === 'mouse') setHovered(id); }}
                  onPointerLeave={() => setHovered(null)}
                  onFocus={() => setHovered(id)} onBlur={() => setHovered(null)}>
                  <span className="print">
                    <span className="exposure">
                      {id === 'the-mcculloch-pitts-neuron' ? <Neuron /> :
                        photo && <img {...photoAttrs(photo, '(max-width: 760px) 38vw, 18vw')} draggable={false} fetchPriority={i < 2 ? 'high' : 'auto'} alt={photo.subject} />}
                    </span>
                    <span className="caption">
                      <span className="stamp">{chapter.year === chapter.end ? whenOf(event, { year: false }) : event.year}{i === 1 && <PencilRing />}</span>
                      <span className="caption-title">{label}</span>
                    </span>
                  </span>
                  {p.tape && <i className="tape" aria-hidden="true" />}
                  <i className="pin" aria-hidden="true" />
                </Link>
              );
            })}
            <Threads chapter={chapter} graph={graph} offsets={wall.offsets} highlight={hovered} hover={setHovered} open={connect} />
          </div>
        </div>
        <div className="wall-actions">
          <button className="wall-help" aria-label="How to explore" onClick={() => setHelp(true)}>
            <CircleHelp size={18} /><span>How to explore</span>
          </button>
          {raised && wall.dragging === null && !detail &&
            <div className="connection-tip">{nameOf(graph, raised.from)} <span>→</span> {nameOf(graph, raised.to)}</div>}
          <div className="zoom-tools">
            <button onClick={() => wall.magnify(-15)} aria-label="Zoom out" disabled={wall.zoom <= .7}><Minus size={17} /></button>
            <button onClick={wall.reset} className="zoom-label" aria-label={Math.round(wall.zoom * 100) + '% · Reset zoom and layout'}>{Math.round(wall.zoom * 100)}%</button>
            <button onClick={() => wall.magnify(15)} aria-label="Zoom in" disabled={wall.zoom >= 2.2}><Plus size={17} /></button>
            <button onClick={wall.reset} aria-label="Reset board" title="Reset board" disabled={!wall.changed}>
              {wall.changed ? <RotateCcw size={17} /> : <Expand size={18} />}
            </button>
          </div>
        </div>
      </div>
      <EraRail active={chapter} />
      {help && <Help close={() => setHelp(false)} />}
      {detail && <Drawer title={clue ? 'Connection' : 'Event file'} close={clear} page={detail.id} kind="drawer-evidence">
        <Suspense fallback={<div className="drawer-content" role="status">Opening file…</div>}>
          <Evidence graph={graph} card={selected} edge={clue || null} inspect={inspect} />
        </Suspense>
      </Drawer>}
    </section>
  );
}
