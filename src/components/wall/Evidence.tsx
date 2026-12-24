import React from 'react';
import { ArrowDown, ArrowRight, ArrowUpRight, ChevronRight } from 'lucide-react';
import { noteOf } from '../../lib/bodies/links';
import { catLabel, sourcesOf, whenOf } from '../../lib/data';
import { nameOf } from '../../lib/chapters';
import { usePapers } from '../../lib/papers';
import { photoOf, photoAttrs } from '../../lib/wiki';
import { Link } from '../kit';
import { SaveButton } from '../Drawer';
import type { Clue, Edge, Event, Graph } from '../../lib/types';

interface Props {
  graph: Graph;
  card: Event | null;
  edge: Edge | null;
  inspect: (id: string | null, edge: Clue | null) => void;
}

export default function Evidence({ graph, card, edge, inspect }: Props) {
  usePapers();
  if (edge) {
    const from = graph.index[edge.from], to = graph.index[edge.to];
    const note = noteOf(from.id, to.id);
    const endpoint = (e: Event) => {
      const photo = photoOf(e.id);
      return <button className="endpoint" onClick={() => inspect(e.id, null)}>
        {photo && <img src={photo.thumb} data-drawing={photo.drawing} width="70" height="66" alt="" />}
        <span><small>{e.future ? 'Scenario' : whenOf(e)}</small>{nameOf(graph, e.id)}</span>
        <ChevronRight size={18} />
      </button>;
    };
    return (
      <div className="drawer-content">
        {endpoint(from)}
        <div className="edge-direction"><ArrowDown size={20} />{!note && edge.claim}</div>
        {endpoint(to)}
        <h3 className="overline evidence-section">What connects them</h3>
        <p className="evidence-summary">{note || nameOf(graph, from.id) + ' ' + edge.claim + ' ' + nameOf(graph, to.id) + '.'}</p>
        <div className="evidence-buttons">
          <Link className="ctl" to={{ view: 'board', clue: { from: edge.from, to: edge.to }, category: 'all', query: '' }}>
            See on the full board <ArrowUpRight size={16} />
          </Link>
        </div>
      </div>
    );
  }
  if (!card) return null;
  const { id } = card;
  const photo = photoOf(id);
  const links = graph.adjacency[id];
  const references = sourcesOf(card).filter(s => s.url && s.supports === 'claim');
  const source = references[0] || sourcesOf(card).find(s => s.url);
  return (
    <article className="drawer-content">
      {photo &&
        <figure className="file-photo">
          <img {...photoAttrs(photo, '420px')} alt={photo.subject} />
          <figcaption><Link to={{ view: 'about', hash: 'photo-' + photo.id }}>{photo.subject} · Credit</Link></figcaption>
        </figure>}
      <div className="overline evidence-date">{card.future ? 'Scenario · ' + card.confidence : whenOf(card)} <span> / </span> {catLabel(card.category)}</div>
      <h3 className="evidence-title">{card.title}</h3>
      <p className="evidence-summary">{card.summary}</p>
      {source && <a className="event-source" href={source.url} target="_blank" rel="noopener noreferrer">
        {source.publisher || source.title || 'Source'} <ArrowUpRight size={15} />
      </a>}
      <div className="evidence-buttons">
        <Link className="ctl pale" to={{ view: 'card', id, query: '', category: 'all' }}>Open full file <ArrowRight size={17} /></Link>
        <SaveButton id={id} />
      </div>
      {!!links.length && <>
        <h3 className="overline evidence-section">Connections · {links.length}</h3>
        {links.map(link => {
          const other = graph.index[link.id];
          return (
            <button key={link.edge} className="event-link" onClick={() => inspect(null, link.out ? { from: id, to: link.id } : { from: link.id, to: id })}>
              <small>{other.future ? 'What if' : other.year}</small>
              <span>{nameOf(graph, other.id)}</span><ChevronRight size={17} />
            </button>
          );
        })}
      </>}
    </article>
  );
}
