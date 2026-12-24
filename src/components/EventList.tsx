import React from 'react';
import { catLabel, whenOf } from '../lib/data';
import { photoOf, photoAttrs } from '../lib/wiki';
import { Link } from './kit';
import type { Event } from '../lib/types';

/** One set of links serves the list, illustrated archive, contact sheet and
 *  recent events. Browsers only fetch the pictures near the reader. */
export function EventList({ items, layout = 'archive' }: { items: Event[]; layout?: string }) {
  return (
    <ol className={'entries entries-' + layout}>
      {items.map(e => {
        const photo = photoOf(e.id);
        return (
          <li key={e.id} data-year={e.year} className={e.future ? 'projected' : undefined}>
            <Link to={{ view: 'card', id: e.id, category: 'all', query: '' }} className="entry">
              <span className="entry-date">{e.future ? 'Scenario' : whenOf(e)}</span>
              <span className="entry-pic" aria-hidden="true">
                {photo ? <img loading="lazy" decoding="async" {...photoAttrs(photo, layout === 'plates' ? '(max-width: 760px) 94vw, 370px' : undefined)} alt="" /> :
                  <span>{e.future ? '?' : e.year}</span>}
              </span>
              <span className="entry-copy">
                <span className="entry-kind">{catLabel(e.category)}{e.confidence && ' · ' + e.confidence}</span>
                <span className="entry-title">{e.title}</span>
                {layout !== 'mosaic' && <span className="entry-summary">{e.summary}</span>}
              </span>
              <i className="entry-open" aria-hidden="true" />
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
