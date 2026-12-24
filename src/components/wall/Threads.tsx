import React from 'react';
import { nameOf, stringsFor } from '../../lib/chapters';
import type { Chapter } from '../../lib/chapters';
import type { Edge, Graph } from '../../lib/types';
import type { Positions } from './useWall';

/** Coordinates are the holes the pins make, as percentages of the artwork.
 *  Each pair of layouts is in the first HTML frame, CSS chooses by viewport. */
export const poses = [
  { x: 12.5, y: 26.5, mx: 25, my: 4, angle: -5.3, w: 14.8, h: .99, tape: false },
  { x: 46, y: 16, mx: 73, my: 17, angle: 2.5, w: 19, h: .65, tape: false },
  { x: 70, y: 10, mx: 25, my: 31, angle: -3.2, w: 16.4, h: .73, tape: true },
  { x: 87.6, y: 34.5, mx: 74, my: 41, angle: 5.2, w: 13.3, h: 1.15, tape: false },
  { x: 24.7, y: 65, mx: 26, my: 56, angle: 3.8, w: 16.3, h: .58, tape: true },
  { x: 45.4, y: 60.5, mx: 72, my: 72, angle: -4.4, w: 15.4, h: .79, tape: false },
  { x: 67.7, y: 58, mx: 26, my: 78, angle: 3.5, w: 16.5, h: .74, tape: false }
];

interface Props {
  chapter: Chapter;
  graph: Graph;
  offsets: Positions;
  highlight: string | null;
  hover: (value: string | null) => void;
  open: (edge: Edge) => void;
}

export function Threads({ chapter, graph, offsets, highlight, hover, open }: Props) {
  const strings = stringsFor(graph, chapter);
  return (
    <svg className="yarn" viewBox="0 0 1000 1000" preserveAspectRatio="none" role="group" aria-label="Connections">
      {[false, true].map(narrow => {
        const points = poses.map((p, i) => narrow ? { x: p.mx * 10, y: p.my * 10 }
          : { x: (p.x + (offsets[i]?.x || 0)) * 10, y: (p.y + (offsets[i]?.y || 0)) * 10 });
        return (
          <g key={String(narrow)} className={narrow ? 'thread-small' : 'thread-wide'}>
            {strings.map(({ edge, a, b }) => {
              const start = points[a], end = points[b];
              const on = highlight === edge.id || highlight === edge.from || highlight === edge.to;
              const midX = (start.x + end.x) / 2;
              const midY = (start.y + end.y) / 2 + Math.abs(start.x - end.x) / 27 + 3;
              const d = 'M' + start.x + ',' + start.y + ' Q' + midX + ',' + midY + ' ' + end.x + ',' + end.y;
              return <g key={edge.id} className={'thread' + (on ? ' lit' : '')}>
                <path className="string-shadow" d={d} transform="translate(0 3)" />
                <path className="string-base" d={d} />
                <path className="string-silk" d={d} />
                <path className="string-hit" d={d} tabIndex={0} role="button"
                  aria-label={'Connection between ' + nameOf(graph, edge.from) + ' and ' + nameOf(graph, edge.to)}
                  onPointerEnter={e => { if (e.pointerType === 'mouse') hover(edge.id); }} onPointerLeave={() => hover(null)}
                  onFocus={() => hover(edge.id)} onBlur={() => hover(null)}
                  onClick={() => open(edge)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(edge); }
                  }} />
              </g>;
            })}
          </g>
        );
      })}
    </svg>
  );
}
