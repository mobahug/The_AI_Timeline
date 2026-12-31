import { NOW } from './data';
import { tiltOf } from './layout';
import type { Event, Layout, Metrics, Node } from './types';

/** An alternative to the six topic lanes. Fill two or three rows in date
 *  order. The first proposed future always starts a separate column. */
export function columnMetrics(height: number, width: number): Metrics {
  const ruler = 30;
  const rows = rowCount(height);
  const lane = Math.max(164, Math.floor((height - ruler) / rows));
  const cardH = Math.min(244, Math.floor(lane * .79));
  const cardW = Math.round(Math.min(width < 580 ? 174 : 220, Math.max(158, cardH * 1.06)));
  const gutter = lane - cardH;
  const titlePx = cardW > 182 ? 16 : 14;
  return {
    ruler, lane, cardH, gutter, cardW, gap: cardW + Math.max(32, Math.round(cardW * .31)),
    k: Math.min(1, lane / 216), photo: true, side: false, thumb: 0,
    fits: lane * rows + ruler <= height, showCat: true, showConfidence: true, titleLines: 2, titlePx,
    boardW: width
  };
}

export const rowCount = (height: number) => height < 635 ? 2 : 3;

export function columns(items: Event[], m: Metrics, rows: number): Layout {
  const step = Math.round(m.cardW * .19);
  const margin = Math.round(m.cardW * .24);
  const start = margin + m.cardW / 2;
  const nodes: Node[] = [];
  let i = 0;
  let previous: Event | undefined;
  for (const event of items) {
    if (event.future && !previous?.future && i % rows) i += rows - i % rows;
    const row = i % rows;
    const x = start + Math.floor(i / rows) * m.gap + row * step;
    const top = m.ruler + row * m.lane + Math.round(.55 * m.gutter);
    nodes.push({ event, top, x, y: top + m.cardH / 2, ty: top + 5, tilt: tiltOf(event.id) * 2.4 });
    i++;
    previous = event;
  }
  const width = Math.max(m.boardW, Math.ceil((nodes.at(-1)?.x || 0) + m.cardW / 2 + margin));
  const xOf = (year: number) => {
    const next = nodes.find(n => year === NOW + 1 ? n.event.future : n.event.year >= year);
    if (!next) return width;
    if (year === NOW + 1) return Math.max(0, next.x - start);
    return next.x;
  };
  return { nodes, width, xOf, height: m.ruler + rows * m.lane };
}

/** A date range above each column stays accurate through searches and cuts. */
export function columnDates(nodes: Node[], rows: number) {
  const dates: { x: number; label: string }[] = [];
  for (let i = 0; i < nodes.length;) {
    const first = nodes[i];
    let last = first;
    i++;
    for (let j = 1; j < rows && nodes[i]?.event.future === first.event.future; j++) last = nodes[i++];
    const label = first.event.year === last.event.year ? String(first.event.year) : first.event.year + '–' + last.event.year;
    dates.push({ x: first.x, label: first.event.future ? 'Scenario · ' + label : label });
  }
  return dates;
}
