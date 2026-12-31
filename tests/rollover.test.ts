import { describe, expect, it, vi } from 'vitest';

/* The record turns a year while scenarios set in that year are still open. This
   reads the board as it stands then: `now` is the first year a scenario names, a
   record card of that year is in, and its scenarios are still scenarios. */
const { YEAR } = await vi.hoisted(async () => {
  const { readFileSync } = await import('node:fs');
  const cards = JSON.parse(readFileSync('data/events.json', 'utf8')) as { year: number; confidence?: string }[];
  return { YEAR: Math.min(...cards.filter((e) => e.confidence).map((e) => e.year)) };
});

vi.mock('../data/threads.json', async (original) => {
  const real = await original<{ default: { span: Record<string, unknown> } }>();
  const turned = { ...real.default, span: { ...real.default.span, now: YEAR, asOf: YEAR + '-01-15' } };
  return { ...real, ...turned, default: turned };
});

// The setup file has already read the record as it is; read it again, turned.
vi.resetModules();
const { AHEAD, HORIZONS, NOW, buildGraph, byWhen, horizonLedger, projections } = await import('../src/lib/data');
const { chapterFor, chapters } = await import('../src/lib/chapters');
const { FINDINGS, OPEN, findingOf } = await import('../src/lib/spine');

const graph = buildGraph({ nodes: [{
  id: 'a-card-of-january', year: YEAR, date: YEAR + '-01-10', category: 'power', title: 'A card of January', summary: 'On the record.'
}], edges: [{ from: 'attention-is-all-you-need', to: 'a-card-of-january', claim: 'test claim' }] });
const january = graph.all.find((e) => e.id === 'a-card-of-january')!;
const named = graph.all.filter((e) => e.future && e.year === YEAR);

describe('the year after a scenario named it', () => {
  it('still has scenarios of the present year to test with', () => {
    expect(NOW).toBe(YEAR);
    expect(named.length).toBeGreaterThan(0);
  });

  it('keeps the record on the record and the scenarios ahead', () => {
    expect(january.future).toBe(false);
    expect(graph.all.filter((e) => e.future).length).toBe(projections.length);
  });

  it('puts the scenarios of a year after its record', () => {
    const order = graph.all.filter((e) => e.year === YEAR).sort(byWhen);
    const first = order.findIndex((e) => e.future);
    expect(order.slice(first).every((e) => e.future)).toBe(true);
    expect(order.slice(0, first)).toContain(january);
  });

  it('files the record under the last era and finding, and scenarios under neither', () => {
    expect(chapterFor(january)).toBe(chapters[chapters.length - 1]);
    expect(findingOf(january)).toBe(FINDINGS[FINDINGS.length - 2]);
    named.forEach((e) => {
      expect(chapterFor(e), e.id).toBeUndefined();
      expect(findingOf(e), e.id).toBe(OPEN);
    });
  });

  it('loses no scenario from the horizons', () => {
    expect(AHEAD).toBe(YEAR);
    expect(HORIZONS[0].from).toBe(YEAR);
    const near = horizonLedger(graph, HORIZONS[0]).strands.map((s) => s.event.id);
    named.forEach((e) => expect(near).toContain(e.id));
  });
});
