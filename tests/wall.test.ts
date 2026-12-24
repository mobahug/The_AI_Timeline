import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import photos from '../data/photos.json';
import { NOW, FIRST, buildGraph, events } from '../src/lib/data';
import { chapters, chapterOf, eraPages, firstCase, stringsFor } from '../src/lib/chapters';
import { noteOf } from '../src/lib/bodies/links';
import { photoOf } from '../src/lib/wiki';
import { poses } from '../src/components/wall/Threads';
import { columnDates, columnMetrics, columns, rowCount } from '../src/lib/columns';
import { inTime, seek } from '../src/lib/layout';
import { hrefFor, parse, resolve } from '../src/lib/url';
import { parseSaved } from '../src/lib/saved';

const graph = buildGraph();

describe('investigation board', () => {
  it('covers the whole record, with scenarios kept separate', () => {
    expect(chapters[0].year).toBe(FIRST);
    expect(chapters.at(-1)?.end).toBe(NOW);
    for (const e of graph.all) {
      expect(!!chapterOf(e.year), e.id).toBe(!e.future);
    }
  });

  for (const chapter of chapters) it(chapter.title + ' has a connected, sourced selection', () => {
    const ids = chapter.cards.map(c => c.id);
    expect(new Set(ids).size).toBe(poses.length);
    const strings = stringsFor(graph, chapter);
    const seen = new Set([ids[0]]);
    for (const { id, label } of chapter.cards) {
      const e = graph.index[id];
      expect(e.year).toBeGreaterThanOrEqual(chapter.year);
      expect(e.year).toBeLessThanOrEqual(chapter.end);
      expect(e.url).toMatch(/^https:\/\//);
      expect(label.length).toBeLessThanOrEqual(22);
      expect(photoOf(e.id)?.url).toMatch(/^\/photos\//);
    }
    for (const { edge } of strings) expect(noteOf(edge.from, edge.to)?.length, edge.id).toBeGreaterThan(60);
    for (let i = 0; i < ids.length; i++) {
      for (const { edge } of strings) if (seen.has(edge.from) || seen.has(edge.to)) seen.add(edge.from).add(edge.to);
    }
    expect(seen).toEqual(new Set(ids));
    expect(new Set(ids.map(id => photoOf(id)?.id)).size).toBe(ids.length);
  });
  it('gives each era a distinct static address and retains the original home page', () => {
    expect(hrefFor({ view: 'landing', era: firstCase.year })).toBe('/');
    for (const era of eraPages) {
      expect(era.description.length).toBeLessThanOrEqual(160);
      const path = hrefFor({ view: 'landing', era: era.year });
      expect(path).toBe('/era/' + era.year + '/');
      expect(parse(path)).toMatchObject({ view: 'landing', era: era.year });
      expect(hrefFor(parse('/', '?era=' + era.year))).toBe(path);
    }
    expect(parse('/era/1599/').missing).toBeTruthy();
  });

  it('keeps era and opened connections in the URL, without carrying them to another view', () => {
    const clue = { from: 'turing-asks-the-question', to: 'eliza' };
    const source = { view: 'landing', era: 1943, clue } as const;
    const url = new URL(hrefFor(source), 'https://example.test');
    const page = parse(url.pathname, url.search);
    expect(page).toMatchObject(source);
    expect(hrefFor(resolve(page, { view: 'latest' }))).toBe('/latest/');
    expect(hrefFor(parse('/archive/', '?era=2026&order=newest&cat=research'))).toBe('/archive/?order=newest&era=2026&cat=research');
    expect(parse('/', '?era=-7&clue=bad').era).toBeUndefined();
  });

  it('ignores malformed bookmark storage and drops duplicates', () => {
    expect(parseSaved(null)).toEqual([]);
    expect(parseSaved('oops')).toEqual([]);
    expect(parseSaved('{}')).toEqual([]);
    expect(parseSaved('["eliza",5,"eliza","__proto__","chatgpt"]')).toEqual(['eliza', 'chatgpt']);
  });
});

describe('illustrations', () => {
  it('has a credit, a unique physical WebP and a genuine subject for each local picture', () => {
    const dir = join(__dirname, '../public/photos');
    const names = photos.map(p => p.id + '.webp');
    expect(readdirSync(dir).sort()).toEqual(names.sort());
    expect(photos.length).toBeGreaterThan(120);
    const ids = photos.flatMap(p => p.events);
    expect(ids.length).toBeGreaterThan(180);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of photos) {
      expect(p.licence).toMatch(/^(Public domain|CC0|CC BY(-SA)? \d\.\d)$/);
      expect(p.file && p.artist && p.subject).toBeTruthy();
      expect(p.events.length, p.id).toBeGreaterThan(0);
      for (const id of p.events) expect(graph.index[id]?.future, id).toBe(false);
      const file = readFileSync(join(dir, p.id + '.webp'));
      expect(file.toString('ascii', 8, 12)).toBe('WEBP');
      expect(file.length).toBeLessThan(160_000);
    }
  });
});

describe('chronological columns', () => {
  for (const [width, height] of [[320, 540], [390, 668], [1366, 590], [1440, 740], [1920, 940], [2300, 1220]]) {
    it('keeps cards readable, ordered and reachable at ' + width + '×' + height, () => {
      const m = columnMetrics(height, width);
      const rows = rowCount(height);
      for (const list of [events, events.filter(e => e.landmark), events.filter(e => e.category === 'culture'), []]) {
        const { nodes, xOf, width: span, height: h } = columns(list, m, rows);
        expect(inTime(nodes).map(n => n.event.id)).toEqual(list.map(e => e.id));
        expect(m.titlePx).toBeGreaterThanOrEqual(14);
        expect(m.fits).toBe(h <= height);
        expect(columnDates(nodes, rows).length).toBe(Math.ceil(list.filter(e => !e.future).length / rows) + Math.ceil(list.filter(e => e.future).length / rows));
        const lastAt = new Map<number, number>();
        for (const n of nodes) {
          expect(n.x - m.cardW / 2).toBeGreaterThanOrEqual(lastAt.get(n.top) || 0);
          expect(n.x + m.cardW / 2).toBeLessThanOrEqual(span);
          expect(n.top + m.cardH).toBeLessThanOrEqual(h);
          expect(n.x > xOf(NOW + 1)).toBe(n.event.future);
          lastAt.set(n.top, n.x + m.cardW / 2);
        }
        if (list.length > rows) {
          expect(seek(nodes, list[0].id, 'later')).toBe(list[rows].id);
          expect(seek(nodes, list[0].id, 'down')).toBe(list[1].id);
        }
      }
    });
  }
});
