import React from 'react';
import { ArrowRight, ArrowUpRight, ChevronDown } from 'lucide-react';
import { HORIZONS, NOW, catLabel, horizonLedger } from '../lib/data';
import { paperOf, usePapers } from '../lib/papers';
import { noteOf } from '../lib/bodies/links';
import { Empty, Link } from './kit';
import type { Event, Graph, Route, Strand } from '../lib/types';
import type { Navigate } from '../lib/url';
import '../styles/reading.css';
import '../styles/outlook.css';

interface HorizonViewProps {
  items: Event[];
  graph: Graph;
  route: Route;
  navigate: Navigate;
}

/** Keep the reasoning and the real links in the static page. Native disclosures
 * work before hydration and never hide the confidence label or the summary. */
function Scenario({ event, strand }: { event: Event; strand: Strand }) {
  const why = paperOf(event, 'why');
  return (
    <article data-year={event.year} className="outlook-row scenario">
      <div className="scenario-date">
        <time>{event.year}</time>
        <span>{event.confidence}</span>
      </div>
      <div className="entry-copy">
        <span className="entry-kind">{catLabel(event.category)}</span>
        <h3 className="entry-title">
          <Link to={{ view: 'card', id: event.id }}>{event.title} <ArrowUpRight size={17} /></Link>
        </h3>
        <p className="entry-summary">{event.summary}</p>
        <details>
          <summary>Evidence and assumptions <ChevronDown size={16} /></summary>
          {why && <p className="entry-summary">{why}</p>}
          <ul className="outlook-connections">
            {strand.parents.map(({ event: parent, claim }) => (
              <li key={parent.id}>
                <span className="entry-kind">{parent.future ? 'Earlier scenario' : 'Event'} · {parent.year}</span>
                <Link to={{ view: 'card', id: parent.id }}>{parent.title} <ArrowUpRight size={15} /></Link>
                <p>{noteOf(parent.id, event.id) || claim}</p>
              </li>
            ))}
          </ul>
        </details>
      </div>
      <Link className="ctl" to={{ view: 'board', id: event.id, category: 'all', query: '' }}
        aria-label={'View on board: ' + event.title}>View on board <ArrowRight size={15} /></Link>
    </article>
  );
}

function HorizonView({ items, graph, route, navigate }: HorizonViewProps) {
  usePapers();
  const visible = new Set(items.filter(e => e.future).map(e => e.id));
  const horizons = HORIZONS.map(h => ({
    ...h, strands: horizonLedger(graph, h).strands.filter(s => visible.has(s.event.id))
      .sort((a, b) => a.event.year - b.event.year)
  })).filter(h => h.strands.length);

  return (
    <div data-year={NOW + 1} className="reading-page outlook">
      <div className="section-lead">
        <div>
          <div className="overline">{visible.size} future {visible.size === 1 ? 'scenario' : 'scenarios'}</div>
          <h1>The horizon</h1>
          <p>Each year is an estimate. Confidence labels reflect editorial judgement.</p>
        </div>
        <Link className="ctl" to={{ view: 'case' }}>Explore the evidence <ArrowRight size={16} /></Link>
      </div>
      {horizons.length ? (
        <nav className="latest-sections" aria-label="Time horizons">
          {horizons.map(h => <Link key={h.id} to={{ hash: h.id }}>{h.from}–{h.to}</Link>)}
          <Link to={{ hash: 'said-in-advance' }}>Past predictions</Link>
        </nav>
      ) : <Empty noun="scenario" route={route} navigate={navigate} />}

      {horizons.map(h => (
        <section key={h.id} id={h.id} data-year={h.from}>
          <div className="period-head"><h2>{h.label} horizon</h2><span>{h.from}–{h.to}</span></div>
          {h.strands.map(s => <Scenario key={s.event.id} {...s} />)}
        </section>
      ))}

      <section id="said-in-advance" className="outlook-footer">
        <div>
          <h2>Past predictions</h2>
          <p>Compare what people predicted about AI with what actually happened.</p>
        </div>
        <Link className="ctl" to={{ view: 'predictions' }}>Said in advance <ArrowRight size={16} /></Link>
        <Link className="ctl" to={{ view: 'line' }}>Read the history <ArrowRight size={16} /></Link>
      </section>
    </div>
  );
}

export default React.memo(HorizonView);
