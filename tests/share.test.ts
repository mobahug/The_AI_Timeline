import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import {
  SHARE_H, SHARE_W, cardShare, creditLine, filterMatrix, fonts, leadShare, shareContext,
  siteChain, siteShare
} from '../scripts/share-images';
import type { ShareContext } from '../scripts/share-images';
import { buildGraph } from '../src/lib/data';
import { LEADS } from '../src/lib/leads';
import { CARD_PHOTO_FILTER } from '../src/lib/styles';

/* The share images are drawn at build time, by satori and sharp. These draw a
   few without the network — a context whose one picture comes from disk — and
   hold them to the shape a link preview asks for, and to a budget of 300KB so
   that no preview waits on a heavy image. */

const graph = buildGraph();
const fixture = readFileSync(join(__dirname, '..', 'public', 'apple-touch-icon.png'));
const offline = (pictured: boolean): ShareContext => ({
  graph,
  photoOf: (e) => pictured && !e.future ? {
    read: async () => fixture, subject: 'A fixture', drawing: false, credit: 'A. Photographer, CC BY-SA 4.0, via Wikimedia Commons'
  } : null
});

const shape = async (png: Buffer) => {
  const m = await sharp(png).metadata();
  return { width: m.width, height: m.height, format: m.format, palette: m.isPalette, small: png.length < 300 * 1024 };
};
const PREVIEW = { width: SHARE_W, height: SHARE_H, format: 'png', palette: true, small: true };

describe('share images', () => {
  it('uses the same local image and photographer credit as the board', async () => {
    const photo = shareContext().photoOf(graph.index['hilbert-s-23-problems']);
    if (!photo) throw new Error('Missing Hilbert image');
    expect(photo.subject).toBe("Hilbert's problems");
    expect(photo.credit).toBe('Unknown author, Public domain, via Wikimedia Commons');
    expect((await photo.read()).equals(readFileSync(join(__dirname, '../public/photos/hilbert-s-problems.webp')))).toBe(true);
    expect(photo.drawing).toBe(false);
  });

  it('preserves logos, and never gives a scenario a photograph', () => {
    const ctx = shareContext();
    expect(ctx.photoOf(graph.index.kaggle)?.drawing).toBe(true);
    graph.all.filter(e => e.future).forEach(e => expect(ctx.photoOf(e)).toBe(null));
  });

  it('keeps the licence when shortening the photographer credit', () => {
    const many = creditLine({ artist: 'User:Verdy p, User:-xfi-, User:Paddu, User:Nightstallion, User:Funakoshi, User:Jeltz', licence: 'Public domain' });
    expect(many).toBe('User:Verdy p, User:-xfi-, User:Paddu, …, Public domain, via Wikimedia Commons');
  });

  /* satori keeps one face per name, weight and style. Given the latin and the
     latin-extended subsets under one name it dropped the second, and drew the
     ő of Erdős as an empty box. */
  it('gives every face its own name, weight and style, so no subset is dropped', async () => {
    const faces = await fonts();
    const keys = faces.map((f) => f.name + ' ' + f.weight + ' ' + f.style);
    expect(new Set(keys).size).toBe(keys.length);
    expect(faces.some((f) => f.name.startsWith('Instrument Serif') && f.name.includes('latin-ext'))).toBe(true);
  });

  it('makes the board’s print of a photograph as a browser does', () => {
    // grayscale(1) gives every channel the same luminance.
    const grey = filterMatrix('grayscale(1)').matrix;
    expect(grey[0]).toEqual(grey[1]);
    expect(grey[1]).toEqual(grey[2]);
    // Contrast pivots on mid-grey, and a percentage is a fraction.
    const c = filterMatrix('contrast(150%)');
    expect(c.matrix[0][0] * 127.5 + c.offset[0]).toBeCloseTo(127.5);
    expect(c).toEqual(filterMatrix('contrast(1.5)'));
    // The board's own filter is read; one it cannot read stops the build.
    expect(() => filterMatrix(CARD_PHOTO_FILTER)).not.toThrow();
    expect(() => filterMatrix('blur(2px)')).toThrow();
    expect(() => filterMatrix('hue-rotate(90deg)')).toThrow();
  });

  it('draws a card with no picture as type, at the size a preview asks for', async () => {
    const made = await cardShare(graph.index['turing-asks-the-question'], offline(false));
    expect(await shape(made.png)).toEqual(PREVIEW);
    expect(made.pictured).toBe(false);
    expect(made.alt).toBe('A card pinned to The AI Timeline’s board: 1950, Turing asks the question — Research.');
  });

  it('frames a card’s picture, and identifies the subject and source', async () => {
    const made = await cardShare(graph.index['turing-asks-the-question'], offline(true));
    expect(await shape(made.png)).toEqual(PREVIEW);
    expect(made.pictured).toBe(true);
    expect(made.alt).toContain('Pictured is A fixture. Credit to A. Photographer, CC BY-SA 4.0, via Wikimedia Commons.');
  });

  it('draws a scenario on manila, with its confidence and never a photograph', async () => {
    const e = graph.all.find((x) => x.future && x.confidence);
    if (!e || !e.confidence) throw new Error('no scenario with a confidence on the board');
    const made = await cardShare(e, offline(true));
    expect(made.pictured).toBe(false);
    expect(made.alt).toContain('A manila scenario card');
    expect(made.alt).toContain('a scenario, ' + e.confidence.toLowerCase());
  });

  it('draws a lead with its question and three of its rungs', async () => {
    const lead = LEADS[0];
    const made = await leadShare(lead, offline(false));
    expect(await shape(made.png)).toEqual(PREVIEW);
    expect(made.alt).toContain(lead.question);
    expect(made.alt).toContain('3 of its ' + lead.rungs.length + ' rungs');
  });

  /* The site's own image draws three cards on two strings. They are strings
     the board has — record to record to scenario — not ones drawn for show,
     and what the image counts is what the board holds. */
  it('strings the site’s three cards with strings the board has, and counts what it holds', async () => {
    const ctx = offline(true);
    const chain = siteChain(ctx);
    if (!chain) throw new Error('no chain from the record to a scenario');
    const [a, b, c] = chain;
    expect([a.future, b.future, c.future]).toEqual([false, false, true]);
    expect(graph.edges.some((l) => l.from === a.id && l.to === b.id)).toBe(true);
    expect(graph.edges.some((l) => l.from === b.id && l.to === c.id)).toBe(true);

    const made = await siteShare(ctx);
    expect(await shape(made.png)).toEqual(PREVIEW);
    expect(made.alt).toContain(graph.all.length + ' entries, ' + graph.edges.length + ' strings, '
      + graph.edges.filter((l) => l.noted).length + ' case notes');
  });

  /* The prerenderer writes each page's image, size and alt into these tags;
     a tag missing from the shell would leave every page without it. */
  it('leaves the prerenderer a tag for every part of the share image', () => {
    const shell = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    ['og:image', 'og:image:width', 'og:image:height', 'og:image:alt'].forEach((p) => {
      expect(shell).toMatch(new RegExp('<meta property="' + p + '" content="[^"]*" />'));
    });
    expect(shell).toMatch(/<meta name="twitter:image:alt" content="[^"]*" \/>/);
    expect(shell).toContain('content="' + SHARE_W + '"');
    expect(shell).toContain('content="' + SHARE_H + '"');
  });
});
