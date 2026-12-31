import { describe, expect, it } from 'vitest';
import { bodyOf, coveredBy, keptQuotes, lostQuotes, plain, quotesSection, waiting } from '../scripts/desk';
import { newsNaming, ranked, sameStory, storiesOf } from '../src/lib/news';
import type { Headline } from '../src/lib/news';
import type { Entity, EventRaw, Prediction, Watch } from '../src/lib/types';

const at = (publisher: string, title: string, hours = 0): Headline => ({
  publisher, title, url: 'https://example.com/' + encodeURIComponent(publisher + title), published: new Date(Date.parse('2026-12-30T12:00:00Z') - hours * 3600_000).toISOString()
});
const slur = at('The Guardian', 'Meta AI chief apologizes for saying AI is superior to ‘stupid’ humans, using slur');
const same = at('BBC', "Meta AI boss apologises for using slur and calling humans 'stupid' in leaked audio", 4);
const agents = at('TechCrunch', 'Inside Anthropic, AI agents run the show and humans try to catch up', 5);
const cheat = at('BBC', "Anthropic's internal AI agents could cheat safety controls, report says", 6);

describe('grouping headlines into stories', () => {
  it('joins reports of one event across spellings, and not two that share a subject', () => {
    expect(sameStory(slur.title, same.title)).toBe(true);
    expect(sameStory(agents.title, cheat.title)).toBe(false);
    expect(sameStory('Google says AI model is new', 'Google says its new AI model is here')).toBe(false);
    expect(storiesOf([slur, same, agents, cheat])).toEqual([[slur, same], [agents], [cheat]]);
  });

  it('keeps one report a publisher, and none from days apart', () => {
    const again = { ...same, url: same.url + '/2', published: slur.published };
    expect(storiesOf([slur, again, same])).toEqual([[slur, again]]);
    expect(storiesOf([slur, at('BBC', same.title, 100)])).toHaveLength(2);
  });

  it('puts what several publishers report first', () => {
    expect(ranked([[agents], [slur, same], [cheat]])).toEqual([[slur, same], [agents], [cheat]]);
  });

  it('finds the names on file, and not a short name that means someone else', () => {
    const org = (id: string, label: string, aka: string[]) => ({ kind: 'org', id, label, aka }) as unknown as Entity;
    expect(newsNaming([[slur, same], [agents]], [org('anthropic', 'Anthropic', ["Anthropic's"])])).toEqual([[agents]]);
    const fund = [at('BBC', 'Apollo raises a fund for AI data centres')];
    expect(newsNaming([fund], [org('apollo-research', 'Apollo Research', ['Apollo'])])).toEqual([]);
  });
});

describe('the to-do list', () => {
  const card = (over: Partial<EventRaw>) => ({ id: 'a-card', year: 2026, category: 'power', title: 'A card', summary: '', ...over }) as EventRaw;

  it('knows a story the record already covers', () => {
    const covered = card({ date: '2026-12-29', sources: [{ title: same.title }] as EventRaw['sources'] });
    expect(coveredBy([slur, same], [covered])).toBe(covered);
    expect(coveredBy([slur, same], [{ ...covered, date: '2026-10-01' }])).toBeUndefined();
    expect(coveredBy([agents], [covered])).toBeUndefined();
  });

  it('lists only what is over, due or widely reported', () => {
    const watch = [{ id: 'gone', date: '2026-12', what: '', event: 'a', evidence: '' }, { id: 'now', date: '2027-01', what: '', event: 'a', evidence: '' }] as Watch[];
    const predictions = [{ id: 'due', verdict: 'open', by: 2026 }, { id: 'scored', verdict: 'kept', by: 2026 }, { id: 'later', verdict: 'open', by: 2027 }] as Prediction[];
    const events = [card({ id: 'old', confidence: 'Likely' }), card({ id: 'open', year: 2027, confidence: 'Likely' }), card({})];
    const w = waiting('2027-01-02', [[slur, same], [agents]], events, watch, predictions);
    expect(w.stories).toEqual([[slur, same]]);
    expect(w.watch.map((x) => x.id)).toEqual(['gone']);
    expect(w.predictions.map((p) => p.id)).toEqual(['due']);
    expect(w.scenarios.map((e) => e.id)).toEqual(['old']);
  });

  it('lets nothing a publisher writes act on GitHub', () => {
    const text = plain('Ping @owner, see #12 [here](https://x.test) <img> `code`');
    expect(text).not.toMatch(/@owner|(^|[^\\])[#[\]()<>`]/);
  });

  it('takes missing quotes from the check, leaves unread pages out, and keeps them until the next one', () => {
    const lost = lostQuotes('Reading 3 pages…\n\nsome-card\n  ✓  BBC: fine\n  ✗  Reuters: gone\n       not on the page\n  ?  CNBC — page unread: HTTP 403\n\n3 quotes: 1 found, 1 not found.');
    expect(lost).toEqual([{ id: 'some-card', line: 'Reuters: gone' }]);
    const none = { stories: [], watch: [], predictions: [], scenarios: [] };
    const body = bodyOf(none, quotesSection(lost));
    expect(body).toContain('some-card');
    expect(bodyOf(none, keptQuotes(body))).toBe(body);
    expect(bodyOf(none, '')).toBe('');
  });
});
