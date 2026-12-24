// The share images: what a link to this site shows when it is pasted into a
// chat or a feed. One 1200×630 PNG for every card (og/card/<id>.png) and every
// lead (og/lead/<id>.png), and one for every other page (og.png), drawn at
// build time in the board's own materials — the dark wall, a paper card (manila
// with a dashed edge for a scenario), the year in Plex Mono, the title in
// Instrument Serif, a pin in the category's colour, the strings that leave it,
// and the card's photograph, credited, where it is a file on Wikimedia Commons.
//
// satori lays each image out from the site's own style tokens and turns every
// word into outlines, so no face has to be installed on the machine that
// builds. Sharp reads the same local, credited photos the board uses.
import photos from '../data/photos.json';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CSSProperties, ReactNode } from 'react';
import satori from 'satori';
import type { Font } from 'satori';
import sharp from 'sharp';
import { decompress } from 'wawoff2';
import { firstCase, nameOf } from '../src/lib/chapters';
import { THREADS, accent, buildGraph, catHue, catLabel, fade, stringsOf } from '../src/lib/data';
import { LEADS, buildLead } from '../src/lib/leads';
import { tiltOf } from '../src/lib/layout';
import { BOARD_GROUND, CARD_PHOTO_FILTER, INK, MANILA, MONO, PAPER, SERIF, ink, paperInk } from '../src/lib/styles';
import type { Event, Graph, LeadHead } from '../src/lib/types';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export const SHARE_W = 1200;
export const SHARE_H = 630;

/** A share image as a page names it: its address under the site's base, and
 *  what the image shows, for a reader who cannot see it. */
export interface ShareImage { path: string; alt: string }
/** An image as drawn: the PNG, and what it shows. */
export interface Drawn { png: Buffer; alt: string }
export interface ShareImages { cards: Map<string, ShareImage>; leads: Map<string, ShareImage>; site: ShareImage }

interface Picture { bytes: Buffer; drawing: boolean; credit: string }
interface Photo extends Omit<Picture, 'bytes'> { subject: string; read: () => Promise<Buffer> }

export interface ShareContext {
  graph: Graph;
  photoOf: (e: Event) => Photo | null;
}

/* ─── The faces ─────────────────────────────────────────────────────────────
   Unpacked once from the WOFF2 files the site serves: satori reads TrueType,
   OpenType and WOFF, not WOFF2. Latin and latin-extended subsets of each, as on
   the site. satori keeps one face per name, weight and style, so the extended
   subset goes in under a name of its own; a glyph the first face lacks is then
   taken from the face that has it, and Erdős and Čapek are set whole. The
   names are the ones SERIF and MONO ask for first. */
let faces: Promise<Font[]> | null = null;
export function fonts(): Promise<Font[]> {
  const face = async (name: string, file: string, weight: 400 | 500 | 700, style: 'normal' | 'italic', subsets = ['latin', 'latin-ext']): Promise<Font[]> =>
    Promise.all(subsets.map(async (subset) => ({
      name: subset === 'latin' ? name : name + ' (' + subset + ')', weight, style,
      data: Buffer.from(await decompress(await readFile(join(root, 'public', 'fonts', file + '-' + subset + '.woff2'))))
    })));
  if (!faces) {
    faces = Promise.all([
      face('Instrument Serif', 'instrument-serif-400', 400, 'normal'),
      face('Instrument Serif', 'instrument-serif-400-italic', 400, 'italic'),
      face('IBM Plex Mono', 'plex-mono-400', 400, 'normal'),
      face('IBM Plex Mono', 'plex-mono-500', 500, 'normal'),
      face('Barlow Condensed', 'barlow-condensed-700', 700, 'normal', ['latin']),
      face('Special Elite', 'special-elite-400', 400, 'normal', ['latin'])
    ]).then((sets) => sets.flat());
  }
  return faces;
}

export interface Credit { artist: string; licence: string }

/** A credit as one line, in the form Commons itself suggests: author, licence,
 *  via Wikimedia Commons. An author can be a list of every uploader, or a
 *  panel of thirty with their affiliations; past 48 characters it is cut at a
 *  comma, or failing that at a word, and marked, so the licence is never what
 *  a card's caption runs out of room for. The file's page has the rest. */
export function creditLine(credit: Credit): string {
  let artist = credit.artist;
  if (artist.length > 48) {
    const head = artist.slice(0, 48);
    const comma = head.lastIndexOf(',');
    const cut = comma > 16 ? comma + 1 : head.lastIndexOf(' ');
    artist = head.slice(0, cut > 0 ? cut : 48).trimEnd() + ' …';
  }
  return (artist ? artist + ', ' : '') + credit.licence + ', via Wikimedia Commons';
}

// Resolve by event id. Two different photographs can have the same subject.
export function shareContext(): ShareContext {
  const index = new Map<string, Photo>();
  for (const photo of photos) {
    if (!photo.licence || !photo.artist) throw new Error('Missing credit for ' + photo.id);
    let bytes: Promise<Buffer> | undefined;
    const entry = {
      subject: photo.subject, drawing: /\.svg$/i.test(photo.file), credit: creditLine(photo),
      read: () => bytes ??= readFile(join(root, 'public', 'photos', photo.id + '.webp'))
    };
    for (const id of photo.events) index.set(id, entry);
  }
  return { graph: buildGraph(), photoOf: e => e.future ? null : index.get(e.id) ?? null };
}

const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 };

/** A CSS filter list as one affine map on 0–255 sRGB values: `matrix` mixes the
 *  channels, `offset` is added after. The matrices are the Filter Effects
 *  specification's, applied in order as a browser applies them. A function it
 *  cannot read, or has no equivalent for, stops the build rather than being
 *  left out of the print without a word. */
export function filterMatrix(css: string): { matrix: number[][]; offset: number[] } {
  let matrix = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  let offset = [0, 0, 0];
  const mix = (f: number[][]) => {
    matrix = f.map((row) => [0, 1, 2].map((j) => row.reduce((sum, x, k) => sum + x * matrix[k][j], 0)));
    offset = f.map((row) => row.reduce((sum, x, k) => sum + x * offset[k], 0));
  };
  const scale = (slope: number, intercept: number) => {
    matrix = matrix.map((row) => row.map((x) => x * slope));
    offset = offset.map((x) => x * slope + intercept * 255);
  };
  for (const call of css.trim().split(/\)\s*/).filter(Boolean)) {
    const m = call.match(/^([a-z]+)\(\s*([\d.]+)(%?)\s*$/);
    if (!m) throw new Error('share images: cannot read the filter ' + call + ')');
    const [, fn, num, pct] = m;
    const a = Number(num) / (pct ? 100 : 1);
    const r = 1 - a;
    if (fn === 'grayscale') mix([
      [0.2126 + 0.7874 * r, 0.7152 - 0.7152 * r, 0.0722 - 0.0722 * r],
      [0.2126 - 0.2126 * r, 0.7152 + 0.2848 * r, 0.0722 - 0.0722 * r],
      [0.2126 - 0.2126 * r, 0.7152 - 0.7152 * r, 0.0722 + 0.9278 * r]]);
    else if (fn === 'sepia') mix([
      [0.393 + 0.607 * r, 0.769 - 0.769 * r, 0.189 - 0.189 * r],
      [0.349 - 0.349 * r, 0.686 + 0.314 * r, 0.168 - 0.168 * r],
      [0.272 - 0.272 * r, 0.534 - 0.534 * r, 0.131 + 0.869 * r]]);
    else if (fn === 'saturate') mix([
      [0.213 + 0.787 * a, 0.715 - 0.715 * a, 0.072 - 0.072 * a],
      [0.213 - 0.213 * a, 0.715 + 0.285 * a, 0.072 - 0.072 * a],
      [0.213 - 0.213 * a, 0.715 - 0.715 * a, 0.072 + 0.928 * a]]);
    else if (fn === 'contrast') scale(a, 0.5 - 0.5 * a);
    else if (fn === 'brightness') scale(a, 0);
    else throw new Error('share images: no equivalent here for the filter ' + fn + '()');
  }
  return { matrix, offset };
}

/* The print a board card makes of its photograph — CARD_PHOTO_FILTER, the same
   token the board's CSS uses — worked by sharp on the photograph alone. Given
   to satori as a CSS filter it becomes an SVG filter over the whole image,
   which nearly doubled the time to rasterise a card. */
type Row = [number, number, number, number];
function printStyle(filter: string) {
  const { matrix, offset } = filterMatrix(filter);
  const channel = (row: number[]): Row => [row[0], row[1], row[2], 0];
  const rgba: [Row, Row, Row, Row] = [channel(matrix[0]), channel(matrix[1]), channel(matrix[2]), [0, 0, 0, 1]];
  return { rgba, offset: [...offset, 0] };
}
const CARD_PRINT = printStyle(CARD_PHOTO_FILTER);
const COVER_PRINT = printStyle('grayscale(1) contrast(1.12) sepia(0.19)');

/** A picture cut to a frame, as a data URI satori can embed. A photograph fills
 *  the frame, cropped where sharp finds the most to look at — a face, usually. A
 *  drawing or a cut-out is shown whole and inset on the card's own paper, as a
 *  print of it would be: cropping a logo to fill a square cuts its name off. */
async function framed(pic: Picture, w: number, h: number, style = CARD_PRINT): Promise<string> {
  // Decoded first to 8-bit RGBA, whatever it came as — greyscale, a palette,
  // a GIF's first frame — so the print's matrix always has four bands to mix.
  const { data, info } = await sharp(pic.bytes).autoOrient().toColourspace('srgb').ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const raw = { raw: { width: info.width, height: info.height, channels: 4 as const } };
  const { isOpaque } = await sharp(data, raw).stats();
  const inset = Math.round(Math.min(w, h) * 0.08);
  const img = sharp(data, raw).recomb(style.rgba).linear([1, 1, 1, 1], style.offset);
  const out = pic.drawing || !isOpaque
    ? img.resize(w - 2 * inset, h - 2 * inset, { fit: 'contain', background: CLEAR })
      .extend({ top: inset, bottom: inset, left: inset, right: inset, background: CLEAR })
    : img.resize(w, h, { fit: 'cover', position: style === COVER_PRINT ? 'centre' : 'attention' });
  return 'data:image/png;base64,' + (await out.png({ compressionLevel: 1 }).toBuffer()).toString('base64');
}

async function photoFor(e: Event, ctx: ShareContext, w: number, h: number, style = CARD_PRINT) {
  const pic = ctx.photoOf(e);
  if (!pic) return null;
  const uri = await framed({ ...pic, bytes: await pic.read() }, w, h, style);
  return { uri, subject: pic.subject, credit: pic.credit };
}

/* ─── Drawing ───────────────────────────────────────────────────────────────
   Every size below is the board's own, scaled up: the board draws a pin 10px
   across, a year at 8.5px and a category at 7.5px on a card about 130px wide;
   here the card is 1040px wide and read at about a third of its size. */

/** The scenario mark's ink, as the board sets it on manila. */
const SCENARIO_INK = 'oklch(0.45 0.16 25)';
const CARD_INK = '#17161a';
const LANE = SHARE_H / THREADS.length;

/** How `text` sets in `style` across `width`, measured by satori itself with
 *  the shaping and the line breaks the image will get: how tall it is, and how
 *  wide its widest word. A word wider than the measure is not broken; it runs
 *  out of the box, and the box does not grow to say so. */
async function measure(text: string, style: CSSProperties, width: number): Promise<{ height: number; widest: number }> {
  const words = text.split(/\s+/).filter(Boolean);
  let height = Infinity;
  let widest = 0;
  await satori(
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
      <div key="block" style={{ ...style, width }}>{text}</div>
      {words.map((w, i) => <div key={'word' + i} style={style}>{w}</div>)}
    </div>,
    {
      width: 4000, fonts: await fonts(),
      onNodeDetected: (node) => {
        if (node.key === 'block') height = node.height;
        else if (typeof node.key === 'string' && node.key.startsWith('word')) widest = Math.max(widest, node.width);
      }
    }
  );
  return { height, widest };
}

/** A block of text fitted to its box: the largest of `sizes` at which it stays
 *  within `height` across `width`, every word whole — so a title is never cut
 *  off, and never set smaller than it has to be — and then the narrowest
 *  measure, down to three-fifths of the box, that keeps it to as many lines.
 *  That is what text-wrap: balance does for the site's headlines in the
 *  browser; it is done here by measuring because satori draws balanced text
 *  with other line breaks than the ones it lays out, and cuts the last line. */
interface Fitted { size: number; width: number; fits: boolean }
async function fit(text: string, style: (size: number) => CSSProperties, width: number, height: number, sizes: number[]): Promise<Fitted> {
  let size = sizes[0];
  let m = { height: Infinity, widest: Infinity };
  for (const s of sizes) {
    size = s;
    m = await measure(text, style(s), width);
    if (m.height <= height && m.widest <= width) break;
  }
  const fits = m.height <= height && m.widest <= width;
  // One line has nothing to balance.
  if (m.height < size * 1.6) return { size, width, fits };
  let lo = Math.max(Math.round(width * 0.6), Math.ceil(m.widest));
  let hi = width;
  while (hi - lo > 6) {
    const mid = Math.round((lo + hi) / 2);
    if ((await measure(text, style(size), mid)).height <= m.height) hi = mid;
    else lo = mid;
  }
  return { size, width: hi, fits };
}

const yearStyle = (size: number): CSSProperties => ({
  fontFamily: MONO, fontWeight: 500, fontSize: size, lineHeight: 1, letterSpacing: size * 0.14, color: paperInk(0.72)
});
const titleStyle = (size: number): CSSProperties => ({
  fontFamily: SERIF, fontSize: size, lineHeight: 1.04, letterSpacing: size * -0.02, color: CARD_INK
});
/** The mark under a card's title. On the board a category is set in grey on
 *  the card and its colour is left to the pin; here, where the pin is a dot at
 *  the scale a link preview is read at, the category is set in a deep shade of
 *  its own hue as well. A scenario's mark keeps the board's red. */
const markStyle = (size: number, e: Event): CSSProperties => ({
  fontFamily: MONO, fontSize: size, lineHeight: 1, letterSpacing: size * 0.18, textTransform: 'uppercase',
  color: e.future ? SCENARIO_INK : 'oklch(0.44 0.11 ' + catHue(e.category) + ')'
});
/** A photograph's credit: small, in the card's own grey, as a caption. */
const CREDIT_LEADING = 1.3;
const creditStyle = (size: number): CSSProperties => ({
  fontFamily: MONO, fontSize: size, lineHeight: CREDIT_LEADING, letterSpacing: size * 0.02, color: paperInk(0.58)
});
const microStyle = (size: number, step: number): CSSProperties => ({
  fontFamily: MONO, fontSize: size, lineHeight: 1, letterSpacing: size * 0.22, textTransform: 'uppercase', color: ink(step)
});

/** The wall: the board's ground, with its six lanes ruled across it. */
function Wall({ children }: { children: ReactNode }) {
  return (
    <div style={{ display: 'flex', position: 'relative', width: SHARE_W, height: SHARE_H, backgroundColor: '#08080a', backgroundImage: BOARD_GROUND }}>
      {THREADS.map((t, i) => (
        <div key={t.id} style={{
          position: 'absolute', left: 0, top: i * LANE, width: SHARE_W, height: LANE,
          borderTop: i ? '1px solid rgba(243,240,234,0.07)' : 'none',
          backgroundColor: i % 2 ? 'rgba(243,240,234,0.012)' : 'transparent'
        }} />
      ))}
      {children}
    </div>
  );
}

/** What satori draws for one image: everything on the wall, over a clear
 *  ground the size of the image, laid over a wall rasterised once (ground()). */
function Layer({ children }: { children: ReactNode }) {
  return <div style={{ display: 'flex', position: 'relative', width: SHARE_W, height: SHARE_H }}>{children}</div>;
}

/** A pin, as the board draws one: lit from the upper left, in a colour. */
function Pin({ x, y, size, hue, tone }: { x: number; y: number; size: number; hue: number; tone: string }) {
  return (
    <div style={{
      position: 'absolute', left: x - size / 2, top: y - size / 2, width: size, height: size, borderRadius: '50%',
      backgroundImage: 'radial-gradient(circle at 35% 30%, oklch(0.9 0.05 ' + hue + '), ' + tone + ')',
      border: Math.max(1, Math.round(size / 12)) + 'px solid rgba(0,0,0,0.35)',
      boxShadow: '0 ' + Math.round(size / 5) + 'px ' + Math.round(size / 2.5) + 'px rgba(0,0,0,0.6)'
    }} />
  );
}

/** A string: a cubic curve — its two ends and two control points, x then y —
 *  its colour, and whether it is dashed, as every string into a scenario is on
 *  the board and here. */
interface Strand { pts: number[]; tone: string; dashed: boolean }

/** The strings, over the cards as on the board, each on a dark casing that
 *  keeps it legible where it crosses paper. satori draws an <svg> as an image
 *  of its own, at the size it is given, so this one is only as big as the
 *  strings in it rather than the whole image. */
function Strings({ strands, width }: { strands: Strand[]; width: number }) {
  if (!strands.length) return null;
  // A cubic curve lies inside the hull of its four points.
  const xs = strands.flatMap((s) => s.pts.filter((_, i) => i % 2 === 0));
  const ys = strands.flatMap((s) => s.pts.filter((_, i) => i % 2 === 1));
  const m = Math.ceil(width * 2);
  const x = Math.max(0, Math.floor(Math.min(...xs)) - m);
  const y = Math.max(0, Math.floor(Math.min(...ys)) - m);
  const w = Math.min(SHARE_W, Math.ceil(Math.max(...xs)) + m) - x;
  const h = Math.min(SHARE_H, Math.ceil(Math.max(...ys)) + m) - y;
  const d = (p: number[]) => 'M' + p[0] + ' ' + p[1] + ' C' + p[2] + ' ' + p[3] + ',' + p[4] + ' ' + p[5] + ',' + p[6] + ' ' + p[7];
  const dash = (s: Strand) => (s.dashed ? Math.round(width * 4) + ' ' + Math.round(width * 4.6) : undefined);
  return (
    <svg width={w} height={h} viewBox={x + ' ' + y + ' ' + w + ' ' + h} style={{ position: 'absolute', left: x, top: y }}>
      {strands.map((s, i) => (
        <path key={'casing' + i} d={d(s.pts)} fill="none" stroke="#0a0a0b" strokeWidth={width * 2.5} strokeLinecap="round" opacity={0.62} strokeDasharray={dash(s)} />
      ))}
      {strands.map((s, i) => (
        <path key={'string' + i} d={d(s.pts)} fill="none" stroke={s.tone} strokeWidth={width} strokeLinecap="round" strokeDasharray={dash(s)} />
      ))}
    </svg>
  );
}

/** A string from one pin to another, bowed upward as the board bows them. One
 *  that climbs to a higher card bows higher, so it arrives over the card's top
 *  edge rather than across its photograph. */
const between = (ax: number, ay: number, bx: number, by: number): number[] => {
  const dx = bx - ax;
  const lift = 18 + Math.abs(dx) * 0.06 + Math.max(0, ay - by - 60) * 0.3;
  return [ax, ay, ax + dx * 0.25, ay - lift, bx - dx * 0.25, by - lift, bx, by];
};

/** The site's name, small, in the margin the card leaves. */
function Imprint({ right }: { right?: string }) {
  return (
    <div style={{ position: 'absolute', left: 80, right: 80, bottom: 30, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <div style={microStyle(15, 5)}>The AI Timeline</div>
      {right ? <div style={microStyle(15, 5)}>{right}</div> : null}
    </div>
  );
}

/* ─── A card ────────────────────────────────────────────────────────────── */

const CARD = { left: 80, top: 72, width: 1040, height: 486, pad: 28, border: 2 };
/** What the card holds, inside its padding and its edge. */
const INNER = { w: CARD.width - 2 * (CARD.pad + CARD.border), h: CARD.height - 2 * (CARD.pad + CARD.border) };
/** The photograph's credit, set under it like a caption, in two lines at most. */
const CREDIT = { size: 12, lines: 2, gap: 8 };
/** The print: a square, framed, as tall as the card allows above its credit;
 *  the picture is cut to fit inside the frame's 2px edge. */
const FRAME = INNER.h - CREDIT.gap - Math.ceil(CREDIT.size * CREDIT_LEADING * CREDIT.lines);
const PHOTO = FRAME - 4;
const PHOTO_GAP = 40;
/** Room for the title: the inner height, less the year above it, the
 *  category below, and the space between. */
const TITLE_H = INNER.h - 26 - 26 - 22 - 18 - 24;
const PIN = { x: CARD.left + CARD.width / 2, y: CARD.top + 20 };
/** The sizes a card's title may be set at, largest first: a short title fills
 *  the card, a long one steps down until it fits. Beside a photograph the
 *  measure is half as wide. */
const TITLE_SIZES = { photo: [120, 108, 96, 88, 80, 72, 64, 58, 52], bare: [150, 136, 124, 112, 100, 92, 84, 76, 68, 60, 54] };

/** Where the card sits on the wall, leaning as the board leans it. */
const cardBox = (tilt: number): CSSProperties => ({
  position: 'absolute', left: CARD.left, top: CARD.top, width: CARD.width, height: CARD.height, boxSizing: 'border-box',
  transform: 'rotate(' + tilt + 'deg)', transformOrigin: '50% 0%'
});

/* Every image is drawn on the same wall, and every card at one of five slants;
   blurring a card's shadow is the slowest thing librsvg does here, and the
   wall's gradient the next. So the wall is rasterised once, and once more for
   each slant with a card's shadow on it, and each image is laid over the one
   it needs. */
const grounds = new Map<string, Promise<Buffer>>();
function ground(tilt: number | null): Promise<Buffer> {
  const key = String(tilt);
  let g = grounds.get(key);
  if (!g) {
    g = (async () => {
      const svg = await satori(
        <Wall>{tilt === null ? null : <div style={{ ...cardBox(tilt), boxShadow: '0 24px 48px rgba(0,0,0,0.5)' }} />}</Wall>,
        { width: SHARE_W, height: SHARE_H, fonts: await fonts() }
      );
      return sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer();
    })();
    grounds.set(key, g);
  }
  return g;
}

/** The card's strings: one leaving the pin to the left if anything on the
 *  board led to it, one to the right if it led to anything — the nearest of
 *  each, coloured by the card the string leaves, as the board colours it. */
function cardStrands(e: Event, graph: Graph): Strand[] {
  const { into, outOf } = stringsOf(graph, e.id);
  const parent = into.length ? graph.index[into[into.length - 1].id] : null;
  const child = outOf.length ? graph.index[outOf[0].id] : null;
  const out: Strand[] = [];
  // Each runs from the pin up over the card's top edge and out of the frame,
  // clear of the title.
  const away = (dir: number): number[] => [
    PIN.x, PIN.y, PIN.x + dir * 130, PIN.y - 56, PIN.x + dir * 350, PIN.y - 72, PIN.x + dir * 620, PIN.y - 54
  ];
  if (parent) out.push({ pts: away(-1), tone: accent(parent.category, 0), dashed: !!e.future });
  if (child) out.push({ pts: away(1), tone: accent(e.category, 0), dashed: !!child.future });
  return out;
}

/** The mark under a card's title: its category, or that it is a scenario and
 *  how confident the board is in it. */
const markOf = (e: Event): string => (e.future ? 'Scenario · ' + (e.confidence || 'Uncertain') : catLabel(e.category));

export async function cardShare(e: Event, ctx: ShareContext): Promise<Drawn & { pictured: boolean }> {
  const photo = await photoFor(e, ctx, PHOTO, PHOTO);
  const width = INNER.w - (photo ? FRAME + PHOTO_GAP : 0);
  const title = await fit(e.title, titleStyle, width, TITLE_H, photo ? TITLE_SIZES.photo : TITLE_SIZES.bare);
  if (!title.fits) console.warn('share images: the title of ' + e.id + ' is too long for its card and is cut short');
  const tilt = tiltOf(e.id);
  const png = await rasterise(ground(tilt),
    <Layer>
      <div style={{
        ...cardBox(tilt), padding: CARD.pad, display: 'flex', gap: PHOTO_GAP, backgroundColor: e.future ? MANILA : PAPER,
        border: CARD.border + 'px ' + (e.future ? 'dashed rgba(23,22,26,0.4)' : 'solid rgba(23,22,26,0.16)')
      }}>
        <div style={{ display: 'flex', flexDirection: 'column', width, paddingTop: 26 }}>
          <div style={yearStyle(26)}>{String(e.year)}</div>
          <div style={{ ...titleStyle(title.size), width: title.width, marginTop: 22, lineClamp: Math.max(1, Math.floor(TITLE_H / (title.size * 1.04))) }}>{e.title}</div>
          <div style={{ flexGrow: 1 }} />
          <div style={markStyle(18, e)}>{markOf(e)}</div>
        </div>
        {photo ? (
          <div style={{ display: 'flex', flexDirection: 'column', width: FRAME }}>
            <img src={photo.uri} width={FRAME} height={FRAME} style={{ width: FRAME, height: FRAME, boxSizing: 'border-box', border: '2px solid rgba(23,22,26,0.22)' }} />
            <div style={{ ...creditStyle(CREDIT.size), marginTop: CREDIT.gap, lineClamp: CREDIT.lines }}>{photo.credit}</div>
          </div>
        ) : null}
      </div>
      <Strings strands={cardStrands(e, ctx.graph)} width={3.4} />
      <Pin x={PIN.x} y={PIN.y} size={26} hue={catHue(e.category)} tone={accent(e.category, fade(e.year))} />
      <Imprint right={(THREADS.find((t) => t.id === e.thread) || THREADS[0]).label} />
    </Layer>
  );
  const what = e.year + ', ' + e.title + ' — ' + (e.future ? 'a scenario, ' + (e.confidence || 'Uncertain').toLowerCase() : catLabel(e.category));
  const alt = (e.future ? 'A manila scenario card' : 'A card') + ' pinned to The AI Timeline’s board: ' + what + '.'
    + (photo ? ' Pictured is ' + photo.subject + '. Credit to ' + photo.credit + '.' : '');
  return { png, alt, pictured: !!photo };
}

/* ─── A small card: a rung on a lead, a card on the site's own image ─────── */

/** A small card's dimensions — the board's tall card: photograph and its
 *  credit in three lines at most, year, title — and the sizes its title may
 *  take, largest first, in two lines at most. */
interface SmallSize { w: number; h: number; pad: number; photoH: number; credit: number; year: number; labels: number[] }
const RUNG_CARD: SmallSize = { w: 172, h: 228, pad: 10, photoH: 88, credit: 8, year: 13, labels: [20, 18, 16] };
/** A small card's edge, and its photograph's. */
const SMALL_EDGE = 1.5;

interface Small {
  e: Event; x: number; y: number; size: SmallSize; label: string; fitted: Fitted;
  photo: { uri: string; credit: string } | null; tone: string; hue: number;
}

const labelStyle = (size: number): CSSProperties => ({ ...titleStyle(size), lineHeight: 1.08 });

/** What a small card holds across, inside its padding and its edge. */
const innerOf = (size: SmallSize): number => size.w - 2 * (size.pad + SMALL_EDGE);

/** A small card, ready to draw: its picture cut to its frame, its label fitted. */
async function small(e: Event, ctx: ShareContext, size: SmallSize, at: { x: number; y: number }, label: string, tone: string, hue: number): Promise<Small> {
  const inner = innerOf(size);
  const photo = await photoFor(e, ctx, inner - 2 * SMALL_EDGE, size.photoH - 2 * SMALL_EDGE);
  const fitted = await fit(label, labelStyle, inner, 2 * size.labels[0] * 1.08 + 1, size.labels);
  if (!fitted.fits) console.warn('share images: “' + label + '” is too long for a small card and is cut short');
  return { e, ...at, size, label, fitted, photo: photo ? { uri: photo.uri, credit: photo.credit } : null, tone, hue };
}

function SmallCard({ s }: { s: Small }) {
  const { e, size } = s;
  const inner = innerOf(size);
  const frame: CSSProperties = { width: inner, height: size.photoH, boxSizing: 'border-box', border: SMALL_EDGE + 'px solid rgba(23,22,26,0.22)' };
  return (
    <div style={{
      position: 'absolute', left: s.x, top: s.y, width: size.w, height: size.h, padding: size.pad,
      boxSizing: 'border-box', display: 'flex', flexDirection: 'column', backgroundColor: e.future ? MANILA : PAPER,
      border: SMALL_EDGE + 'px ' + (e.future ? 'dashed rgba(23,22,26,0.4)' : 'solid rgba(23,22,26,0.16)'),
      boxShadow: '0 12px 26px rgba(0,0,0,0.55)', transform: 'rotate(' + tiltOf(e.id) * 1.5 + 'deg)', transformOrigin: '50% 0%'
    }}>
      {s.photo ? (
        <img src={s.photo.uri} width={inner} height={size.photoH} style={frame} />
      ) : (
        // The board's own mark for a card with no photograph: hatched, empty.
        <div style={{ ...frame, backgroundImage: 'repeating-linear-gradient(135deg,rgba(23,22,26,0.07) 0 9px,transparent 9px 18px)' }} />
      )}
      <div style={{ ...creditStyle(size.credit), height: Math.ceil(size.credit * CREDIT_LEADING * 3), marginTop: 5, lineClamp: 3 }}>
        {s.photo ? s.photo.credit : ''}
      </div>
      <div style={{ ...yearStyle(size.year), marginTop: 9 }}>{String(e.year)}</div>
      <div style={{ ...labelStyle(s.fitted.size), width: s.fitted.width, marginTop: 6, lineClamp: 2 }}>{s.label}</div>
    </div>
  );
}

const pinOf = (s: Small) => ({ x: s.x + s.size.w / 2, y: s.y + s.size.pad });

/** The strings between consecutive small cards, pin to pin; one into a
 *  scenario is dashed. */
const strung = (smalls: Small[], tone: (from: Small) => string): Strand[] => smalls.slice(1).map((s, i) => {
  const a = pinOf(smalls[i]);
  const b = pinOf(s);
  return { pts: between(a.x, a.y, b.x, b.y), tone: tone(smalls[i]), dashed: !!s.e.future };
});

/* ─── A lead ────────────────────────────────────────────────────────────── */

const KIND: Record<LeadHead['kind'], string> = { capability: 'Capability', failure: 'Failure', economy: 'Economy' };

/** A lead: its question on the left, and three of its rungs — the first, the
 *  middle and the last — climbing the right of the image like steps, strung
 *  pin to pin in the lead's own colour. */
export async function leadShare(lead: LeadHead, ctx: ShareContext): Promise<Drawn> {
  const built = buildLead(ctx.graph, lead);
  const n = built.rungs.length;
  const picks = n ? [...new Set([0, Math.round((n - 1) / 2), n - 1])] : [];
  const tone = 'oklch(0.78 0.12 ' + lead.hue + ')';
  const smalls = await Promise.all(picks.map((k, i) => {
    const r = built.rungs[k];
    return small(r.card, ctx, RUNG_CARD, { x: 640 + i * 172, y: 376 - i * 170 }, r.label, tone, lead.hue);
  }));
  const span = built.span ? built.span.from + ' — ' + built.span.to : '';
  const headStyle = (size: number): CSSProperties => ({ ...titleStyle(size), color: INK });
  const questionStyle = (size: number): CSSProperties => ({ fontFamily: SERIF, fontStyle: 'italic', fontSize: size, lineHeight: 1.22, color: ink(2) });
  const title = await fit(lead.title, headStyle, 540, 2 * 96 * 1.04, [96, 88, 80, 72, 64]);
  const question = await fit(lead.question, questionStyle, 540, 230, [38, 35, 32, 29]);
  const png = await rasterise(ground(null),
    <Layer>
      <div style={{ position: 'absolute', left: 80, top: 78, width: 540, display: 'flex', flexDirection: 'column' }}>
        <div style={microStyle(15, 4)}>{['A lead', KIND[lead.kind], span].filter(Boolean).join(' · ')}</div>
        <div style={{ ...headStyle(title.size), width: title.width, marginTop: 26 }}>{lead.title}</div>
        <div style={{ ...questionStyle(question.size), width: question.width, marginTop: 24 }}>{lead.question}</div>
      </div>
      {smalls.map((s) => <SmallCard key={s.e.id} s={s} />)}
      <Strings strands={strung(smalls, () => tone)} width={2.6} />
      {smalls.map((s) => <Pin key={s.e.id + '-pin'} x={pinOf(s).x} y={pinOf(s).y} size={16} hue={lead.hue} tone={tone} />)}
      <Imprint right={n + ' rungs'} />
    </Layer>
  );
  const alt = 'The lead “' + lead.title + '” on The AI Timeline: ' + lead.question
    + ' Beside it, ' + smalls.length + ' of its ' + n + ' rungs are pinned to the board and strung together: '
    + smalls.map((s) => s.e.year + ', ' + s.label).join('; ') + '.';
  return { png, alt };
}

/* ─── The site ──────────────────────────────────────────────────────────── */

// Follow two real strings on the opening wall, in its reading order. An
// editor changing the arrangement can never accidentally invent a connection.
export function siteChain(ctx: ShareContext): Event[] | null {
  const { index, edges } = ctx.graph;
  const events = firstCase.cards.map(c => index[c.id]).filter(e => e && !e.future && ctx.photoOf(e));
  const joins = (a: Event, b: Event) => edges.some(l => l.from === a.id && l.to === b.id);
  for (const a of events) {
    for (const b of events) {
      if (!joins(a, b)) continue;
      const c = events.find(e => joins(b, e));
      if (c) return [a, b, c];
    }
  }
  return null;
}

export async function siteShare(ctx: ShareContext): Promise<Drawn> {
  const chain = siteChain(ctx);
  if (!chain) throw new Error('The opening wall needs three connected photographs for the link preview.');
  const pins = [{ x: 202, y: 242, tilt: -5 }, { x: 600, y: 190, tilt: 2 }, { x: 998, y: 241, tilt: 4 }];
  const prints = await Promise.all(chain.map(async (event, i) => ({
    event, ...pins[i], label: nameOf(ctx.graph, event.id), photo: (await photoFor(event, ctx, 264, 230, COVER_PRINT))!
  })));
  const strands = pins.slice(1).map((b, i) => ({
    pts: between(pins[i].x, pins[i].y, b.x, b.y), tone: '#e92723', dashed: false
  }));
  const fingerprint = await sharp(join(root, 'public/favicon.svg'), { density: 288 }).resize(102).png().toBuffer();
  const wall = sharp({
    create: { width: SHARE_W, height: SHARE_H, channels: 4, background: '#1d1c1a' }
  }).composite([
    { input: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><radialGradient id="light" cy="27%" r="66%"><stop stop-color="#474136"/><stop offset="1" stop-color="#111111"/></radialGradient><rect width="100%" height="100%" fill="url(#light)"/></svg>') },
    { input: await sharp(join(root, 'public/slate.webp')).blur(1.7).png().toBuffer(), tile: true, blend: 'overlay' }
  ]).raw().toBuffer();
  const png = await rasterise(wall,
    <Layer>
      <div style={{ position: 'absolute', top: 34, width: SHARE_W, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 25 }}>
        <img src={'data:image/png;base64,' + fingerprint.toString('base64')} width={90} height={99} />
        <div style={{ fontFamily: 'Barlow Condensed', fontWeight: 700, fontSize: 106, lineHeight: 1, color: '#f5efe4' }}>THE AI TIMELINE</div>
      </div>
      {prints.map(({ event, x, y, tilt, label, photo }) => (
        <div key={event.id} style={{
          position: 'absolute', left: x - 146, top: y - 11, width: 292, padding: 14, display: 'flex', flexDirection: 'column',
          alignItems: 'center', background: '#eee8d8', color: '#181713', fontFamily: 'Special Elite', lineHeight: 1,
          transform: 'rotate(' + tilt + 'deg)', transformOrigin: '50% 11px', boxShadow: '0 12px 24px #000000a6'
        }}>
          <img width={264} height={230} src={photo.uri} />
          <div style={{ marginTop: 16, fontSize: 24, color: '#a82b21' }}>{'— ' + event.year + ' —'}</div>
          <div style={{ marginTop: 7, fontSize: label.length > 16 ? 23 : 26 }}>{label}</div>
        </div>
      ))}
      <Strings strands={strands} width={4} />
      {prints.map(({ event, x, y }) => <Pin key={event.id} x={x} y={y} size={26} hue={25} tone="#bf1512 40%, #800600 86%" />)}
    </Layer>
  );
  const alt = 'The AI Timeline. Red thread connects three photographs on a dark evidence board. '
    + prints.map(p => p.event.year + ' · ' + p.label + ' (' + p.photo.credit + ').').join(' ');
  return { png, alt };
}

/* ─── Out ───────────────────────────────────────────────────────────────── */

/** One image: satori's layer, rasterised over its ground at 1:1, and quantised
 *  to 256 colours. A card comes to between a quarter and a third of its
 *  full-colour PNG, the photograph no different to the eye, and the largest is
 *  under 200KB. libimagequant is left at its defaults: asked for fewer colours,
 *  or for less effort, it missed the paper's own colour and dithered the flat
 *  card into visible wedges and triangles. */
async function rasterise(under: Promise<Buffer>, layer: ReactNode): Promise<Buffer> {
  const svg = await satori(layer, {
    width: SHARE_W, height: SHARE_H, fonts: await fonts(),
    // A style satori cannot draw is otherwise dropped in silence.
    onStyleError: (err) => { throw err; }
  });
  return sharp(await under, { raw: { width: SHARE_W, height: SHARE_H, channels: 4 } })
    .composite([{ input: Buffer.from(svg) }])
    .png({ palette: true })
    .toBuffer();
}

/** Run `jobs` with at most `n` in flight. sharp works off the main thread, so
 *  a few at once keeps every core busy. */
async function pool<T>(jobs: (() => Promise<T>)[], n: number): Promise<T[]> {
  const out: T[] = new Array(jobs.length);
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const i = next++;
      out[i] = await jobs[i]();
    }
  };
  await Promise.all(Array.from({ length: n }, worker));
  return out;
}

/** Draw every share image into `dist` and say what each page should name. */
export async function writeShareImages(opts: { dist: string }): Promise<ShareImages> {
  const started = Date.now();
  const ctx = shareContext();
  // The file is named by the id as it stands; the address a page names is
  // the same path, encoded, as every other address the prerenderer writes.
  const write = async (file: string[], made: Drawn): Promise<ShareImage> => {
    const out = join(opts.dist, ...file);
    await mkdir(dirname(out), { recursive: true });
    await writeFile(out, made.png);
    return { path: file.map(encodeURIComponent).join('/'), alt: made.alt };
  };
  const site = siteShare(ctx).then((made) => write(['og.png'], made));
  let pictured = 0;
  const cards = await pool(ctx.graph.all.map((e) => async (): Promise<[string, ShareImage]> => {
    const made = await cardShare(e, ctx);
    if (made.pictured) pictured++;
    return [e.id, await write(['og', 'card', e.id + '.png'], made)];
  }), 6);
  const leads = await pool(LEADS.map((l) => async (): Promise<[string, ShareImage]> => (
    [l.id, await write(['og', 'lead', l.id + '.png'], await leadShare(l, ctx))]
  )), 6);

  console.log('share images: ' + cards.length + ' cards (' + pictured + ' pictured), '
    + leads.length + ' leads and the site in ' + ((Date.now() - started) / 1000).toFixed(1) + 's');
  return { cards: new Map(cards), leads: new Map(leads), site: await site };
}
