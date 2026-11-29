import React from 'react';
import { AS_OF, FIRST, NOW, accent, buildGraph, catLabel, forwardLedger, whenOf } from '../lib/data';
import { buildLine } from '../lib/spine';
import { BASE } from '../lib/url';
import { LEADS } from '../lib/leads';
import { QUESTIONS } from '../lib/questions';
import { CHECKS } from '../lib/checks';
import { PREDICTIONS } from '../lib/predictions';
import { MACHINES } from '../lib/machines';
import { PEOPLE, ORGS, TERMS } from '../lib/files';
import { dateOf, lately, watchList } from '../lib/latest';
import { pace } from '../lib/stats';
import { CARD_PHOTO_FILTER, GOLD, INK, MONO, ROW_RULE, RULE, SANS, SERIF, frame, ink, shell, tag } from '../lib/styles';
import { Btn, Door, Doors, Eyebrow, Link } from './kit';
import { PaceSpark } from './SharedCharts';
import { ForetoldMark } from './PredictionKit';
import type { Media, RoutePatch } from '../lib/types';

/* The front page. Every figure on it is derived from the data; the graph is
   read once, at module load, because nothing on this page changes it. */
const graph = buildGraph();
const line = buildLine(graph);
const fwd = forwardLedger(graph);
const notes = graph.edges.filter((l) => l.noted).length;
const asOf = whenOf({ year: Number(AS_OF.slice(0, 4)), date: AS_OF });

/* What happened lately: the newest cards on the record, and the next date the
   record knows is coming. The pace: the record counted, drawn small. */
const newest = lately(graph).flatMap((s) => s.items).slice(0, 7);
const top = newest[0] || null;
const rest = newest.slice(1);
const coming = watchList().ahead.slice(0, 3);
const pulse = pace(graph);
const peakYears = pulse.rows.filter((r) => r.total === pulse.peak.total).map((r) => r.year);

/* The doors: the readings of the same strings, the record counted, everything
   dated, every name, and the wall itself. Each title is the page it opens; the
   body carries the page's own figure. */
const rungs = LEADS.reduce((n, l) => n + l.rungs.length, 0);
/* Four predictions that went four ways — late, overdue, disputed, not yet
   due — the oldest of each, so the front page shows the range, not a pick. */
const foretold = (['late', 'overdue', 'disputed', 'open'] as const).map((v) => PREDICTIONS.find((p) => p.verdict === v)).filter((p) => !!p);
const machines = MACHINES.filter((m) => graph.index[m.event]).sort((a, b) => graph.index[a.event].year - graph.index[b.event].year);
const doors: { eyebrow: string; title: string; body: string; to: RoutePatch }[] = [
  { eyebrow: 'How it got here', title: 'The line', body: line.rows.length + ' findings, oldest first: the story in order.', to: { view: 'line' } },
  { eyebrow: 'Follow a question', title: 'The leads', body: LEADS.length + ' lines of inquiry, ' + rungs + ' rungs — maths, games, gaming the test, the price of an answer, the confidant, finding the hole.', to: { view: 'leads' } },
  { eyebrow: 'Where it stands, and why', title: 'The case as it stands', body: fwd.crossing + ' of ' + graph.edges.length + ' strings cross ' + NOW + '.', to: { view: 'case' } },
  { eyebrow: 'What comes next', title: 'The horizon', body: fwd.argued + ' of ' + fwd.total + ' scenarios carry a string.', to: { view: 'horizon' } },
  { eyebrow: 'The record, counted', title: 'The charts', body: 'How fast it moved, what each era was about, harm and the response, how long a cause takes, and whose names recur.', to: { view: 'charts' } },
  { eyebrow: 'Everything, dated', title: 'The archive', body: graph.all.length + ' entries in date order, as a list, as photographs, or as a mosaic.', to: { view: 'archive' } },
  { eyebrow: 'Every name', title: 'The files', body: PEOPLE.length + ' people, ' + ORGS.length + ' organisations, ' + TERMS.length + ' terms — each with every card it appears on.', to: { view: 'files' } },
  { eyebrow: 'The wall itself', title: 'The board', body: graph.landmarks + ' landmark cards in brief, all ' + graph.all.length + ' in full — photo cards, red string, and a walkthrough of every chain.', to: { view: 'board' } }
];

/** A section of the front page: a ruled head with an eyebrow, a title and,
 *  on the right, the way on. */
function Part({ id, eyebrow, title, more, children }: { id: string; eyebrow: string; title: string; more?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <section aria-labelledby={id} style={{ borderTop: RULE, padding: '30px 0 48px' }}>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: '10px 20px', flexWrap: 'wrap', marginBottom: 22 }}>
        <div style={{ marginRight: 'auto' }}>
          <Eyebrow tier="section" dim style={{ marginBottom: 10 }}>{eyebrow}</Eyebrow>
          <h2 id={id} style={{ margin: 0, font: '400 clamp(26px,3.4vw,40px)/1.04 ' + SERIF, letterSpacing: '-0.025em', color: INK }}>{title}</h2>
        </div>
        {more}
      </div>
      {children}
    </section>
  );
}

export interface LandingProps { media: Media }

function Landing({ media }: LandingProps) {
  // No footer follows the landing, so it keeps its own, shorter bottom. The
  // page opens with a short statement of what the site is and goes straight
  // to the news: a returning reader sees what changed without scrolling past
  // a poster, and a new one has Start here as the loud button.
  const lead = top ? media(top) : null;
  return (
    <div style={{ ...shell('wide'), paddingBottom: 90 }}>
      <header style={{ padding: 'clamp(36px,6vw,72px) 0 clamp(32px,4vw,52px)' }}>
        <Eyebrow tier="page" dim style={{ marginBottom: 18 }}>
          An investigation board · {FIRST} to today · current to {asOf}
        </Eyebrow>
        <h1 tabIndex={-1} style={{ margin: '0 0 20px', outline: 'none', font: '400 clamp(36px,5.4vw,72px)/1 ' + SERIF, letterSpacing: '-0.03em', maxWidth: '20ch', textWrap: 'balance' }}>
          Everything that led here, <em style={{ color: GOLD }}>where it stands, and what comes next.</em>
        </h1>
        <p style={{ margin: 0, font: '400 clamp(17px,1.5vw,19px)/1.6 ' + SANS, color: ink(2), maxWidth: '62ch', textWrap: 'pretty' }}>
          A history of artificial intelligence, kept current: {graph.all.length} events, each one
          sourced and quoted, with a string from every event to the ones it made possible.
          No technical background is needed.
        </p>
        <div style={{ display: 'flex', gap: 12, marginTop: 28, flexWrap: 'wrap' }}>
          <Btn tone="loud" size="hero" to={{ view: 'start' }}>New here? Start here →</Btn>
          <Btn size="hero" to={{ view: 'line' }}>Read the story in order</Btn>
          <Btn size="hero" to={{ view: 'board' }}>Open the board</Btn>
        </div>
      </header>

      {/* The news first: the newest card large, the next six as a list beside
          it, and the dates the record knows are coming. */}
      <Part id="lately-head" eyebrow={'The latest · on the record to ' + asOf} title="What happened lately."
        more={<Btn to={{ view: 'latest' }}>All the latest →</Btn>}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,420px),1fr))', gap: 'clamp(24px,4vw,56px)', alignItems: 'start' }}>
          {top && lead && (
            <Link to={{ view: 'card', id: top.id }} className="ix-door" style={{
              display: 'flex', flexDirection: 'column', textDecoration: 'none',
              background: 'rgba(243,240,234,0.035)', border: '1px solid rgba(243,240,234,0.12)', borderRadius: 6, overflow: 'hidden'
            }}>
              {/* A card with no photograph opens on its words: a hatched
                  placeholder this size would be the largest thing on the page. */}
              {lead.img && (
                <span style={{ ...frame(false), border: 'none', borderRadius: 0, display: 'block', aspectRatio: '16 / 9', overflow: 'hidden' }}>
                  <img src={lead.img} alt="" crossOrigin="anonymous" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', filter: CARD_PHOTO_FILTER }} />
                </span>
              )}
              <span style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: 'clamp(16px,2.2vw,26px)' }}>
                <span style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                  <span style={{ font: '400 14px/1 ' + MONO, color: ink(3), fontVariantNumeric: 'tabular-nums' }}>{whenOf(top)}</span>
                  <span style={tag(top.category, accent)}>{catLabel(top.category)}</span>
                </span>
                <span style={{ font: '400 clamp(26px,3vw,38px)/1.08 ' + SERIF, color: INK, letterSpacing: '-0.02em', textWrap: 'balance' }}>{top.title}</span>
                <span style={{ font: '400 clamp(16px,1.3vw,17.5px)/1.6 ' + SANS, color: ink(3), textWrap: 'pretty' }}>{top.summary}</span>
              </span>
            </Link>
          )}
          <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {rest.map((e, i) => (
              <li key={e.id} style={{ borderTop: i ? ROW_RULE : 'none' }}>
                <Link to={{ view: 'card', id: e.id }} className="ix-row" style={{ display: 'block', padding: i ? '16px 8px' : '0 8px 16px', margin: '0 -8px', borderRadius: 4, textDecoration: 'none' }}>
                  <span style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 7 }}>
                    <span style={{ font: '400 13.5px/1 ' + MONO, color: ink(4), fontVariantNumeric: 'tabular-nums' }}>{whenOf(e)}</span>
                    <span style={tag(e.category, accent)}>{catLabel(e.category)}</span>
                  </span>
                  <span style={{ display: 'block', font: '400 clamp(19px,1.9vw,23px)/1.2 ' + SERIF, color: INK, letterSpacing: '-0.015em', textWrap: 'balance' }}>{e.title}</span>
                </Link>
              </li>
            ))}
          </ol>
        </div>
        {coming.length > 0 && (
          <div style={{ marginTop: 'clamp(28px,4vw,44px)', padding: 'clamp(16px,2.2vw,24px)', border: '1px solid rgba(243,240,234,0.12)', borderRadius: 6 }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
              <h3 style={{ margin: 0, marginRight: 'auto', font: '400 clamp(20px,2vw,24px)/1.1 ' + SERIF, color: INK }}>Dates to watch</h3>
              <Link to={{ view: 'latest', hash: 'watch' }} className="ix-ref" style={{ font: '400 15px/1.4 ' + SANS, color: ink(2) }}>Every date →</Link>
            </div>
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,260px),1fr))', gap: 'clamp(14px,2.4vw,32px)' }}>
              {coming.map((w) => (
                <li key={w.id}>
                  <div style={{ font: '500 14px/1.3 ' + MONO, color: GOLD, fontVariantNumeric: 'tabular-nums', marginBottom: 6 }}>{dateOf(w)}</div>
                  <div style={{ font: '400 16px/1.55 ' + SANS, color: ink(3), textWrap: 'pretty' }}>{w.what}</div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Part>

      {/* The way in for a reader who came with a worry, not a curiosity: the
          questions people ask, each answered from the cards. */}
      <section aria-labelledby="questions-head" style={{ borderTop: RULE, padding: '30px 0 48px' }}>
        <Eyebrow tier="section" dim style={{ marginBottom: 10 }}>Plain questions · answered from the record</Eyebrow>
        <h2 id="questions-head" style={{ margin: '0 0 22px', font: '400 clamp(26px,3.4vw,40px)/1.04 ' + SERIF, letterSpacing: '-0.025em', color: INK }}>Start with a question.</h2>
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,300px),1fr))', gap: '0 clamp(16px,3vw,32px)' }}>
          {QUESTIONS.map((q) => (
            <li key={q.id} style={{ borderTop: '1px solid rgba(243,240,234,0.08)' }}>
              <Link to={{ view: 'question', id: q.id }} className="ix-ref" style={{ display: 'block', padding: '13px 0', font: '400 clamp(19.5px,1.8vw,22px)/1.3 ' + SERIF, color: INK, textWrap: 'balance' }}>
                {q.question} <span aria-hidden="true" style={{ color: GOLD }}>→</span>
              </Link>
            </li>
          ))}
        </ul>
        <div style={{ marginTop: 18, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Btn to={{ view: 'questions' }}>All {QUESTIONS.length} plain questions</Btn>
          <Btn to={{ view: 'checks' }}>{CHECKS.length === 1 ? 'A headline' : CHECKS.length + ' headlines'} checked against the source</Btn>
        </div>
      </section>

      {/* What was said in advance, and how it went: four predictions, each with
          its verdict, and the way to all of them. */}
      {foretold.length > 0 && (
        <Part id="said-head" eyebrow={'Said in advance · ' + PREDICTIONS.length + ' predictions, quoted where they were made'} title="Said in advance."
          more={<Btn to={{ view: 'predictions' }}>Every prediction, and how it went →</Btn>}>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,240px),1fr))', gap: 'clamp(12px,2vw,20px)' }}>
            {foretold.map((p) => (
              <li key={p.id}>
                <Link to={{ view: 'prediction', id: p.id }} className="ix-door" style={{ display: 'flex', flexDirection: 'column', gap: 10, height: '100%', padding: 'clamp(12px,1.6vw,16px)', background: 'rgba(243,240,234,0.035)', border: '1px solid rgba(243,240,234,0.1)', borderRadius: 3 }}>
                  <span style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <ForetoldMark verdict={p.verdict} />
                    <span style={{ font: '400 13.5px/1 ' + MONO, color: ink(3), fontVariantNumeric: 'tabular-nums' }}>{p.said.slice(0, 4)} · named {p.by}</span>
                  </span>
                  <span style={{ font: '400 clamp(18.5px,1.7vw,22px)/1.2 ' + SERIF, color: INK, letterSpacing: '-0.015em', textWrap: 'balance' }}>{p.title}</span>
                  <span style={{ font: '400 13.5px/1.5 ' + MONO, color: ink(4) }}>{p.who}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Part>
      )}

      {/* The programs that can be run again, each on its own card. */}
      {machines.length > 0 && (
        <Part id="machines-head" eyebrow={'Run the original · ' + machines.length + ' machines, rebuilt from their papers'} title="Run the original."
          more={<Btn to={{ view: 'machines' }}>All the machines →</Btn>}>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,240px),1fr))', gap: 'clamp(12px,2vw,20px)' }}>
            {machines.map((m) => (
              <li key={m.id}>
                <Link to={{ view: 'card', id: m.event, hash: 'machine' }} className="ix-door" style={{ display: 'flex', flexDirection: 'column', gap: 8, height: '100%', padding: 'clamp(12px,1.6vw,16px)', background: 'rgba(243,240,234,0.035)', border: '1px solid rgba(243,240,234,0.1)', borderRadius: 3 }}>
                  <span style={{ font: '400 13.5px/1 ' + MONO, color: ink(3), fontVariantNumeric: 'tabular-nums' }}>{graph.index[m.event].year}</span>
                  <span style={{ font: '400 clamp(18.5px,1.7vw,22px)/1.2 ' + SERIF, color: INK, letterSpacing: '-0.015em', textWrap: 'balance' }}>{m.title}</span>
                  <span style={{ font: '400 15.5px/1.5 ' + SANS, color: ink(3), textWrap: 'pretty' }}>{m.short}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Part>
      )}

      {/* The record counted, drawn small: one sentence and its picture, and
          the way to the six charts behind it. */}
      <Part id="counted-head" eyebrow={'The charts · cards per year, ' + FIRST + '–' + NOW} title="The record, counted."
        more={<Btn to={{ view: 'charts' }}>All the charts →</Btn>}>
        <Link to={{ view: 'charts', hash: 'pace' }} className="ix-door" style={{ display: 'flex', gap: '18px clamp(20px,4vw,48px)', flexWrap: 'wrap', alignItems: 'flex-end', padding: 'clamp(14px,2vw,20px)', background: 'rgba(243,240,234,0.035)', border: '1px solid rgba(243,240,234,0.1)', borderRadius: 3 }}>
          <span style={{ flex: '1 1 260px', minWidth: 0, font: '400 clamp(19.5px,1.8vw,23px)/1.42 ' + SERIF, color: ink(2), textWrap: 'pretty' }}>
            {peakYears.length === 1 ? pulse.peak.year + ' alone has' : peakYears.join(' and ') + ' each have'} {pulse.peak.total} cards, {pulse.before.cards === pulse.peak.total ? 'as many as' : 'more than'} the board holds for every year from {FIRST} to {pulse.before.to} together.
            <span style={{ display: 'block', marginTop: 10, font: '400 13px/1.6 ' + MONO, color: ink(4) }}>Gold: the busiest {peakYears.length === 1 ? 'year' : 'years'}, and the present. How fast it moved →</span>
          </span>
          <span style={{ flex: '2 1 360px', minWidth: 0 }}><PaceSpark p={pulse} /></span>
        </Link>
      </Part>

      <div style={{ borderTop: RULE, paddingTop: 30 }}>
        <Doors>
          {doors.map((d) => <Door key={d.title} eyebrow={d.eyebrow} title={d.title} body={d.body} to={d.to} />)}
        </Doors>
      </div>

      {/* For a reader who wants to know when the board moves without coming
          back to look: the latest page, and the feed, written at build time
          (scripts/feed.ts). */}
      <p style={{ margin: '36px 0 0', font: '400 13.5px/1.65 ' + MONO, color: ink(5), maxWidth: '64ch', textWrap: 'pretty' }}>
        To follow the board: <Link to={{ view: 'latest', hash: 'follow' }} style={{ color: GOLD, textDecoration: 'underline', textDecorationThickness: 1, textUnderlineOffset: '0.16em' }}>what changed lately, and how to follow along</Link>,
        or <a href={BASE + 'feed.xml'} type="application/atom+xml">the feed</a> — paste its address into any feed reader.
      </p>
    </div>
  );
}

// A page re-renders on its own route, not on the header's year ticking over.
export default React.memo(Landing);
