import React from 'react';
import { ArrowUpRight, ChevronDown } from 'lucide-react';
import { dayText } from '../lib/data';
import headlines from '../../data/news.json';

const preview = 3;

function Stories({ items }: { items: typeof headlines }) {
  return (
    <ol className="news-desk">
      {items.map(article => (
        <li key={article.url}>
          <a data-headline="" href={article.url} target="_blank" rel="noopener noreferrer">
            <time dateTime={article.published}>{dayText(article.published.slice(0, 10))}</time>
            <span className="news-title">{article.title}</span>
            <span className="news-source">{article.publisher}<ArrowUpRight size={16} aria-hidden /></span>
          </a>
        </li>
      ))}
    </ol>
  );
}

/** Publisher headlines stay separate from the event count, category filters
 * and historical graph. Both lists are readable without JavaScript. */
export function NewsDesk({ compact = false }: { compact?: boolean }) {
  const count = headlines.length;
  const more = count - preview;
  const note = <p className="section-note">Publisher headlines awaiting editorial review.</p>;
  if (compact) return (
    <details className="news-panel older-month">
      <summary className="month-label">News desk <small>{count} {count === 1 ? 'headline' : 'headlines'}</small><ChevronDown size={18} /></summary>
      {note}
      <Stories items={headlines} />
    </details>
  );
  return (
    <section id="news" className="news-panel">
      <h2>News desk</h2>
      {note}
      <Stories items={headlines.slice(0, preview)} />
      {more > 0 && <details className="older-month">
        <summary className="month-label">{more} more {more === 1 ? 'headline' : 'headlines'}<ChevronDown size={18} /></summary>
        <Stories items={headlines.slice(preview)} />
      </details>}
    </section>
  );
}
