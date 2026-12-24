import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import App from '../src/App';
import { parse } from '../src/lib/url';
import { LEADS } from '../src/lib/leads';
import { projections } from '../src/lib/data';

/* Every page renders on the server — no window, no document — and says what it
   is. This is what the prerenderer relies on, checked without a build. */

const render = (path: string) => renderToString(React.createElement(App, { initialRoute: parse(path, '', '') }));

describe('server rendering', () => {
  it('renders every kind of page with its heading', () => {
    const cases = [
      ['/', 'The birth of AI'],
      ['/line/', 'How a machine that could not add'],
      ['/line/3/', 'The field is named'],
      ['/case/', 'The case as it stands'],
      ['/horizon/', 'The horizon'],
      ['/board/', 'Connections'],
      ['/card/chatgpt/', 'ChatGPT'],
      ['/leads/', 'Case files'],
      ['/lead/' + LEADS[0].id + '/', LEADS[0].title],
      ['/archive/', 'Timeline'],
      ['/archive/plates/', 'Timeline'],
      ['/files/', 'Every name on the board'],
      ['/glossary/', 'The words the board uses'],
      ['/person/alan-turing/', 'Alan Turing'],
      ['/org/openai/', 'OpenAI'],
      ['/term/rlhf/', 'RLHF'],
      ['/about/', 'About the board'],
      ['/start/', 'Board guide'],
      ['/latest/', 'Latest events'],
      ['/charts/', 'The record, counted.']
    ];
    cases.forEach(([path, text]) => {
      const html = render(path);
      expect(html.includes('<h1'), path).toBe(true);
      expect(html.includes(text), path + ' should contain ' + text).toBe(true);
    });
  });

  it('lists every card on the static board, as links to dossiers', () => {
    const html = render('/board/');
    expect((html.match(/href="\/card\//g) || []).length).toBeGreaterThan(150);
  });

  /* Content the server delivered is on the screen when the screen is. An
     `animation` in an inline style ships inside the HTML, so a page that was
     already painted would fade or rise in front of a reader who had been
     looking at it since the first frame. The rail and the summoned chip still
     animate — they are mounted by a gesture, not delivered. */
  it('delivers its pages still, with no mount animation in the HTML', () => {
    ['/archive/plates/', '/archive/mosaic/', '/horizon/', '/line/', '/case/', '/archive/', '/charts/', '/latest/', '/start/', '/'].forEach((path) => {
      expect(render(path), path + ' should carry no animation').not.toMatch(/animation:/);
    });
  });

  it('sends one responsive header with a menu on every viewport', () => {
    const html = render('/line/');
    expect(html.match(/data-chrome="header"/g)).toHaveLength(1);
    expect(html).toContain('primary-nav');
    expect(html).toContain('Open menu');
    expect(html).toContain('Search timeline');
    expect(html).toContain('Saved events');
  });

  /* The faces are this site's own. A stylesheet from a third party blocks the
     first paint of every page and reflows the text when it answers. */
  it('asks no third party for its type', () => {
    const shell = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    expect(shell).not.toContain('fonts.googleapis.com');
    expect(shell).not.toContain('fonts.gstatic.com');
    const css = readFileSync(join(__dirname, '..', 'src/styles/base.css'), 'utf8');
    expect(css).toContain('@font-face');
    expect(css).not.toContain('https://');
    // A font is fetched in CORS mode even from its own origin: without this the
    // preload misses and the file is downloaded a second time.
    const preloads = shell.match(/<link rel="preload"[^>]*>/g) || [];
    expect(preloads.length).toBe(2);
    preloads.forEach((p) => expect(p).toContain('crossorigin'));
  });

  it('delivers the wall, links to full event files, and locally hosted photos without JavaScript', () => {
    const html = render('/');
    expect(html.match(/href="\/card\//g)).toHaveLength(7);
    expect(html.match(/src="\/photos\//g)).toHaveLength(6);
    expect(html).toContain('The Turing Test');
    expect(html).toContain('Can machines think?');
    expect(html).toContain('Connection between The Turing Test and ELIZA');
    expect(html).not.toContain('upload.wikimedia.org');
  });

  /* A dossier is prerendered once and read in either mode, so it carries both
     readings and `data-mode` on <html> chooses. Two mutually exclusive
     sections used to share `id="road"`, which is only safe while one of them
     is missing from the document. */
  it('carries both readings of a dossier, each id once', () => {
    const shell = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    expect(shell).toContain("setAttribute('data-mode'");
    // The script must mirror readStored in src/lib/mode.ts, key and all.
    expect(shell).toContain('aiTimeline.mode.v1');

    const html = render('/card/chatgpt/');
    expect(html).toContain('class="mode-full"');
    expect(html).toContain('class="mode-brief"');
    const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
    expect(ids.filter((x) => ids.indexOf(x) !== ids.lastIndexOf(x))).toEqual([]);
    // The paragraph brief shows is rendered once, not once per reading.
    expect((html.match(/The model was GPT-3\.5/g) || []).length).toBe(1);
  });

  /* A page that names a card gives a way to it. The horizon in particular had
     no route from a scenario to its own dossier at all. */
  it('leaves no card named without a way to it', () => {
    const cards = (html: string) => new Set((html.match(/href="\/card\/([^"]+)\//g) || []));
    // Every scenario on the horizon and the events behind it.
    expect(cards(render('/horizon/')).size).toBeGreaterThan(20);
    // The historical records and the scenarios that draw on them.
    expect(cards(render('/case/')).size).toBeGreaterThan(20);
    // Every entry of a stretch of the line, not only its lead card.
    expect(cards(render('/line/16/')).size).toBeGreaterThan(5);
  });

  it('publishes the scenarios, their assumptions and the links back to events without JavaScript', () => {
    const outlook = render('/horizon/');
    const evidence = render('/case/');
    expect(outlook).not.toContain('data/events.json');
    expect(evidence).not.toContain('data/links.json');
    expect(outlook.match(/Evidence and assumptions/g)).toHaveLength(projections.length);
    for (const scenario of projections) {
      expect(outlook).toContain('/card/' + scenario.id + '/');
      expect(outlook).toContain('/board/?id=' + scenario.id);
      expect(evidence).toContain('/card/' + scenario.id + '/');
    }
  });

  it('says so when an address names nothing, without throwing', () => {
    expect(render('/card/no-such-card/')).toContain('No entry has the id');
    expect(render('/lead/no-such-lead/')).toContain('There is no lead');
    expect(render('/person/nobody/')).toContain('Nothing on file');
  });
});
