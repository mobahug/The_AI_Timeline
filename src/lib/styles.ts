import type { CSSProperties } from 'react';
import type { Accent } from './types';

/* The site's visual vocabulary, in one place. Tokens first, then pure style
   helpers. Every view composes from these; none re-derives its own rule, gutter,
   badge or button. Where variants had drifted, the most-used one is the value
   kept here, so adopting a helper changes as few pixels as possible. */

/* ─── Tokens ─────────────────────────────────────────────────────────────── */

export const INK = '#f3f0ea';
export const PAPER = '#e9e3d4';
export const MANILA = '#d9cfb8';
/** The recessed well a photograph sits in, and the board's own dark. */
export const WELL = '#0e0e11';
export const RED = 'oklch(0.58 0.2 25)';
export const RED_LIT = 'oklch(0.68 0.24 25)';
/** The ink the strings are drawn in; also the claim chip and the quote marks. */
export const STRING_INK = 'oklch(0.78 0.16 25)';
export const GOLD = 'oklch(0.82 0.13 85)';
export const CYAN = 'oklch(0.85 0.12 200)';
export const MONO = "'IBM Plex Mono', ui-monospace, monospace";
/* Both faces are served from this site (public/fonts, declared in index.html).
 * The fallbacks are what a reader sees for the moment before they land, and
 * for good on a machine that refuses web fonts: Georgia on a desk, Noto Serif
 * on Android and most Linux, where Georgia is not installed and the bare
 * `serif` keyword is a wide, loose face nothing like this one. */
export const SERIF = "'Instrument Serif', Georgia, 'Noto Serif', 'Times New Roman', serif";
export const DISPLAY = "'Barlow Condensed', 'Arial Narrow', sans-serif";
export const SANS = "'DM Sans', Helvetica, Arial, sans-serif";

/** Ink on the ground, in five steps, raised in November 2026 for reading: the
 *  faintest step is now 0.66 (about 7:1 on #0a0a0b). 0.5 is the lowest alpha that clears WCAG AA
 *  4.5:1 on #0a0a0b (4.83:1); 0.45 is 4.11:1 and fails. No text sits below ink(5).
 *  1 title · 2 the author's reading · 3 lede, body · 4 row summary, figures,
 *  credits · 5 eyebrows and micro labels. */
const INK_STEPS: Record<number, number> = { 1: 1, 2: 0.92, 3: 0.84, 4: 0.74, 5: 0.66 };
export const ink = (step: number = 3): string => 'rgba(243,240,234,' + (INK_STEPS[step] || step) + ')';
/** Ink on paper (the board's cards), same idea, dark on light. */
export const paperInk = (a: number): string => 'rgba(23,22,26,' + a + ')';

export const RULE = '1px solid rgba(243,240,234,0.12)';
export const ROW_RULE = '1px solid rgba(243,240,234,0.08)';
export const DASHED_RULE = '1px dashed rgba(243,240,234,0.28)';
export const DASHED_ROW = '1px dashed rgba(243,240,234,0.2)';

/** One page gutter everywhere: 16px on a phone, 32px on a desk. */
export const GUTTER = 'clamp(16px,4vw,32px)';
export const SHELL_BOTTOM = 120;

/* ─── Motion ─────────────────────────────────────────────────────────────
   One language for every move on the site, so nothing looks like it came from
   a different site. Four durations and one curve; nothing overshoots, nothing
   bounces — the one exception is the phone's sheet, whose spring is damped to
   the edge of a bounce (motion.ts). A state change (colour, border, opacity) is
   fast; a reveal is base; a thing that moves or grows takes move; the sheet
   settles in settle. Reduced motion collapses all of them in base.css. */
export const DUR = { fast: 120, base: 200, move: 320, settle: 420 };
export const EASE = 'cubic-bezier(.22,.7,.3,1)';
/** The transition every interactive element's state change uses. */
export const STATE = 'color ' + DUR.fast + 'ms, background-color ' + DUR.fast + 'ms, border-color ' + DUR.fast + 'ms, opacity ' + DUR.fast + 'ms';
/** A thing that was not on the page a moment ago fades in. Content that the
 *  server already delivered does not: it is on the screen when the screen is,
 *  and animating it would say it had just arrived. */
export const FADE = 'fadeIn ' + DUR.base + 'ms both';

/* ─── Charts ─────────────────────────────────────────────────────────────
   The charts draw in the site's own ink. A coloured mark is a step darker than
   the chips (OKLCH L 0.64 against their 0.8), so every series clears 3:1 on
   the ground and neighbouring hues stay apart for a colour-blind reader: each
   set a chart uses, and the count ramp, were run through a palette validator
   when they were chosen (the leads' five hues, the closest set, keep adjacent
   ΔE 13.6 under protan and deutan simulation, against a target of 8). A single
   series is drawn in grey, with gold on the one mark the sentence above the
   chart is about. Gridlines are solid hairlines. */
export const CHART = {
  grid: 'rgba(243,240,234,0.08)',
  axis: 'rgba(243,240,234,0.24)',
  /** A plain mark: 3.7:1 on the ground. */
  mark: 'rgba(243,240,234,0.42)',
  emphasis: GOLD,
  /** A mark under the pointer or the keyboard. */
  lit: INK,
  band: 'rgba(243,240,234,0.022)'
};
/** A coloured mark, by hue: the chips' hue, a step darker. */
export const markOf = (hue: number): string => 'oklch(0.64 0.13 ' + hue + ')';
/** The count ramp: one hue, six steps from few to many — a warm grey that
 *  gathers colour as it brightens, so a few cards read as embers rather than
 *  mud, and the most as the site's gold. Its darkest step still clears 2:1 on
 *  the ground. A label is ink on the two darkest steps and ground on the rest,
 *  4.5:1 or better on every one (RAMP_INK). */
export const RAMP = ([[0.4, 0.035], [0.49, 0.055], [0.58, 0.075], [0.67, 0.095], [0.76, 0.115], [0.85, 0.13]] as [number, number][])
  .map(([l, c]) => 'oklch(' + l + ' ' + c + ' 80)');
/** The ramp step from which a label is set in the ground's colour, not ink. */
export const RAMP_INK = 2;

export const PHOTO_FILTER = 'grayscale(1) contrast(1.05) sepia(.17)';
export const PLACEHOLDER = 'repeating-linear-gradient(135deg,rgba(243,240,234,0.06) 0 6px,transparent 6px 12px)';
/** The board's wall: a warm dark, lit from the upper left. The share images
 *  are drawn on the same wall (scripts/share-images.tsx). */
export const BOARD_GROUND = 'radial-gradient(120% 90% at 20% 0%,#171310,#08080a 70%)';
/** A photograph on a board card is a print: a little faded, a little warm. */
export const CARD_PHOTO_FILTER = 'grayscale(0.35) sepia(0.16) contrast(1.05)';

/* ─── Helpers ────────────────────────────────────────────────────────────── */

/** The 11.5px uppercase mono label. `tier` sets the tracking: 'page' for the
 *  eyebrow directly above an h1, 'section' for a label above a block, default
 *  for everything inline. `opacity` may be an ink step (1–5) or a raw alpha. */
export type Tier = 'page' | 'section' | undefined;
export const micro = (opacity: number = 5, tier?: Tier): CSSProperties => ({
  font: '500 11.5px/1.35 ' + MONO,
  letterSpacing: tier === 'page' ? '0.12em' : tier === 'section' ? '0.1em' : '0.08em',
  textTransform: 'uppercase',
  textDecoration: 'none',
  color: ink(opacity)
});

export type Tone = 'quiet' | 'loud' | 'dim';
export type Size = 'sm' | 'md' | 'lg' | 'hero';
const BUTTON_SIZE: Record<Size, CSSProperties> = {
  sm: { padding: '8px 12px', font: '550 13px/1.2 ' + SANS },
  md: { padding: '10px 14px', font: '550 14px/1.2 ' + SANS },
  lg: { padding: '12px 16px', font: '550 14px/1.2 ' + SANS },
  hero: { padding: '14px 22px', font: '500 14px/1.2 ' + MONO }
};

/** tone: 'quiet' (default) · 'loud' (the one primary action in view) · 'dim'
 *  (the least-prominent action in a group — dismiss, restore, a third door).
 *  size: 'sm' beside micro labels · 'md' default · 'lg' beside a field or in the
 *  narrow header and its sheet · 'hero' on the landing only. */
export const button = (tone: Tone = 'quiet', size: Size = 'md'): CSSProperties => ({
  border: '1px solid ' + (tone === 'loud' ? RED : 'rgba(243,240,234,0.3)'),
  background: tone === 'loud' ? 'rgba(255,80,60,0.1)' : 'transparent',
  color: tone === 'loud' ? INK : tone === 'dim' ? ink(5) : ink(2),
  borderRadius: 4,
  cursor: 'pointer',
  maxWidth: '100%',
  boxSizing: 'border-box',
  textWrap: 'pretty',
  letterSpacing: '0.005em',
  textDecoration: 'none',
  display: 'inline-block',
  ...(BUTTON_SIZE[size] || BUTTON_SIZE.md)
});

export const field: CSSProperties = {
  border: '1px solid rgba(243,240,234,0.2)',
  background: '#0c0c0e',
  color: INK,
  borderRadius: 2,
  padding: '10px 12px',
  font: '400 15px/1.2 ' + SANS
};

/** The category chip, in the category's own hue. */
export const tag = (cat: string, accent: Accent): CSSProperties => ({
  font: '500 11.5px/1 ' + MONO,
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
  color: accent(cat, 0),
  border: '1px solid ' + accent(cat, 0.55),
  borderRadius: 2,
  padding: '4px 7px',
  whiteSpace: 'nowrap'
});

/** The confidence chip on a scenario. Its text is the bare confidence word; the
 *  dashed edge is what says "scenario", as it does on every manila element. */
export const badge = (): CSSProperties => ({
  ...micro(4),
  border: '1px dashed rgba(243,240,234,0.3)',
  borderRadius: 2,
  padding: '4px 7px',
  whiteSpace: 'nowrap'
});

/** A page's column. 'read' for one card or the essay, 'route' for the line and
 *  the open file, 'wide' for the board, the archive and the landing. */
const SHELL_WIDTH: Record<string, number> = { read: 920, route: 1100, wide: 1400 };
export const shell = (kind: string = 'wide'): CSSProperties => ({
  maxWidth: SHELL_WIDTH[kind] || SHELL_WIDTH.wide,
  margin: '0 auto',
  padding: '0 ' + GUTTER + ' ' + SHELL_BOTTOM + 'px'
});

/** A page's h1, by the kind of page. 'index' opens a part of the site — the
 *  line, the case, the horizon, the leads, the charts, the archive, the files,
 *  the glossary, the questions, the checks, the latest, Start here; 'detail' is
 *  one thing inside it — a lead, a finding, a question, a check, a name, About.
 *  The front page's headline and a card's own headline keep their own scales.
 *  Six sizes had grown up between 40 and 96px; these are the two that remain. */
export type TitleKind = 'index' | 'detail';
export const pageTitle = (kind: TitleKind = 'index'): CSSProperties => ({
  font: kind === 'index' ? '700 clamp(38px,5vw,68px)/1 ' + DISPLAY : '700 clamp(34px,4.6vw,58px)/1.03 ' + DISPLAY,
  letterSpacing: '0',
  textTransform: kind === 'index' ? 'uppercase' : undefined
});

/** The small tabular year that precedes a title in running text. */
export const yearBit: CSSProperties = {
  font: '400 13px/1 ' + MONO,
  color: ink(4),
  fontVariantNumeric: 'tabular-nums',
  marginRight: 5
};

/** An inline "year title" reference; `size` carries the emphasis of its place.
 *  `mono` is for a reference inside a ledger row, which is set in mono from end
 *  to end: a serif card name in the middle of one changes typeface mid-sentence. */
export const ref = (size: number | string = 15, mono?: boolean): CSSProperties => (mono
  ? { font: '400 14px/1.6 ' + MONO, color: INK, letterSpacing: 0 }
  : {
      font: '400 ' + (typeof size === 'number' ? (size < 20 ? size + 2 : size) + 'px' : size) + '/1.25 ' + SERIF,
      color: INK,
      letterSpacing: '-0.015em'
    });

/** The year + category + confidence + title headline, at three scales. */
export type HeadlineSize = 'page' | 'panel' | 'row';
const HEADLINE: Record<HeadlineSize, { year: string; title: string }> = {
  page: { year: 'clamp(30px,4.6vw,52px)/1', title: 'clamp(28px,4.8vw,54px)/1.04' },
  panel: { year: 'clamp(24px,2.6vw,34px)/1', title: 'clamp(18px,2vw,24px)/1.14' },
  row: { year: '24px/1', title: '19px/1.25' }
};
export const headline = (size: HeadlineSize = 'panel'): { year: CSSProperties; title: CSSProperties } => ({
  // Longhands, not the `font` shorthand: the year sits beside a longhand
  // (fontVariantNumeric), and React will not update a shorthand next to a
  // longhand when the size flips — the panel's card becomes the page's.
  year: {
    fontFamily: SERIF,
    fontWeight: 400,
    fontSize: (HEADLINE[size] || HEADLINE.panel).year.split('/')[0],
    lineHeight: (HEADLINE[size] || HEADLINE.panel).year.split('/')[1],
    fontVariantNumeric: 'tabular-nums',
    letterSpacing: '-0.03em'
  },
  title: {
    margin: 0,
    font: '400 ' + (HEADLINE[size] || HEADLINE.panel).title + ' ' + SERIF,
    letterSpacing: '-0.025em',
    textWrap: 'balance',
    color: INK
  }
});

/** The author's reading of a card — its `why` — set in serif behind the
 *  category's own bar. Callers keep their own maxWidth. */
export const reading = (cat: string, accent: Accent, size: 'md' | 'lg' = 'md'): CSSProperties => ({
  margin: 0,
  font: '400 ' + (size === 'lg' ? 'clamp(17px,1.7vw,19px)/1.5 ' : '16px/1.5 ') + SANS,
  color: ink(2),
  borderLeft: '3px solid ' + accent(cat, 0),
  paddingLeft: 16,
  textWrap: 'pretty'
});

/** The well a photograph sits in; dashed for a scenario, like everything else. */
export const frame = (future: boolean = false): CSSProperties => ({
  borderRadius: 3,
  backgroundColor: WELL,
  border: future ? '1px dashed rgba(243,240,234,0.22)' : RULE
});

/** The small "Source ↗" affordance beside a title. */
export const sourceLink: CSSProperties = { ...micro(1) };

/** The body paragraph on a page. */
export const prose: CSSProperties = {
  margin: 0,
  font: '400 clamp(16px,1.25vw,17.5px)/1.68 ' + SANS,
  color: ink(2),
  textWrap: 'pretty'
};
