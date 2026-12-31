import React from 'react';
import { ArrowDown, ArrowUpRight, Network } from 'lucide-react';
import { SaveButton } from './Drawer';
import { useMode } from '../lib/mode';
import { NewsNaming } from './NewsDesk';
import { speaks } from '../lib/names';
import { chapterFor } from '../lib/chapters';
import '../styles/dossier.css';
import { NOW, accent, catLabel, dayText, kindLabel, otherOrigins, roadsTo, sourcesOf, sourceStrength, stringsOf, whenOf } from '../lib/data';

/* A citation's own date, written the way the board writes a card's — otherwise
   `2024-12-18` and `Dec 2024` sit a few lines apart on one page. */
import { bearingOn, photoOf, photoAttrs, splitSentences } from '../lib/wiki';
import { findingOf } from '../lib/spine';
import { leadsOf } from '../lib/leads';
import { leadInFull } from '../lib/bodies/leads';
import { noteOf } from '../lib/bodies/links';
import { checksOf, pledgesOf, predictionsOf, questionsOf } from '../lib/notes';
import { machineOf } from '../lib/machines';
import { FORETOLD } from '../lib/predictions';
import { PLEDGED } from '../lib/pledges';
import { atRegister, correctedOf } from '../lib/corrected';
import { dayOf } from '../lib/latest';
import { keptOf } from '../lib/dated';
import { bibtex, citation } from '../lib/cite';
import { entitiesOf } from '../lib/files';
import { paperOf, usePapers } from '../lib/papers';
import { INK, MONO, SANS, SERIF, STRING_INK, RULE, ROW_RULE, ink, micro, shell } from '../lib/styles';
import { Brief, Btn, Chips, Claim, CopyLink, CopyText, Credit, Disclosure, Eyebrow, Figures, First, Full, FullOnly, Gap, Link, NavRow, Quote, Reading, Ref, Section } from './kit';
import type { NavItem } from './kit';
import { MachineSection } from './MachineSection';
import type { Adjacent, Event, Graph, Media, Route, Shot, Source } from '../lib/types';

/*
   The dossier. One card, in full: what happened, the author's reading, the file
   — the paragraphs behind the summary — the figures, the names on it, the leads
   it is a rung of, every source with what it actually says, the road that led
   here in the author's own claim verbs, what it led to, and where it sits on
   the line. The page a reader opens to connect the dots without leaving.

   In brief the page is the summary, the reading, the first paragraph of the
   file, the strings and the primary source; every other section collapses to
   one line that says what is there and offers the switch.
*/


/** The article lead with the sentence that bears on this entry highlighted. */
const Lead = ({ event, extract }: { event: Event; extract: string }) => {
  const { hits } = bearingOn(event, extract);
  const set = new Set(hits);
  const parts = splitSentences(extract);
  return (
    <p style={{ margin: '10px 0 0', font: '400 16px/1.65 ' + SERIF, color: ink(3), textWrap: 'pretty' }}>
      {parts.map((s, i) => (
        <span key={i} style={set.has(s) ? { background: 'rgba(243,240,234,0.1)', color: INK, padding: '1px 3px', borderRadius: 2 } : undefined}>{s}{' '}</span>
      ))}
    </p>
  );
};

const SourceBlock = ({ src, event, page }: { src: Source; event: Event; page: Shot }) => {
  const wiki = /wikipedia\.org/.test(src.url);
  const extract = wiki && page && page.cited && page.cited.url === src.url ? page.cited.extract : (wiki && page && page.extract && page.cited && page.cited.title === src.title ? page.extract : '');
  const supports = src.supports === 'claim';
  const auto = !src.quote && extract ? (bearingOn(event, extract).hits[0] || '') : '';
  return (
    <div style={{ padding: '16px 0', borderBottom: ROW_RULE }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 9, flexWrap: 'wrap' }}>
        <span style={{ ...micro(3), border: '1px solid rgba(243,240,234,0.22)', borderRadius: 2, padding: '3px 7px' }}>{kindLabel(src.kind)}</span>
        <span style={{ ...micro(5), letterSpacing: '0.12em' }}>{src.publisher}{src.date ? ' · ' + dayText(src.date) : ''}{src.at ? ' · at ' + src.at : ''}</span>
        {supports && <span style={{ ...micro(1), color: STRING_INK, letterSpacing: '0.14em' }}>supports the claim</span>}
        {src.legacy && <span style={micro(5)}>Background source</span>}
      </div>
      <a href={src.url} target="_blank" rel="noopener" className="ix ix-ref" style={{ display: 'inline-block', marginTop: 8, font: '400 18.5px/1.3 ' + SERIF, color: INK, letterSpacing: '-0.015em', textDecoration: 'none' }}>
        {src.title || src.publisher} <ArrowUpRight size={16} aria-hidden />
      </a>
      {src.quote && <Quote tone={supports ? 'claim' : 'context'} top={9}>{src.quote}</Quote>}
      {/* No hand-picked quote, but the article says something about this entry:
          show that sentence, and let the credit line say a machine chose it. It
          never counts as support. */}
      {!src.quote && auto && (
        <>
          <Eyebrow tier="section" dim style={{ marginTop: 10 }}>One sentence from the cited page</Eyebrow>
          <Quote tone="auto" top={6}>{auto}</Quote>
        </>
      )}
      {!src.quote && !auto && extract && <div style={{ marginTop: 10 }}><Gap /></div>}
      {extract && (
        <>
          <Disclosure><Lead event={event} extract={extract} /></Disclosure>
          <Credit cited={page.cited} auto={!!auto} />
        </>
      )}
    </div>
  );
};

/** Native disclosures keep the short reading scannable and work without JS. */
function ConnectionGroup({ graph, event, title, links, expanded }: {
  graph: Graph;
  event: Event;
  title: string;
  links: Adjacent[];
  expanded: boolean;
}) {
  if (!links.length) return null;
  return (
    <div>
      <Eyebrow tier="section" dim style={{ marginBottom: 10 }}>{title}</Eyebrow>
      {links.map(link => {
        const other = graph.index[link.id];
        const [from, to] = link.out ? [event, other] : [other, event];
        const tone = accent(from.category);
        const note = noteOf(from.id, to.id);
        const reference = <Ref event={other} size={17} to={{ view: 'card', id: other.id }} />;
        return (
          <div className="file-thread" key={link.edge} style={{ borderColor: tone }}>
            {!link.out && reference}
            <Link to={{ view: 'board', clue: { from: from.id, to: to.id } }}>
              <Claim tone={tone} style={{ fontSize: 11, letterSpacing: '0.08em' }}>{link.claim}</Claim>
            </Link>
            {link.out && reference}
            {note && (
              <details open={expanded}>
                <summary aria-label={'Why they’re linked — ' + other.title}>Why they’re linked</summary>
                <p>{note}</p>
              </details>
            )}
          </div>
        );
      })}
    </div>
  );
}

export interface CardViewProps {
  graph: Graph;
  /** The board's file drawer hands over only the id; a page hands over its whole route. */
  route: Pick<Route, 'id'> & Partial<Route>;
  media: Media;
  /** Inside the board's panel: no page column, no nav. */
  embedded?: boolean;
}

function CardView({ graph, route, media, embedded }: CardViewProps) {
  // Inside the board's panel the dossier drops its page column and its nav:
  // the panel is the frame, and the board is the way out.
  const frameStyle = embedded ? { padding: '0 clamp(14px,3vw,22px) 40px' } : shell('read');
  // Every hook before the first return, so an unknown id followed by a known
  // one renders the same hooks in the same order. Most of a dossier is its
  // card's papers, so it draws again when they arrive.
  usePapers();
  const [mode, setMode] = useMode();
  const event = route.id && Object.hasOwn(graph.index, route.id) ? graph.index[route.id] : null;
  if (!event) {
    return (
      <div style={shell('read')}>
        <div style={{ padding: '30px 0 0' }}>
          <p role="status" style={{ margin: '0 0 18px', ...micro(5) }}>No entry has the id “{route.id}”. It may have been renamed or removed.</p>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <Btn to={{ view: 'board' }}>← The board</Btn>
            <Btn to={{ view: 'archive' }}>Browse the archive</Btn>
          </div>
        </div>
      </div>
    );
  }

  const shot = media(event);
  const photo = photoOf(event.id);
  const Heading = embedded ? 'h2' : 'h1';
  const sources = sourcesOf(event);
  const strength = sourceStrength(event);
  const { into, outOf } = stringsOf(graph, event.id);
  const strings = into.length + outOf.length;
  const { roads, truncated } = roadsTo(graph, event.id);
  const origins = otherOrigins(roads);
  const finding = findingOf(event);
  const detail = paperOf(event, 'detail') || [];
  const figures = paperOf(event, 'figures') || [];
  const names = entitiesOf(event);
  const said = event.title + '\n' + event.summary;
  const inTheNews = [...names.people, ...names.orgs].filter((e) => speaks(said, said.toLowerCase(), e));
  const onLeads = leadsOf(event.id);
  const asked = questionsOf(event);
  const checked = checksOf(event);
  const machine = machineOf(event.id);
  const foretold = predictionsOf(event);
  const pledged = pledgesOf(event);
  const corrected = correctedOf(event);
  // Species-style: the one source the entry is based on, named up front.
  const basedOn = sources.find((s) => s.supports === 'claim') || sources[0] || null;

  const all = graph.all;
  const i = all.findIndex((e) => e.id === event.id);
  const prev = i > 0 ? all[i - 1] : null;
  const next = i >= 0 && i < all.length - 1 ? all[i + 1] : null;

  // Up to the board at this card, and to the finding it falls in; sideways to the
  // chronological neighbours. No loud item: the dossier is a leaf, not a step.
  const up = ([
    { label: 'Timeline', to: { view: 'archive', era: chapterFor(event)?.year || NOW + 1, category: 'all', query: '' } },
    finding ? { label: String(finding.n).padStart(2, '0') + ' · ' + finding.title, to: { view: 'finding', finding: String(finding.n) } } : null
  ] satisfies (NavItem | null)[]).filter(Boolean) as NavItem[];
  // The neighbours are labelled by date, never by title: `Btn` is nowrap, and a
  // title would run off the side of a phone.
  const kept = keptOf(event);
  const nav = (
    <NavRow
      up={up}
      prev={prev && { label: whenOf(prev), to: { view: 'card', id: prev.id } }}
      next={next && { label: whenOf(next), to: { view: 'card', id: next.id } }}
    />
  );

  return (
    <div style={frameStyle} className={'dossier' + (embedded ? ' embedded' : '')}>
      <div data-year={event.year} style={{ padding: embedded ? '18px 0 0' : '24px 0 0' }}>
        {!embedded && nav}
        <div className="case-tools file-tools">
          <div className="segmented" role="group" aria-label="Reading detail">
            {(['brief', 'full'] as const).map(m => <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>{m === 'brief' ? 'Brief' : 'Full'}</button>)}
          </div>
          <div className="file-actions">
            <SaveButton id={event.id} />
            <CopyLink label="Copy link" size="md" to={{ view: 'card', id: event.id, category: 'all', query: '' }} />
          </div>
        </div>

        <div className="dossier-head">
          {photo && (
            <figure className="dossier-pic">
              <Link to={{ view: 'about', hash: 'photo-' + photo.id }} title="Image credit">
                <img {...photoAttrs(photo, '220px')} alt={photo.subject} decoding="async" />
                <span>Image credit <ArrowUpRight size={13} /></span>
              </Link>
            </figure>
          )}
          <div className="dossier-name">
            <div className="overline evidence-date">
              {event.future ? 'Scenario · ' + event.year + ' · ' + event.confidence : whenOf(event)} <span> / </span> {catLabel(event.category)}
            </div>
            <Heading>{event.title}</Heading>
            <p>{event.summary}</p>
            {basedOn && <a className="event-source" href={basedOn.url} target="_blank" rel="noopener noreferrer"
              title={basedOn.title}>{basedOn.publisher || basedOn.title} <ArrowUpRight size={15} /></a>}
          </div>
        </div>
        <div className="dossier-copy">
          {event.firsts && <div style={{ marginTop: 16 }}><First>{event.firsts}</First></div>}
          <Reading event={event} size="lg" maxWidth="62ch" style={{ margin: '18px 0 0' }} />
          <Full>
            <Chips label="Names" items={[...names.people, ...names.orgs]} style={{ marginTop: 16 }} />
            <Chips label="Terms" items={names.terms} style={{ marginTop: 8 }} />
          </Full>
          <nav className="file-jumps" aria-label="In this file">
            {!embedded && <Link to={{ view: 'board', id: event.id, category: 'all', query: '' }}>
              <Network size={16} /> View connections
            </Link>}
            {machine && !embedded && <Link to={{ hash: 'machine' }}>Run the original <ArrowDown size={15} /></Link>}
            {onLeads.length > 0 && <Link to={{ view: 'lead', id: onLeads[0].lead.id, hash: 'rung-' + (onLeads[0].index + 1) }}>Case file <ArrowUpRight size={15} /></Link>}
            {!event.future && !!sources.length && !embedded && <Link to={{ hash: 'sources' }}>Sources ({sources.length}) <ArrowDown size={15} /></Link>}
          </nav>
        </div>
      </div>

      {detail.length > 0 && (
        <Section id="file" title="What happened">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: '68ch' }}>
            <p style={{ margin: 0, font: '400 clamp(16.5px,1.3vw,17.5px)/1.68 ' + SANS, color: ink(3), textWrap: 'pretty' }}>{detail[0]}</p>
            {detail.length > 1 && (
              <>
                <Full>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    {detail.slice(1).map((para, k) => (
                      <p key={k} style={{ margin: 0, font: '400 clamp(16.5px,1.3vw,17.5px)/1.68 ' + SANS, color: ink(3), textWrap: 'pretty' }}>{para}</p>
                    ))}
                  </div>
                </Full>
                <Brief><FullOnly label={(detail.length - 1) + (detail.length === 2 ? ' more paragraph' : ' more paragraphs')} /></Brief>
              </>
            )}
          </div>
        </Section>
      )}

      {machine && <MachineSection machine={machine} embedded={embedded} />}

      {figures.length > 0 && (
        <Section id="figures" title="By the numbers" count={figures.length + (figures.length === 1 ? ' figure' : ' figures')}>
          <Figures figures={figures} />
        </Section>
      )}

      {onLeads.length > 0 && (
        <Section id="leads" title="Related case files">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {onLeads.map(({ lead, index, rung }) => {
              const prevR = lead.rungs[index - 1];
              const nextR = lead.rungs[index + 1];
              const full = leadInFull(lead.id);
              const hue = 'oklch(0.8 0.12 ' + lead.hue + ')';
              return (
                <div key={lead.id} style={{ borderLeft: '2px solid ' + hue, paddingLeft: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', gap: 12, alignItems: 'baseline', flexWrap: 'wrap' }}>
                    <Link to={{ view: 'lead', id: lead.id, hash: 'rung-' + (index + 1) }} className="ix-ref" style={{ font: '400 20.5px/1.25 ' + SERIF, color: INK }}>{lead.title} →</Link>
                    <span style={{ ...micro(4), color: hue }}>Rung {index + 1} of {lead.rungs.length} · {rung.label}</span>
                  </div>
                  <p style={{ margin: 0, font: '400 16px/1.6 ' + SANS, color: ink(3), maxWidth: '62ch', textWrap: 'pretty' }}>{full && full.rungs[index].text}</p>
                  <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'baseline' }}>
                    {prevR && graph.index[prevR.event] && <Link to={{ view: 'card', id: prevR.event }} className="ix-ref" style={micro(4)}>← {graph.index[prevR.event].year} · {prevR.label}</Link>}
                    {nextR && graph.index[nextR.event] && <Link to={{ view: 'card', id: nextR.event }} className="ix-ref" style={micro(4)}>{graph.index[nextR.event].year} · {nextR.label} →</Link>}
                    <Link to={{ view: 'board', lead: lead.id, rung: index + 1, category: 'all', query: '' }} className="ix-ref" style={micro(5)}>follow on the board</Link>
                  </div>
                </div>
              );
            })}
          </div>
        </Section>
      )}

      {asked.length > 0 && (
        <Section id="questions" title="Related questions">
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
            {asked.map(({ question, note }) => (
              <li key={question.id} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <Link to={{ view: 'question', id: question.id }} className="ix-ref" style={{ font: '400 20.5px/1.3 ' + SERIF, color: INK }}>{question.question} →</Link>
                <span style={{ font: '400 16px/1.5 ' + SERIF, color: ink(3), fontStyle: 'italic' }}>{note}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {checked.length > 0 && (
        <Section id="checks" title="Headline checks">
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
            {checked.map(({ check, note }) => (
              <li key={check.id} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <Link to={{ view: 'check', id: check.id }} className="ix-ref" style={{ font: '400 20.5px/1.3 ' + SERIF, color: INK }}>{check.title} →</Link>
                <span style={{ font: '400 16px/1.5 ' + SERIF, color: ink(3), fontStyle: 'italic' }}>{note}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {foretold.length > 0 && (
        <Section id="said-in-advance" title="Past predictions">
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
            {foretold.map(({ prediction, note }) => (
              <li key={prediction.id} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ ...micro(4), letterSpacing: '0.12em' }}>{prediction.who} · {prediction.said.slice(0, 4)} · {FORETOLD[prediction.verdict].label}</span>
                <Link to={{ view: 'prediction', id: prediction.id }} className="ix-ref" style={{ font: '400 20.5px/1.3 ' + SERIF, color: INK }}>{prediction.title} →</Link>
                <span style={{ font: '400 16px/1.5 ' + SERIF, color: ink(3), fontStyle: 'italic' }}>{note}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {pledged.length > 0 && (
        <Section id="promises-made" title="Promises">
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
            {pledged.map(({ pledge, note }) => (
              <li key={pledge.id} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ ...micro(4), letterSpacing: '0.12em' }}>{pledge.who} · {pledge.said.slice(0, 4)} · {PLEDGED[pledge.verdict].label}</span>
                <Link to={{ view: 'promise', id: pledge.id }} className="ix-ref" style={{ font: '400 20.5px/1.3 ' + SERIF, color: INK }}>{pledge.title} →</Link>
                <span style={{ font: '400 16px/1.5 ' + SERIF, color: ink(3), fontStyle: 'italic' }}>{note}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {strings > 0 && (
        <Section id="strings" title="Connections" count={String(strings)}>
          <div className="file-threads">
            <ConnectionGroup graph={graph} event={event} title="Earlier" links={into} expanded={mode === 'full'} />
            <ConnectionGroup graph={graph} event={event} title="Later" links={outOf} expanded={mode === 'full'} />
          </div>
        </Section>
      )}

      {/* One section, one `id="road"`. Two of them used to live here, mutually
          exclusive by mode — which is fine while only one is rendered, and a
          duplicate id the moment both are, with `:target` free to take the
          hidden one. */}
      {roads.length > 0 && roads[0].length > 1 && (
        <Section id="road" title="Earlier connections" count={roads.length + (roads.length === 1 ? ' road' : ' roads') + ' · ' + roads[0].length + ' hops at the longest'}>
          <Brief><FullOnly label="See the paths to this event" /></Brief>
          <Full>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '7px 9px' }}>
            <Ref event={roads[0][0].from} to={{ view: 'card', id: roads[0][0].from.id }} />
            {roads[0].map((hop, k) => (
              <React.Fragment key={k}>
                <Claim tone={accent(hop.from.category, 0)}>{hop.claim}</Claim>
                <Ref event={hop.to} to={{ view: 'card', id: hop.to.id }} size={hop.to.id === event.id ? 17 : 15} />
              </React.Fragment>
            ))}
          </div>
          {origins.length > 0 && (
            <div style={{ ...micro(5), marginTop: 12, textTransform: 'none', letterSpacing: '0.08em' }}>
              Also reached from{' '}
              {origins.map((origin, k) => (
                <React.Fragment key={origin.id}>
                  {k > 0 && ' · '}
                  <Link to={{ view: 'card', id: origin.id }} className="ix-ref" style={{ color: ink(4) }}>
                    {origin.year} {origin.title}
                  </Link>
                </React.Fragment>
              ))}
              {truncated ? ' · list capped' : ''}
            </div>
          )}
          </Full>
        </Section>
      )}

      {!event.future && (
        <Section id="sources" title="Sources" count={strength.total + (strength.total === 1 ? ' source' : ' sources') + (strength.supporting ? ' · ' + strength.supporting + ' quoted in support' : '')}>
          {/* The source the card is based on is read in either mode, so it is
              rendered once and heads the list; the others are the surplus. */}
          {basedOn ? <SourceBlock src={basedOn} event={event} page={shot} /> : <div style={micro(5)}>No source on this entry.</div>}
          {sources.length > 1 && (
            <>
              <Full>{sources.filter((s) => s !== basedOn).map((s, k) => <SourceBlock key={k} src={s} event={event} page={shot} />)}</Full>
              <Brief><div style={{ marginTop: 16 }}><FullOnly label={(sources.length - 1) + ' more ' + (sources.length === 2 ? 'source' : 'sources') + ', each with what it says'} /></div></Brief>
            </>
          )}
          {strength.state !== 'quoted' && sources.length > 0 && (
            <p style={{ margin: '16px 0 0', font: '400 13.5px/1.7 ' + MONO, color: ink(5), maxWidth: '70ch' }}>
              These citations provide background. A supporting quotation is still needed.
            </p>
          )}
        </Section>
      )}

      {event.future && (
        <Section id="scenario" title="About this scenario">
          <p style={{ margin: 0, font: '400 16px/1.6 ' + SANS, color: ink(4), maxWidth: '60ch' }}>
            This is one possible outcome, not a recorded event. The year is illustrative. The confidence label reflects how strongly the available evidence supports this scenario.
          </p>
        </Section>
      )}

      {/* What publishers say now of the names in the title and summary. An old
          card's names are history, so only the last two years' cards ask. */}
      {!embedded && !event.future && event.year >= NOW - 1 && <NewsNaming entities={inTheNews} />}

      {/* How to cite it: the credit the licence asks for, written out. */}
      {!embedded && (
        <Section id="cite" title="Cite this event">
          <p style={{ margin: 0, font: '400 16px/1.6 ' + SANS, color: ink(3), maxWidth: '72ch', overflowWrap: 'anywhere' }}>{citation(event, kept)}</p>
          <details className="citation-code">
            <summary>BibTeX</summary>
            <pre tabIndex={0} aria-label="The citation as BibTeX" style={{ margin: '14px 0 0', padding: '12px 14px', font: '400 13.5px/1.6 ' + MONO, color: ink(3), background: 'rgba(243,240,234,0.035)', border: '1px solid rgba(243,240,234,0.12)', borderRadius: 2, overflowX: 'auto', maxWidth: '100%' }}>{bibtex(event, kept)}</pre>
          </details>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 14 }}>
            <CopyText text={citation(event, kept)} label="Copy citation" />
            <CopyText text={bibtex(event, kept)} label="Copy BibTeX" />
          </div>
          <p style={{ margin: '14px 0 0', font: '400 13.5px/1.7 ' + MONO, color: ink(5), maxWidth: '72ch' }}>
            Original writing is available under <a href="https://creativecommons.org/licenses/by-nc-nd/4.0/" target="_blank" rel="noopener" className="ix-ref" style={{ color: ink(3) }}>CC BY-NC-ND 4.0</a>. Quotations belong to their publishers.
          </p>
        </Section>
      )}

      {/* When the card was filed and when it last changed, from the board's
          history rather than typed in (scripts/board-changes.ts). */}
      {(kept || !embedded) && (
        <Section>
          {kept && (
            <p style={{ margin: embedded ? 0 : '0 0 20px', font: '400 13.5px/1.65 ' + MONO, color: ink(4), maxWidth: '72ch', textWrap: 'pretty' }}>
              Added {dayOf(kept.filed)}{kept.changed !== kept.filed ? <> · revised {dayOf(kept.changed)}</> : null}.{' '}
              <Link to={{ view: 'latest', hash: 'changes' }} className="ix-ref" style={{ color: ink(2) }}>What changed lately →</Link>
            </p>
          )}
          {corrected && (
            <p style={{ margin: embedded ? '12px 0 0' : '0 0 20px', font: '400 13.5px/1.65 ' + MONO, color: ink(4), maxWidth: '72ch', textWrap: 'pretty' }}>
              Corrected {corrected.n === 1 ? 'once' : corrected.n + ' times'}, most recently on {dayOf(corrected.date)}.{' '}
              <Link to={atRegister(corrected.id, corrected.page)} className="ix-ref" style={{ color: ink(2) }}>What was corrected, and why →</Link>
            </p>
          )}
          {!embedded && nav}
        </Section>
      )}
    </div>
  );
}

// A page re-renders on its own route, not on the header's year ticking over.
export default React.memo(CardView);
