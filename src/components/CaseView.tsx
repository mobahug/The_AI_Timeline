import React from 'react';
import { ArrowRight, ArrowUpRight, ChevronDown } from 'lucide-react';
import { NOW, standingNow, roadsTo, otherOrigins, threadLedger, loadBearing, whenOf } from '../lib/data';
import { CASE_LEDE } from '../lib/views';
import { photoAttrs, photoOf } from '../lib/wiki';
import { Link } from './kit';
import type { Event, Graph, Standing } from '../lib/types';
import '../styles/reading.css';
import '../styles/outlook.css';

function CardLink({ event }: { event: Event }) {
  return (
    <Link to={{ view: 'card', id: event.id }}>
      <time>{event.year}</time> {event.title}
    </Link>
  );
}

function Evidence({ event, into }: Standing) {
  const photo = photoOf(event.id);
  return (
    <article data-year={event.year} className="outlook-row evidence">
      <Link to={{ view: 'card', id: event.id }} className="evidence-file">
        <span className="entry-pic" aria-hidden="true">
          {photo ? <img loading="lazy" decoding="async" {...photoAttrs(photo)} alt="" /> : <span>{event.year}</span>}
        </span>
        <div className="entry-copy">
          <span className="entry-kind">{whenOf(event)}{event.source && ' · ' + event.source}</span>
          <h3 className="entry-title">{event.title} <ArrowUpRight size={17} /></h3>
          <p className="entry-summary">{event.summary}</p>
        </div>
      </Link>
      <ul className="outlook-connections">
        {into.map(({ event: scenario }) => (
          <li key={scenario.id}>
            <span className="entry-kind">Scenario · {scenario.year} · {scenario.confidence}</span>
            <Link to={{ view: 'card', id: scenario.id }}>{scenario.title} <ArrowUpRight size={15} /></Link>
            <Link className="follow-claim" aria-label={'Why they’re linked — ' + event.title + ' and ' + scenario.title} to={{
              view: 'board', clue: { from: event.id, to: scenario.id }, category: 'all', query: ''
            }}>Why they’re linked <ArrowRight size={14} /></Link>
          </li>
        ))}
      </ul>
    </article>
  );
}

function CaseView({ graph }: { graph: Graph }) {
  const standing = standingNow(graph);
  const threads = threadLedger(graph).filter(t => t.scenarios.length);
  const bearing = loadBearing(graph, 6);
  // A sample of longer chains. The search caps both length and path count,
  // so avoid presenting any of these as the single definitive path.
  const paths = standing.map(({ event }) => ({ event, ...roadsTo(graph, event.id) }))
    .filter(r => r.roads.length).sort((a, b) => b.longest - a.longest).slice(0, 3);

  return (
    <div data-year={NOW} className="reading-page outlook">
      <div className="section-lead">
        <div>
          <div className="overline">Evidence behind the scenarios</div>
          <h1>The case as it stands</h1>
          <p>{CASE_LEDE}</p>
        </div>
        <Link className="ctl" to={{ view: 'horizon' }}>Future scenarios <ArrowRight size={16} /></Link>
      </div>
      <nav className="latest-sections" aria-label="Evidence sections">
        <Link to={{ hash: 'events' }}>Events</Link>
        <Link to={{ hash: 'paths' }}>Earlier connections</Link>
        <Link to={{ hash: 'topics' }}>Scenarios by topic</Link>
      </nav>

      <section id="events">
        <div className="period-head"><h2>Events</h2><span>{standing.length}</span></div>
        {standing.map(s => <Evidence key={s.event.id} {...s} />)}
      </section>

      <section id="paths">
        <h2>Earlier connections</h2>
        <p>Follow a chain back through the archive. Each link gives the editor’s interpretation of the connection.</p>
        {paths.map(({ event, roads }) => {
          const road = roads[0];
          const origins = otherOrigins(roads);
          return (
            <details key={event.id} className="outlook-group">
              <summary>{event.title} <ChevronDown size={18} /></summary>
              <ol className="outlook-connections">
                <li><CardLink event={road[0].from} /></li>
                {road.map(hop => (
                  <li key={hop.to.id}>
                    <Link className="follow-claim" to={{ view: 'board', clue: { from: hop.from.id, to: hop.to.id }, category: 'all', query: '' }}>
                      {hop.claim} <ArrowRight size={14} />
                    </Link>
                    <CardLink event={hop.to} />
                  </li>
                ))}
              </ol>
              {origins.length > 0 && <div className="outlook-list">Other starting points
                {origins.map(origin => <CardLink key={origin.id} event={origin} />)}
              </div>}
            </details>
          );
        })}
        <details className="outlook-group">
          <summary>Events that lead to the most scenarios <ChevronDown size={18} /></summary>
          <div className="outlook-list">
            {bearing.map(r => <div key={r.event.id}><CardLink event={r.event} /> · {r.futures} scenarios</div>)}
          </div>
        </details>
      </section>

      <section id="topics">
        <h2>Scenarios by topic</h2>
        {threads.map(({ thread, scenarios }) => (
          <details key={thread.id} className="outlook-group">
            <summary>{thread.label} <span>{scenarios.length}</span><ChevronDown size={18} /></summary>
            <div className="outlook-list">{scenarios.map(s => <CardLink key={s.id} event={s} />)}</div>
          </details>
        ))}
      </section>

      <section className="outlook-footer">
        <div>
          <h2>How to read the dates</h2>
          <p>Scenario years are estimates. Some scenarios depend on other assumptions.
            The number of connections says nothing about the odds.</p>
        </div>
        <Link className="ctl" to={{ view: 'predictions' }}>Past predictions <ArrowRight size={16} /></Link>
        <Link className="ctl" to={{ view: 'line' }}>Read the history <ArrowRight size={16} /></Link>
      </section>
    </div>
  );
}

export default React.memo(CaseView);
