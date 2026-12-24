import React from 'react';
import { THREADS } from '../lib/data';
import type { Event } from '../lib/types';
import { hrefFor } from '../lib/url';

/** A readable version of the full map with native links. Keep it compact
 * because it also appears while the interactive board starts up. */
export default function BoardStatic({ items, loading }: { items: Event[]; loading?: boolean }) {
  return (
    <div data-board-listing="" aria-busy={loading || undefined}>
      <h1>Connections</h1>
      {loading ? <p role="status">Loading the board…</p> : THREADS.map(thread => {
        const lane = items.filter(e => e.thread === thread.id);
        if (!lane.length) return null;
        return (
          <section key={thread.id}>
            <h2>{thread.label}</h2>
            <ol>
              {lane.map(e => (
                <li key={e.id}>
                  <a href={hrefFor({ view: 'card', id: e.id })}>
                    <time>{e.year}</time>
                    <strong>{e.future ? 'Scenario · ' : ''}{e.title}</strong>
                    <span>{e.summary}</span>
                  </a>
                </li>
              ))}
            </ol>
          </section>
        );
      })}
    </div>
  );
}
