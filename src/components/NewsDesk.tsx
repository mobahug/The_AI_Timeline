import React from 'react';
import { ArrowUpRight, ChevronDown } from 'lucide-react';
import { dayText } from '../lib/data';
import { newsNaming, ranked, storiesOf } from '../lib/news';
import type { Story } from '../lib/news';
import type { Entity } from '../lib/types';
import headlines from '../../data/news.json';
import '../styles/news.css';

const stories = ranked(storiesOf(headlines));
const wide = stories.filter(s => s.length > 1);
const single = stories.filter(s => s.length === 1);
const preview = 3;
const day = (iso: string) => dayText(iso.slice(0, 10));

function Stories({ items }: { items: Story[] }) {
  return (
    <ol className="news-desk">
      {items.map(([lead, ...others]) => (
        <li key={lead.url}>
          <a className="news-lead" data-headline="" href={lead.url} target="_blank" rel="noopener noreferrer">
            <time dateTime={lead.published}>{day(lead.published)}</time>
            <span className="news-title">{lead.title}</span>
            <span className="news-source">{lead.publisher}<ArrowUpRight size={16} aria-hidden /></span>
          </a>
          {others.length > 0 && <p className="news-also">Also reported by {others.map((h, i) => (
            <React.Fragment key={h.url}>{i > 0 && ', '}
              <a data-headline="" href={h.url} target="_blank" rel="noopener noreferrer" title={h.title}>{h.publisher}</a>
            </React.Fragment>
          ))}</p>}
        </li>
      ))}
    </ol>
  );
}

/** Recent headlines naming the people and organisations given, for a card or
 *  a name's own page. Nothing is printed when there are none. */
export function NewsNaming({ entities, limit = 3 }: { entities: Entity[]; limit?: number }) {
  const found = newsNaming(stories, entities).slice(0, limit);
  if (!found.length) return null;
  return (
    <section id="news" className="news-named">
      <h2>In the news</h2>
      <p className="section-note">Recent publisher headlines matched by name. The board has not reviewed them.</p>
      <Stories items={found} />
    </section>
  );
}

/** Publisher headlines stay separate from the event count, category filters
 * and historical graph. Both lists are readable without JavaScript. */
export function NewsDesk({ compact = false }: { compact?: boolean }) {
  const count = headlines.length;
  const more = single.length - preview;
  const note = <p className="section-note">Publisher headlines awaiting editorial review. Stories are grouped by the words their headlines share.</p>;
  if (compact) return (
    <details className="news-panel older-month">
      <summary className="month-label">News desk <small>{count} {count === 1 ? 'headline' : 'headlines'}</small><ChevronDown size={18} /></summary>
      {note}
      <Stories items={stories} />
    </details>
  );
  return (
    <section id="news" className="news-panel">
      <h2>News desk</h2>
      {note}
      {wide.length > 0 && <>
        <h3 className="news-group">Reported by several publishers</h3>
        <Stories items={wide} />
        {single.length > 0 && <h3 className="news-group">Other headlines</h3>}
      </>}
      <Stories items={single.slice(0, preview)} />
      {more > 0 && <details className="older-month">
        <summary className="month-label">{more} more {more === 1 ? 'headline' : 'headlines'}<ChevronDown size={18} /></summary>
        <Stories items={single.slice(preview)} />
      </details>}
    </section>
  );
}
