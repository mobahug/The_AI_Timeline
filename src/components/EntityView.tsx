import React, { useMemo, useState } from 'react';
import { accent, catLabel, fade } from '../lib/data';
import { PEOPLE, ORGS, TERMS, byUse, coOccurring, entityById, appearancesOf } from '../lib/files';
import type { CoOccurrence } from '../lib/files';
import { leadsOf } from '../lib/leads';
import { bodyOf } from '../lib/bodies/files';
import { FORETOLD, predictionsBy } from '../lib/predictions';
import { PLEDGED, pledgesBy } from '../lib/pledges';
import { INK, MONO, SANS, SERIF, RULE, ROW_RULE, badge, ink, micro, shell, pageTitle } from '../lib/styles';
import { Btn, Claim, CopyLink, Eyebrow, Link, NavRow, Ref, Section } from './kit';
import type { Edge, Entity, EntityKind, Graph, LeadHead, Route, ViewId } from '../lib/types';

/* One entity — a person, an organisation or a term — and its trail across the
   board: every card that names it, in date order, and every string that runs
   between two of those cards. The page is the reason a reader never has to
   leave for an encyclopaedia: what the board knows about a name is here. */

const KIND_LABEL: Record<EntityKind, string> = { person: 'Person of interest', org: 'Organisation', term: 'Term' };
const LIST: Record<EntityKind, Entity[]> = { person: PEOPLE, org: ORGS, term: TERMS };
const INDEX_VIEW: Record<EntityKind, ViewId> = { person: 'files', org: 'files', term: 'glossary' };
const INDEX_LABEL: Record<EntityKind, string> = { person: 'The files', org: 'The files', term: 'The glossary' };

export interface EntityViewProps { graph: Graph; route: Route }

function EntityView({ graph, route }: EntityViewProps) {
  const kind = route.view as EntityKind;
  const entity = entityById(kind, route.id as string);
  const cards = useMemo(() => (entity ? appearancesOf(graph, entity) : []), [graph, entity]);
  const ids = useMemo(() => new Set(cards.map((e) => e.id)), [cards]);
  const between = useMemo(() => graph.edges.filter((l: Edge) => ids.has(l.from) && ids.has(l.to)), [graph.edges, ids]);
  /* Who else the board has put on these same cards. Nothing new is authored:
     two names are related because a card names both. Capped, because
     `org:openai` reaches 29 names and 30 terms and a list that long is not a
     way onward but a second index. */
  const CAP = 12;
  const alsoNamed = useMemo(() => (entity ? coOccurring(graph, entity, ['person', 'org']) : []), [graph, entity]);
  const alsoTerms = useMemo(() => (entity ? coOccurring(graph, entity, ['term']) : []), [graph, entity]);
  const leads = useMemo(() => {
    const seen = new Map<string, { lead: LeadHead; n: number }>();
    cards.forEach((e) => leadsOf(e.id).forEach(({ lead }) => {
      const row = seen.get(lead.id) || { lead, n: 0 };
      row.n += 1;
      seen.set(lead.id, row);
    }));
    return [...seen.values()].sort((a, b) => b.n - a.n);
  }, [cards]);
  const said = kind === 'person' && entity ? predictionsBy(entity.id) : [];
  const promised = (kind === 'person' || kind === 'org') && entity ? pledgesBy(kind, entity.id) : [];

  if (!entity) {
    return (
      <div style={shell('read')}>
        <div style={{ padding: '30px 0 0' }}>
          <p role="status" style={{ margin: '0 0 18px', ...micro(5) }}>Nothing on file under “{route.id}”.</p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Btn to={{ view: INDEX_VIEW[kind] || 'files' }}>← {INDEX_LABEL[kind] || 'The files'}</Btn>
            <Btn to={{ view: 'board' }}>The board</Btn>
          </div>
        </div>
      </div>
    );
  }

  // Prev and next used to walk the raw order of the JSON file, which is why
  // "next from Hinton" landed on LeCun — they are written beside each other and
  // for no other reason. People and organisations now follow the files page's
  // own order, most-used first; terms stay alphabetical, as the glossary is.
  const list = kind === 'term' ? LIST[kind] : byUse(graph, LIST[kind]);
  const i = list.findIndex((x) => x.id === entity.id);
  const prev = i > 0 ? list[i - 1] : null;
  const next = i < list.length - 1 ? list[i + 1] : null;
  const first = cards[0];
  const last = cards[cards.length - 1];
  // The one-liner and the body, by kind: a person or an organisation has a
  // role and a bio; a term has a short line and a definition.
  const line = entity.kind === 'term' ? entity.short : entity.role;
  const body = bodyOf(entity);

  const nav = (
    <NavRow
      up={[{ label: INDEX_LABEL[kind], to: { view: INDEX_VIEW[kind] } }]}
      prev={prev && { label: prev.label, to: { view: kind, id: prev.id } }}
      next={next && { label: next.label, to: { view: kind, id: next.id } }}
    />
  );

  return (
    <div style={shell('read')}>
      <div data-year={first ? first.year : undefined} style={{ padding: '30px 0 0' }}>
        {nav}
        <Eyebrow tier="page" dim style={{ margin: '34px 0 14px' }}>
          {KIND_LABEL[kind]}{first ? ' · on the board ' + first.year + (last && last.year !== first.year ? ' — ' + last.year : '') : ' · not yet on a card'}
        </Eyebrow>
        <h1 tabIndex={-1} style={{ margin: 0, outline: 'none', ...pageTitle('detail'), textWrap: 'balance', maxWidth: '18ch' }}>
          {entity.label}
        </h1>
        {line && (
          <p style={{ margin: '14px 0 0', font: '400 clamp(16px,1.5vw,18.5px)/1.5 ' + SANS, color: ink(3), maxWidth: '56ch', textWrap: 'pretty' }}>{line}</p>
        )}
        <p style={{ margin: '18px 0 0', font: '400 clamp(17.5px,1.6vw,20px)/1.6 ' + SERIF, color: ink(2), maxWidth: '58ch', textWrap: 'pretty', borderLeft: '2px solid ' + (kind === 'person' ? 'oklch(0.8 0.12 85)' : kind === 'org' ? 'oklch(0.8 0.1 205)' : 'rgba(243,240,234,0.35)'), paddingLeft: 14 }}>
          {body}
        </p>
        {entity.aka && entity.aka.length > 0 && (
          <div style={{ ...micro(5), marginTop: 14, textTransform: 'none', letterSpacing: '0.06em' }}>Also as: {entity.aka.join(' · ')}</div>
        )}
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginTop: 18 }}>
          {first && <Btn tone="loud" to={{ view: 'board', id: first.id, category: 'all', query: '' }}>Open the first card on the board →</Btn>}
          <CopyLink />
        </div>
      </div>

      <Section id="cards" eyebrow="On the board" title="Every card that carries the name" count={cards.length + (cards.length === 1 ? ' card' : ' cards')}>
        {cards.length ? cards.map((e) => {
          const linked = (graph.adjacency[e.id] || []).length;
          return (
            <Link
              key={e.id}
              to={{ view: 'card', id: e.id }}
              className="ix-row"
              data-year={e.year}
              style={{
                display: 'grid', gridTemplateColumns: 'clamp(46px,7vw,64px) minmax(0,1fr) auto', gap: 'clamp(10px,2vw,20px)',
                alignItems: 'baseline', padding: '14px 2px', borderTop: ROW_RULE,
                borderLeft: e.future ? '2px dashed rgba(243,240,234,0.25)' : '2px solid ' + accent(e.category, fade(e.year)),
                paddingLeft: 12
              }}
            >
              <span style={{ font: '400 14px/1.5 ' + MONO, color: ink(4), fontVariantNumeric: 'tabular-nums' }}>{e.year}</span>
              <span style={{ minWidth: 0 }}>
                <span style={{ display: 'block', font: '400 clamp(17.5px,1.8vw,20px)/1.25 ' + SERIF, color: INK, letterSpacing: '-0.015em', textWrap: 'balance' }}>{e.title}</span>
                <span style={{ display: 'block', marginTop: 4, font: '400 15px/1.55 ' + SANS, color: ink(4), maxWidth: '64ch', textWrap: 'pretty' }}>{e.summary}</span>
              </span>
              <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
                <span style={micro(5)}>{catLabel(e.category)}</span>
                {e.confidence && <span style={badge()}>{e.confidence}</span>}
                <span style={{ ...micro(linked ? 4 : 5), whiteSpace: 'nowrap' }}>{linked ? linked + (linked === 1 ? ' string' : ' strings') : 'no string'}</span>
              </span>
            </Link>
          );
        }) : <div style={micro(5)}>No card on the board names this yet.</div>}
      </Section>

      {between.length > 0 && (
        <Section id="strings" eyebrow="Strings between these cards" title="The trail, in the board's words" count={between.length + (between.length === 1 ? ' string' : ' strings')}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {between.map((l: Edge, k: number) => {
              const from = graph.index[l.from];
              const to = graph.index[l.to];
              return (
                <Link
                  key={k}
                  to={{ view: 'board', clue: { from: l.from, to: l.to } }}
                  className="ix-row"
                  style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '5px 10px', borderLeft: '2px solid ' + accent(from.category, 0), paddingLeft: 13, paddingTop: 4, paddingBottom: 4 }}
                >
                  <Ref event={from} />
                  <Claim tone={accent(from.category, 0)}>{l.claim}</Claim>
                  <Ref event={to} />
                </Link>
              );
            })}
          </div>
        </Section>
      )}

      {(alsoNamed.length > 0 || alsoTerms.length > 0) && (
        <Section
          id="also"
          eyebrow="Also on these cards"
          title={kind === 'term' ? 'Who is here when this word is' : 'Who else is on these cards'}
          count={alsoNamed.length + alsoTerms.length + ' names and terms'}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <CoChips label="Names" rows={alsoNamed} cap={CAP} />
            <CoChips label="Terms" rows={alsoTerms} cap={CAP} />
          </div>
        </Section>
      )}

      {leads.length > 0 && (
        <Section id="leads" eyebrow="Leads" title="Lines of inquiry this name is on">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {leads.map(({ lead, n }) => (
              <Link key={lead.id} to={{ view: 'lead', id: lead.id }} className="ix-ref" style={{ display: 'flex', gap: 12, alignItems: 'baseline', flexWrap: 'wrap' }}>
                <span style={{ font: '400 19.5px/1.25 ' + SERIF, color: INK }}>{lead.title} →</span>
                <span style={micro(5)}>{n} {n === 1 ? 'rung' : 'rungs'}</span>
              </Link>
            ))}
          </div>
        </Section>
      )}

      {said.length > 0 && (
        <Section id="said-in-advance" eyebrow="Said in advance" title="Predictions on the record" count={said.length + (said.length === 1 ? ' prediction' : ' predictions')}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {said.map((p) => (
              <div key={p.id} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ ...micro(4), letterSpacing: '0.12em' }}>{p.said.slice(0, 4)} · named {p.by} · {FORETOLD[p.verdict].label}</span>
                <Link to={{ view: 'prediction', id: p.id }} className="ix-ref" style={{ font: '400 19.5px/1.3 ' + SERIF, color: INK }}>{p.title} →</Link>
              </div>
            ))}
          </div>
        </Section>
      )}

      {promised.length > 0 && (
        <Section id="promises-made" eyebrow="Promises made" title="Promises on the record" count={promised.length + (promised.length === 1 ? ' promise' : ' promises')}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {promised.map((p) => (
              <div key={p.id} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ ...micro(4), letterSpacing: '0.12em' }}>{p.said.slice(0, 4)}{p.by ? ' · by ' + p.by : ''} · {PLEDGED[p.verdict].label}</span>
                <Link to={{ view: 'promise', id: p.id }} className="ix-ref" style={{ font: '400 19.5px/1.3 ' + SERIF, color: INK }}>{p.title} →</Link>
              </div>
            ))}
          </div>
        </Section>
      )}

      <Section>{nav}</Section>

      <div style={{ borderTop: RULE, marginTop: 30, paddingTop: 22, ...micro(5), letterSpacing: '0.1em', textTransform: 'none', font: '400 13.5px/1.65 ' + MONO, maxWidth: '72ch' }}>
        This page is derived: the cards are every card whose own text names {entity.label}, and the strings are the ones already drawn between them. Nothing here is written about {entity.label} that a card does not say.
      </div>
    </div>
  );
}

/* A row of co-occurrence chips, each with the number of cards it shares. The
   count is printed rather than hidden in a `title`, because a phone has no
   hover to find one with. */
function CoChips({ label, rows, cap }: { label: string; rows: CoOccurrence[]; cap: number }) {
  const [all, setAll] = useState(false);
  if (!rows.length) return null;
  const shown = all ? rows : rows.slice(0, cap);
  return (
    <div>
      <Eyebrow tier="section" dim style={{ marginBottom: 8 }}>{label}</Eyebrow>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
        {shown.map(({ entity, cards }) => (
          <Link
            key={entity.kind + entity.id}
            to={{ view: entity.kind, id: entity.id }}
            className="ix-chip"
            style={{
              ...micro(3), letterSpacing: '0.1em', textTransform: 'none', font: '400 13px/1 ' + MONO,
              border: '1px solid rgba(243,240,234,0.16)', borderRadius: 2, padding: '7px 9px', whiteSpace: 'nowrap',
              borderLeft: '2px solid ' + (entity.kind === 'person' ? 'oklch(0.8 0.12 85)' : entity.kind === 'org' ? 'oklch(0.8 0.1 205)' : 'rgba(243,240,234,0.35)')
            }}
          >
            {entity.label} <span style={{ color: ink(5) }}>· {cards}</span>
          </Link>
        ))}
        {rows.length > cap && !all && (
          <Btn size="sm" tone="dim" onClick={() => setAll(true)}>All {rows.length} →</Btn>
        )}
      </div>
    </div>
  );
}

export default React.memo(EntityView);
