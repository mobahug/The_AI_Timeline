import { describe, it, expect } from 'vitest';
import { VIEWS, VIEW_IDS, TABS, SITEMAP_VIEWS, RETIRED, tabOf, viewById } from '../src/lib/views';
import { hrefFor, parse, resolve } from '../src/lib/url';
import { clip, metaFor } from '../src/lib/meta';
import { FIRST, NOW, LAST, buildGraph, yearFraction, yearAtFraction, TICKS, forwardLedger } from '../src/lib/data';
import { ink, micro, button, badge, shell, headline } from '../src/lib/styles';
import type { HeadlineSize, Size } from '../src/lib/styles';
import type { Route, ViewId } from '../src/lib/types';

const graph = buildGraph(null as unknown as undefined);

describe('the view registry is the one list of pages', () => {
  it('has unique ids, unique paths and six doors', () => {
    expect(new Set(VIEWS.map((v) => v.id)).size).toBe(VIEWS.length);
    expect(new Set(VIEWS.map((v) => v.path)).size).toBe(VIEWS.length);
    expect(TABS.map((v) => v.id)).toEqual(['line', 'board', 'leads', 'charts', 'archive', 'files']);
  });

  /* A reader who does not know the board's vocabulary is told what each
     page is in plain words: the doors' tooltips, the phone menu's second line. */
  it('says in plain words what every page in the menu is', () => {
    [...TABS.map((v) => v.id), 'start', 'latest', 'about'].forEach((id) => {
      const hint = viewById[id as ViewId].hint;
      expect(hint, id).toBeTruthy();
      expect((hint as string).length, id).toBeLessThanOrEqual(52);
    });
  });

  it('files every child under a tab that exists', () => {
    VIEWS.filter((v) => v.parent).forEach((v) => expect(viewById[v.parent as ViewId].tab, v.id).toBe(true));
    expect(tabOf('finding')).toBe('line');
    expect(tabOf('card')).toBe('board');
    expect(tabOf('plates')).toBe('archive');
    expect(tabOf('board')).toBe('board');
    expect(tabOf('lead')).toBe('leads');
    expect(tabOf('term')).toBe('files');
  });

  it('gives every sitemap view a title and a description', () => {
    SITEMAP_VIEWS.forEach((id) => {
      expect(viewById[id].title, id).toBeTruthy();
      expect(viewById[id].description, id).toBeTruthy();
    });
  });

  it('retires names to views that exist', () => {
    Object.values(RETIRED).forEach((id) => expect(VIEW_IDS.has(id)).toBe(true));
  });
});

describe('routes round-trip through the URL', () => {
  it('writes a page as a path and a refinement as a query', () => {
    expect(hrefFor({ view: 'landing', category: 'all', query: '' })).toBe('/');
    expect(hrefFor({ view: 'card', id: 'alexnet' })).toBe('/card/alexnet/');
    expect(hrefFor({ view: 'finding', finding: '3' })).toBe('/line/3/');
    expect(hrefFor({ view: 'lead', id: 'games-fall' })).toBe('/lead/games-fall/');
    expect(hrefFor({ view: 'term', id: 'rlhf', hash: 'cards' })).toBe('/term/rlhf/#cards');
    expect(hrefFor({ view: 'board', clue: { from: 'a', to: 'b' }, id: 'ignored' })).toBe('/board/?clue=a%3Eb');
    expect(hrefFor({ view: 'board', lead: 'games-fall', rung: 2 })).toBe('/board/?lead=games-fall&rung=2');
    expect(hrefFor({ view: 'archive', category: 'power', query: 'x' })).toBe('/archive/?cat=power&q=x');
    expect(hrefFor({ view: 'plates' })).toBe('/archive/plates/');
  });

  it('reads every path it writes', () => {
    const routes: (Pick<Route, 'view'> & Partial<Route>)[] = [
      { view: 'landing' }, { view: 'card', id: 'alexnet' }, { view: 'finding', finding: '3' },
      { view: 'lead', id: 'games-fall' }, { view: 'person', id: 'alan-turing' }, { view: 'plates' },
      { view: 'board', id: 'gpt-3' }, { view: 'board', clue: { from: 'a', to: 'b' } },
      { view: 'board', lead: 'games-fall', rung: 2 }, { view: 'glossary', category: 'power', query: 'q' }
    ];
    routes.forEach((r) => {
      const url = new URL(hrefFor(r), 'https://x.test');
      const back = parse(url.pathname, url.search, url.hash);
      Object.keys(r).forEach((k) => expect(back[k as keyof Route], k + ' of ' + url.href).toEqual(r[k as keyof Route]));
    });
  });

  it('keeps an address that names no page, so the front page can say what missed', () => {
    const r = parse('/chatgpt-launch/');
    expect(r).toMatchObject({ view: 'landing', missing: 'chatgpt-launch' });
    expect(r.legacy).toBeUndefined();
    expect(metaFor(r, graph).title.startsWith('Nothing filed here')).toBe(true);
  });

  it('still lands the old ?view= addresses, and marks them for rewriting', () => {
    expect(parse('/', '?view=card&id=alexnet')).toMatchObject({ view: 'card', id: 'alexnet', legacy: true });
    expect(parse('/', '?view=finding&f=3')).toMatchObject({ view: 'finding', finding: '3', legacy: true });
    expect(parse('/', '?view=board&clue=a%3Eb')).toMatchObject({ view: 'board', clue: { from: 'a', to: 'b' } });
    expect(parse('/', '?view=index')).toMatchObject({ view: 'archive' });
    expect(parse('/', '?view=nonsense')).toMatchObject({ view: 'landing' });
    // An address that names no page is no longer rewritten: the front page says what missed.
    expect(parse('/no/such/page/', '')).toMatchObject({ view: 'landing', missing: 'no/such/page' });
  });

  it('carries a mode from the address without keeping it in the route', () => {
    expect(parse('/board/', '?mode=full').mode).toBe('full');
    expect(parse('/board/', '?mode=x').mode).toBeUndefined();
  });

  it('starts a new view from a clean slate but carries the filter', () => {
    const prev = { view: 'board', id: 'alexnet', clue: null, finding: null, category: 'power', query: 'x' } as Route;
    expect(resolve(prev, { view: 'line' })).toMatchObject({ view: 'line', id: null, clue: null, finding: null, category: 'power', query: 'x' });
    expect(resolve(prev, { view: 'card', id: 'gpt-3' })).toMatchObject({ view: 'card', id: 'gpt-3', clue: null });
    expect(resolve(prev, { query: 'y' })).toMatchObject({ view: 'board', id: 'alexnet', query: 'y' });
  });
});

describe('page meta derives from the route', () => {
  it('names a card by its year and title', () => {
    const e = graph.all[0];
    expect(metaFor({ view: 'card', id: e.id } as Route, graph).title).toBe(e.year + ' · ' + e.title + ' · The AI Timeline');
  });

  it('identifies scenarios even if a search result only shows a snippet', () => {
    for (const e of graph.all.filter(e => e.future)) {
      const meta = metaFor({ view: 'card', id: e.id } as Route, graph);
      expect(meta.title).toContain(e.year + ' scenario');
      expect(meta.description).toContain('scenario (' + e.confidence?.toLowerCase() + ')');
    }
  });

  it('spells out a clue as A claim B', () => {
    const l = graph.edges[0];
    const m = metaFor({ view: 'board', clue: { from: l.from, to: l.to } } as Route, graph);
    expect(m.description.startsWith(graph.index[l.from].title + ' ' + l.claim + ' ' + graph.index[l.to].title + '.')).toBe(true);
  });

  it('never types a year the data does not carry', () => {
    const m = metaFor({ view: 'landing' } as Route, graph);
    expect(m.title).toContain(String(FIRST));
    expect(m.title).toContain(String(LAST));
  });

  it('keeps every card description short enough for a search result', () => {
    graph.all.forEach((e) => {
      expect(metaFor({ view: 'card', id: e.id } as Route, graph).description.length, e.id).toBeLessThanOrEqual(160);
    });
  });

  it('cuts a long description at a sentence, else at a word', () => {
    const sentence = 'A'.repeat(100) + '. ' + 'b'.repeat(100);
    expect(clip(sentence)).toBe('A'.repeat(100) + '.');
    const words = Array.from({ length: 40 }, () => 'word').join(' ');
    const cut = clip(words);
    expect(cut.endsWith('word…')).toBe(true);
    expect(cut.length).toBeLessThanOrEqual(160);
    expect(clip('short')).toBe('short');
  });

  it('falls back to the registry for a titled view and to the site for the rest', () => {
    expect(metaFor({ view: 'archive' } as Route, graph).title).toBe('AI events by year · The AI Timeline');
    expect(metaFor({ view: 'landing' } as Route, graph).title).toContain('The AI Timeline');
  });
});

describe('the time axis', () => {
  it('runs from FIRST to LAST, monotonically', () => {
    expect(yearFraction(FIRST)).toBe(0);
    expect(yearFraction(LAST)).toBe(1);
    let prev = -1;
    for (let y = FIRST; y <= LAST; y++) {
      const f = yearFraction(y);
      expect(f).toBeGreaterThanOrEqual(prev);
      prev = f;
    }
  });

  it('gives the last fifteen years more room than the first ninety', () => {
    expect(yearFraction(LAST) - yearFraction(NOW - 15)).toBeGreaterThan(yearFraction(FIRST + 90) - yearFraction(FIRST));
  });

  it('inverts on every tick', () => {
    TICKS.forEach((y) => expect(yearAtFraction(yearFraction(y))).toBe(y));
  });
});

describe('the forward ledger', () => {
  it('counts every scenario once and never more argued than total', () => {
    const f = forwardLedger(graph);
    expect(f.total).toBe(graph.all.filter((e) => e.future).length);
    expect(f.argued).toBeLessThanOrEqual(f.total);
    expect(f.crossing + f.internal).toBe(f.landing);
  });
});

describe('the style helpers hold the contrast floor', () => {
  it('never writes an ink step below 0.5 on the ground', () => {
    [1, 2, 3, 4, 5].forEach((s) => {
      const a = Number((ink(s).match(/,([\d.]+)\)$/) as RegExpMatchArray)[1]);
      expect(a).toBeGreaterThanOrEqual(0.5);
    });
    expect(micro(5).color).toBe(ink(5));
    expect(micro(0.7).color).toBe('rgba(243,240,234,0.7)');
  });

  it('gives buttons three tones and four sizes, and no caller needs its own padding', () => {
    expect(button('loud').color).not.toBe(button('quiet').color);
    expect(button('dim').color).toBe(ink(5));
    expect(button('quiet', 'sm').padding).not.toBe(button('quiet', 'lg').padding);
    expect(button('quiet', 'nonsense' as unknown as Size).padding).toBe(button('quiet', 'md').padding);
  });

  it('draws the scenario badge dashed, like every manila element', () => {
    expect(badge().border).toContain('dashed');
  });

  it('has three page widths and three headline scales', () => {
    expect(shell('read').maxWidth as number).toBeLessThan(shell('route').maxWidth as number);
    expect(shell('route').maxWidth as number).toBeLessThan(shell('wide').maxWidth as number);
    (['page', 'panel', 'row'] as HeadlineSize[]).forEach((k) => expect(headline(k).title.font).toContain('Instrument Serif'));
  });
});
