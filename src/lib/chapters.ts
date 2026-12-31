import files from '../../data/board.json';
import { span } from '../../data/threads.json';
import type { Event, Graph } from './types';

/** The wall is a selection. The timeline includes every event in the same interval. */
export const chapters = files.map((c, i) => {
  const end = (files[i + 1]?.year || span.now + 1) - 1;
  return { ...c, end, range: c.year === end ? String(c.year) : c.year + '–' + end };
});
export type Chapter = typeof chapters[number];

export const firstCase = chapters.find(c => c.year === 1943)!;
export const chapterOf = (year?: number | null) =>
  year ? chapters.find(c => year >= c.year && year <= c.end) : undefined;

/** The era wall a card files under. A scenario has none, whatever its year. */
export const chapterFor = (e?: Event | null) => (e && !e.future ? chapterOf(e.year) : undefined);

// The original landing era owns the home address. Every other era
// gets one independent, crawlable page that works without JavaScript.
export const eraPages = chapters.filter(c => c !== firstCase);
export const eraPath = (year?: number | null) => eraPages.some(c => c.year === year) ? 'era/' + year + '/' : '';

const names = new Map(chapters.flatMap(c => c.cards.map(card => [card.id, card.label])));
export const nameOf = (graph: Graph, id: string) => names.get(id) || graph.index[id].title;

export function stringsFor(graph: Graph, chapter: Chapter) {
  const slot = new Map(chapter.cards.map((card, i) => [card.id, i]));
  return graph.edges.filter(edge => slot.has(edge.from) && slot.has(edge.to))
    .map(edge => ({ edge, a: slot.get(edge.from)!, b: slot.get(edge.to)! }));
}
