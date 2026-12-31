import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, ArrowUpRight, ChevronDown, Rss } from 'lucide-react';
import { AS_OF, HORIZONS, dayText } from '../lib/data';
import { dateOf, lately, watchList } from '../lib/latest';
import { NewsDesk } from './NewsDesk';
import { changes } from '../lib/changes';
import { BASE } from '../lib/url';
import { absolute } from '../lib/dom';
import { EventList } from './EventList';
import { CopyText, Link } from './kit';
import type { Graph, Watch } from '../lib/types';
import '../styles/reading.css';

const sections = [
  ['news', 'News desk'], ['record', 'Events'], ['watch', 'Watch list'], ['next', 'Scenarios'],
  ['changes', 'Change log'], ['follow', 'Follow updates']
];

function WatchRow({ item, graph, past = false }: { item: Watch; graph: Graph; past?: boolean }) {
  const card = graph.index[item.event];
  if (!card) return null;
  return (
    <li className="watch-row">
      <div className="watch-date">{item.date ? dateOf(item) : 'Open question'}
        {past && <small>Update pending</small>}
      </div>
      <div>
        <h3>{item.what}</h3>
        <blockquote>{item.evidence}</blockquote>
        <Link to={{ view: 'card', id: card.id }}>{card.title} <ArrowUpRight size={14} /></Link>
      </div>
    </li>
  );
}

function ChangeList({ list }: { list: ReturnType<typeof changes> }) {
  return (
    <ol className="change-log">
      {list.map(c => (
        <li key={c.kind + c.id}>
          <Link to={c.to}>
            <span>{dayText(c.changed)}</span>
            <div>{c.title}{c.subject && <small>{c.subject}</small>}</div>
            <span>{c.isNew ? 'Added' : 'Revised'}</span>
          </Link>
        </li>
      ))}
    </ol>
  );
}

export interface LatestViewProps { graph: Graph }
function LatestView({ graph }: LatestViewProps) {
  const stretches = useMemo(() => lately(graph), [graph]);
  const changed = useMemo(() => changes(graph), [graph]);
  const near = HORIZONS[0];
  const next = graph.all.filter(e => e.future && e.year >= near.from && e.year <= near.to);
  // The server cannot know the day a page is read, so the reader's own sorts
  // the watch list once it is live. A clock behind the record is not believed.
  const [today, setToday] = useState(AS_OF);
  useEffect(() => {
    const day = new Date().toISOString().slice(0, 10);
    if (day > AS_OF) setToday(day);
  }, []);
  const watch = useMemo(() => watchList(today), [today]);
  const feed = BASE + 'feed.xml';

  return (
    <div className="reading-page latest">
      <div className="section-lead">
        <h1>Latest events</h1>
        <span className="overline">Record reviewed {dayText(AS_OF)}</span>
      </div>
      <nav className="latest-sections" aria-label="Latest sections">
        {sections.map(([key, title]) => <Link key={key} to={{ hash: key }}>{title}</Link>)}
      </nav>
      <NewsDesk />
      <section id="record">
        {stretches.map((s, i) => {
          const label = <><span>{s.label}</span><small>{s.items.length} {s.items.length === 1 ? 'event' : 'events'}</small></>;
          return i === 0
            ? <React.Fragment key={s.key}>
              <h2 className="month-label">{label}</h2>
              <EventList items={s.items} />
            </React.Fragment>
            : <details key={s.key} className="older-month">
              <summary className="month-label">{label}<ChevronDown size={20} /></summary>
              <EventList items={s.items} />
            </details>;
        })}
        <Link className="ctl more-link" to={{ view: 'archive', newest: true }}>Full timeline <ArrowRight size={16} /></Link>
      </section>

      <section id="watch" className="latest-section">
        <h2>Watch list</h2>
        <ol>{[...watch.ahead, ...watch.open].map(item => <WatchRow key={item.id} item={item} graph={graph} />)}</ol>
        {watch.passed.length > 0 && <>
          <h3 className="watch-passed">Dates that have passed</h3>
          <p className="section-note">The board has not yet recorded what happened.</p>
          <ol>{watch.passed.map(item => <WatchRow key={item.id} item={item} graph={graph} past />)}</ol>
        </>}
      </section>

      <section id="next" className="latest-section">
        <h2>Future scenarios</h2>
        <p className="section-note">Possible developments for {near.from}–{near.to}. The dates are illustrative.</p>
        <EventList items={next} layout="mosaic" />
        <Link className="ctl more-link" to={{ view: 'horizon' }}>All scenarios <ArrowRight size={16} /></Link>
      </section>

      <section id="changes" className="latest-section">
        <h2>Change log</h2>
        {changed.length ? <ChangeList list={changed.slice(0, 8)} /> : <p>Changes will appear when the full commit history is available.</p>}
        {changed.length > 8 && <details className="older-month">
          <summary className="month-label">Earlier changes <ChevronDown size={20} /></summary>
          <ChangeList list={changed.slice(8)} />
        </details>}
      </section>

      <section id="follow" className="latest-section">
        <h2>Follow updates</h2>
        <p className="section-note">Add the Atom feed to your reader to follow additions and corrections.</p>
        <div className="crosslinks">
          <a href={feed} className="ctl"><Rss size={17} />Open feed</a>
          <CopyText label="Copy feed link" size="md" text={() => absolute(feed)} />
        </div>
      </section>
    </div>
  );
}

export default React.memo(LatestView);
