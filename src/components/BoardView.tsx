import React, { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent, TransitionEvent as ReactTransitionEvent } from 'react';
import { THREADS, TICKS, FIRST, NOW, CATEGORIES, accent, buildChain, catHue, yearAtFraction } from '../lib/data';
import { PAD, metrics, layout, stringPath, inTime, seek, firstInView } from '../lib/layout';
import type { Aim, Move } from '../lib/layout';
import { columnDates, columnMetrics, columns, rowCount } from '../lib/columns';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import { BoardTools } from './board/BoardTools';
import { leadById } from '../lib/leads';
import { leadChain, leadInFull } from '../lib/bodies/leads';
import { useMedia } from '../lib/wiki';
import { useMode } from '../lib/mode';
import { MONO, RED_LIT, CYAN, DUR, EASE, FADE, STATE, micro } from '../lib/styles';
import { Btn, Empty, RouteProvider } from './kit';
import { panDuration, panPosition, rubberBand, sheetClaims } from '../lib/motion';
import type { Claim } from '../lib/motion';
import type { Event, Graph, Node, Route, Step } from '../lib/types';
import type { Navigate } from '../lib/url';
import CluePanel from './CluePanel';
import { CHUNKS } from './viewChunks';
import { Card, isCard } from './board/BoardCard';
import { StringPath } from './board/StringPath';
import { keyOf, patchOf, saidOf } from './board/walk';
import { SHEET_TAIL, SHEET_TRANSITION, settle } from './board/sheet';
import { useFrameBox, useShellHeight } from './board/frame';
import type { SheetDrag, Stop } from './board/sheet';

const BLOCK_WIDTH = 320;
const EmbeddedFile = CHUNKS.card.Lazy;

/** The keys that walk the wall, and where each one goes (layout.ts). */
const MOVES: Partial<Record<string, Move>> = {
  ArrowLeft: 'earlier', ArrowRight: 'later', ArrowUp: 'up', ArrowDown: 'down', Home: 'first', End: 'last'
};

/** Where the board was left, as a fraction of its width, so returning to it
 *  without a card in the address lands where the reader was — not at 1900. */
let lastFraction: number | null = null;

export interface BoardViewProps {
  items: Event[];
  graph: Graph;
  route: Route;
  navigate: Navigate;
  onYear?: (year: string, fraction: number) => void;
  full: boolean;
}

export default function BoardView({ items, graph, route, navigate, onYear, full }: BoardViewProps) {
  const root = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const dragged = useRef<boolean>(false);
  const shellH = useShellHeight();
  const box = useFrameBox(frameRef, scroller);
  const [hover, setHover] = useState<string | null>(null);
  // Hover is a mouse concept. A phone fires mouseover before click, which opened
  // the preview pointer-transparent for the gap between the two — a finger went
  // straight through it and panned the board underneath. No hover on touch.
  const [canHover] = useState(() => typeof window === 'undefined' || !window.matchMedia
    || !window.matchMedia('(hover: none), (pointer: coarse)').matches);
  // A click pins a card open. Hover is only ever a transient preview, so without
  // this the context you deliberately clicked for vanished on mouseleave.
  const [pinned, setPinned] = useState<string | null>(() =>
    route.id && items.some(e => e.id === route.id) && !route.clue && !route.lead ? route.id : null);
  const [chain, setChain] = useState<Step[] | null>(null);
  const [step, setStep] = useState(0);
  // What the live region says for the last step the reader took along a walk
  // (see the effect after jump, below). Null while the walk has only begun:
  // the region says the hint then, and the walk's heading has focus.
  const [said, setSaid] = useState<string | null>(null);
  // The last address the board itself wrote or answered. The deep-link effect
  // below acts only on an address it has not seen, so stepping a chain — which
  // rewrites ?clue= at every step — never rebuilds the chain under the reader.
  const applied = useRef<string>('');
  const [viewport, setViewport] = useState<[number, number]>([FIRST, FIRST + 50]);
  // The scrubber's thumb is written straight to the DOM on every scroll frame;
  // it is the one thing that must move every frame and nothing else depends on it.
  const thumbRef = useRef<HTMLDivElement>(null);
  const scrubRef = useRef<HTMLDivElement>(null);
  // The file: the pinned card's whole dossier, opened inside the board's panel
  // so a reader can dig without leaving the wall. Closed by Escape, by closing
  // the card, or by opening another one.
  const [fileOpen, setFileOpen] = useState(false);
  const [, setMode] = useMode();

  const media = useMedia(pinned && (full || fileOpen) ? graph.index[pinned] : null);
  const [grouped, setGrouped] = useState(false);
  const rows = rowCount(box.h);
  const m = useMemo(() => grouped ? metrics(box.h, box.w) : columnMetrics(box.h, box.w), [box.h, box.w, grouped]);
  // In brief the wall shows its landmarks and whatever the reader has open: the
  // pinned card and its neighbours, the addressed clue and every card on a walked
  // chain — all of it, from the first step, so stepping never re-lays the board.
  // Keyed on the ids as a string, not on the route object: a step rewrites
  // route.clue, and the wall must not be laid out again for the same set.
  const keepKey = [pinned, route.id, route.clue && route.clue.from, route.clue && route.clue.to,
    ...(pinned ? (graph.adjacency[pinned] || []).map(a => a.id) : []),
    ...(chain ? chain.flatMap((s) => [s.from, s.to]) : [])].filter(Boolean).sort().join('|');
  const visible = useMemo(() => {
    if (full) return items;
    const keep = new Set(keepKey ? keepKey.split('|') : []);
    return items.filter((e) => e.landmark || keep.has(e.id));
  }, [items, full, keepKey]);
  // On a wide screen the panel is a rail down the right edge and takes that much
  // of the frame from the board; on a narrow one it is a sheet and takes none.
  const railMode = box.w >= 900;
  const RAIL_W = railMode ? (fileOpen ? Math.min(760, Math.round(box.w * 0.58)) : Math.min(440, Math.round(box.w * 0.36))) : 0;
  // Wait for the synchronous frame measurement before placing any prints.
  // This avoids drawing a desktop-sized wall and removing it on a phone.
  const board3 = useMemo(() => {
    const cards = box.w ? visible : [];
    return grouped ? layout(cards, m) : columns(cards, m, rows);
  }, [box.w, visible, m, rows, grouped]);
  const positions = useMemo(() => Object.fromEntries(board3.nodes.map((n) => [n.event.id, n])), [board3]);
  // The graph and keyboard order always cover the entire record. Expensive
  // prints, date labels and SVG curves only need to cover the viewport plus
  // a margin for fast pans. Advance by a block, never by individual pixels.
  const [scrollBlock, setBlock] = useState<number | null>(null);
  const initialX = positions[route.id || route.clue?.to || '']?.x || 0;
  const block = scrollBlock ?? Math.floor(Math.max(0, initialX - box.w / 2) / BLOCK_WIDTH);
  const drawLeft = (block - 2) * BLOCK_WIDTH;
  const drawRight = (block + 3) * BLOCK_WIDTH + box.w;
  const drawAt = (x: number) => x >= drawLeft && x <= drawRight;
  const dates = useMemo(() => grouped ? [] : columnDates(board3.nodes, rows), [grouped, board3, rows]);
  const bands = useMemo(() => grouped ? THREADS : Array.from({ length: rows }, (_, i) =>
    ({ id: String(i), label: 'Row ' + (i + 1) })), [grouped, rows]);
  // The wall in order of time, for the keyboard; and lane by lane, for the
  // groups a screen reader names.
  const order = useMemo(() => inTime(board3.nodes), [board3.nodes]);
  const lanes = useMemo(() => bands.map((t, i) => board3.nodes.filter(n => grouped
    ? n.event.thread === t.id : Math.floor((n.top - m.ruler) / m.lane) === i)), [bands, board3.nodes, grouped, m]);

  // The wall is one Tab stop, not one per card: the card the reader last
  // focused, pinned or stepped to, and until there is one, the first card in
  // view. The arrow keys move between the rest (onWallKey).
  const [stop, setStop] = useState<string | null>(null);
  const [firstSeen, setFirstSeen] = useState<string | null>(null);
  const chosen = !!(stop && positions[stop]);
  const tabStop = chosen ? stop : firstSeen && positions[firstSeen] ? firstSeen : order.length ? order[0].event.id : null;
  // Read by onScroll, which follows the first card in view only while it is
  // the stop. Once a reader chooses a card, focus stays put while panning.
  const followView = useRef<boolean>(true);
  followView.current = !chosen;
  // The year and place a run of ↑ ↓ began at, and the card it last landed on.
  const aim = useRef<(Aim & { at: string }) | null>(null);

  // A string is coloured by the category of the event it leaves — the kind of thing
  // that did the causing — so the web reads as a mix of forces, not one red tangle.
  const strings = useMemo(() => graph.edges
    .filter((l) => positions[l.from] && positions[l.to])
    .map((l) => {
      const src = graph.index[l.from];
      const dst = graph.index[l.to];
      const cat = (src && src.category) || 'research';
      return {
        ...l, cat,
        // A string into a scenario is drawn dashed, like every manila element:
        // it argues for something that has not happened.
        future: !!(dst && dst.future),
        tone: grouped ? accent(cat, 0) : '#e83d33',
        lit: grouped ? 'oklch(0.88 0.17 ' + catHue(cat) + ')' : '#ff8274',
        ...stringPath(positions[l.from], positions[l.to], m.gutter)
      };
    }), [graph.edges, graph.index, positions, m.gutter, grouped]);

  const current = chain && chain.length ? chain[Math.min(step, chain.length - 1)] : null;
  const chainIds = chain ? [...new Set(chain.flatMap((s) => [s.from, s.to]))] : null;
  const focusId = chain ? null : (pinned || hover);
  // The drawer opens for a card that was clicked, never for one the pointer
  // is only passing over: a hover lights the card and its strings on the wall
  // and leaves the drawer shut, so moving across the board does not throw a
  // panel up under the pointer.
  const openId = chain ? null : pinned;
  const active = chain ? chainIds : (focusId ? [focusId, ...(graph.adjacency[focusId] || []).map((a) => a.id)] : null);
  // A walked lead: the ladder is drawn through its rungs in the lead's own hue,
  // and every rung card wears its number.
  const lead = current && current.lead ? leadById[current.lead] : null;
  const ladder = useMemo(() => {
    if (!lead) return null;
    const rungs = lead.rungs.map((r, i) => ({ ...r, n: i + 1, p: positions[r.event] })).filter((r) => r.p);
    const segs = rungs.slice(1).map((r, i) => ({ from: rungs[i], to: r, ...stringPath(rungs[i].p, r.p, m.gutter) }));
    return { rungs, segs, tone: 'oklch(0.82 0.13 ' + lead.hue + ')' };
  }, [lead, positions, m.gutter]);

  /**
   * Pan the board to a position along an eased curve driven by requestAnimationFrame.
   *
   * The browser's own smooth scrolling was not good enough here: its speed is not
   * ours to choose, it is silently dropped in a throttled tab, and the fallback
   * that guaranteed arrival snapped the board to the target 600ms in — which on a
   * long pan meant yanking it mid-flight. This is time-based, so a tab that
   * comes back from the background simply lands at the end instead of stalling,
   * and it is cancelled the moment the reader takes over with a drag or a wheel.
   * Honours prefers-reduced-motion by jumping straight there.
   */
  const panAnim = useRef<number | null>(null);
  /** Whether the pan under way moves the height as well as the width. */
  const panDown = useRef<boolean>(false);
  /** Where the pan under way will leave the canvas. */
  const panGoal = useRef<{ left: number; top: number }>({ left: 0, top: 0 });
  const railInset = useRef<number>(0);
  // The room past the wall's right end, on a desk. The rail stands over the
  // right of the frame, so a card near the end of the record could be brought
  // no further than the end of the canvas — under the rail — and never to the
  // middle of what the rail leaves. A card sent to the middle is given the
  // room it needs past the end (middleOf), and the lanes run on into it. It
  // is written to the lanes, not rendered: a pan is clamped to the canvas's
  // width the moment it starts, so the room must be there first. Only a card
  // sent to the middle makes room, so the wall at rest ends where the record
  // does. It is kept while anything is open, and given back once nothing is
  // (trimRoom). A phone has no rail and no room.
  const endRoom = useRef<number>(0);
  const lanesRef = useRef<HTMLDivElement>(null);
  /** Whether anything is open on the wall, which keeps the room (set as the
   *  board renders). */
  const endHeld = useRef<boolean>(false);
  const resizeRoom = useCallback((px: number) => {
    const lanes = lanesRef.current;
    if (!lanes || px === endRoom.current) return;
    endRoom.current = px;
    lanes.style.setProperty('--end-room', px + 'px');
  }, []);
  /** Give back the room past the wall's end once nothing is open and no pan
   *  is under way: whatever of it lies beyond the frame's right edge. Never
   *  what the frame shows — the canvas never narrows under the reader, so the
   *  browser never pulls the wall back to fit — and so the rest goes as the
   *  reader pans out of it. */
  const trimRoom = useCallback(() => {
    const el = scroller.current;
    if (!el || !endRoom.current || endHeld.current || panAnim.current !== null) return;
    resizeRoom(Math.min(endRoom.current, Math.max(0, Math.ceil(el.scrollLeft + el.clientWidth - board3.width))));
  }, [board3.width, resizeRoom]);
  // How much of the frame's bottom the sheet covers on a narrow screen, and
  // the vertical room the canvas is given above and below its lanes on one:
  // half the frame each side, so any card can be brought to the middle of
  // what the sheet leaves. On a desk the lanes fit the frame and the wall
  // never moves up or down — a lit card is brought to the middle of the
  // board's width only — so there the room is nil. The lanes rest flush
  // with the top when nothing is selected.
  const sheetInset = useRef<number>(0);
  const padY = useRef<number>(0);
  // The context panel, and the block inside it that is measured.
  const panelRef = useRef<HTMLDivElement>(null);
  const panelInner = useRef<HTMLDivElement>(null);
  const [panelContentH, setPanelContentH] = useState(0);
  const cancelPan = useCallback(() => {
    if (panAnim.current !== null) { cancelAnimationFrame(panAnim.current); panAnim.current = null; }
  }, []);
  // Set once the reader pans by hand. Until then the board may re-place the
  // card the address names whenever its own geometry changes underneath it.
  const settled = useRef<boolean>(false);
  const takeOver = useCallback(() => { settled.current = true; cancelPan(); }, [cancelPan]);

  const panTo = useCallback((left: number, top?: number) => {
    const el = scroller.current;
    if (!el) return;
    cancelPan();
    const target = Math.max(0, Math.min(left, el.scrollWidth - el.clientWidth));
    // Without a top the pan is across only: the height is not touched at all,
    // frame by frame, so whatever else sets it meanwhile — the reader, or the
    // frame changing kind — keeps it.
    const down = top !== undefined;
    panDown.current = down;
    const targetTop = down ? Math.max(0, Math.min(top, el.scrollHeight - el.clientHeight)) : el.scrollTop;
    panGoal.current = { left: target, top: targetTop };
    const from = el.scrollLeft;
    const fromTop = el.scrollTop;
    const dist = target - from;
    const distTop = targetTop - fromTop;
    const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || (Math.abs(dist) < 2 && Math.abs(distTop) < 2)) { el.scrollLeft = target; if (down) el.scrollTop = targetTop; return; }

    // Both axes travel together, for the time the longer of them needs.
    const duration = panDuration(Math.max(Math.abs(dist), Math.abs(distTop)));
    const t0 = performance.now();
    const step = (now: number) => {
      const el2 = scroller.current;
      if (!el2) { panAnim.current = null; return; }
      const elapsed = now - t0;
      el2.scrollLeft = panPosition(from, from + dist, elapsed, duration);
      if (down) el2.scrollTop = panPosition(fromTop, fromTop + distTop, elapsed, duration);
      panAnim.current = elapsed < duration ? requestAnimationFrame(step) : null;
      // Landed. The last frames of the curve barely move the wall, and the
      // scroll they end on may come while the pan is still under way; so the
      // room past the wall's end it no longer needs is given back here.
      if (panAnim.current === null) trimRoom();
    };
    panAnim.current = requestAnimationFrame(step);
  }, [cancelPan, trimRoom]);

  /** Where the canvas must scroll to put a card in the middle of what the
   *  reader sees: across, the frame less the rail on a desk; and down as well
   *  where the wall has height to give — on a phone, the frame less the sheet,
   *  and on a desk too short for its lanes. `top` is null on a desk whose
   *  lanes fit, where the wall keeps its height. On a desk a card near the
   *  end of the record is given the room past it that this takes (endRoom),
   *  before any pan to it is clamped to the canvas. */
  const middleOf = useCallback((id: string): { left: number; top: number | null } | null => {
    const el = scroller.current;
    const p = positions[id];
    if (!el || !p) return null;
    const left = p.x - (el.clientWidth - railInset.current) / 2;
    const need = Math.ceil(left + el.clientWidth - board3.width);
    if (railInset.current && need > endRoom.current) resizeRoom(need);
    return {
      left,
      top: padY.current || !m.fits ? padY.current + p.top + m.cardH / 2 - (el.clientHeight - sheetInset.current) / 2 : null
    };
  }, [positions, m.cardH, m.fits, board3.width, resizeRoom]);

  useEffect(() => cancelPan, [cancelPan]);

  /** A step of a walk: the card it arrives at — the one lit — goes to the
   *  middle of what the reader sees, on a desk and on a phone alike. */
  const centre = useCallback((stepData: Step | null) => {
    if (!stepData) return;
    const at = middleOf(stepData.to);
    if (!at) return;
    const a = positions[stepData.from], b = positions[stepData.to];
    const room = (scroller.current?.clientWidth || 0) - railInset.current;
    const fits = a && b && Math.abs(b.x - a.x) + m.cardW + 36 <= room;
    panTo(fits ? (a.x + b.x - room) / 2 : at.left, at.top ?? undefined);
  }, [middleOf, panTo, positions, m.cardW]);

  /** A card that takes keyboard focus must be in view. Tab lets the browser
   *  scroll it into the frame, but not out from under the rail or the sheet;
   *  an arrow key moves focus without scrolling at all, and the wall pans
   *  instead, on its own curve. A card out of view goes to the middle of what
   *  the panel leaves — across only, on a desk whose lanes fit. It is judged
   *  by where a pan under way will leave the wall, so a key pressed mid-pan
   *  does not start the pan again for a card that pan will show, and a new
   *  pan across keeps the height that one was bound for. */
  const keepVisible = useCallback((id: string) => {
    const el = scroller.current;
    const p = positions[id];
    const at = middleOf(id);
    if (!el || !p || !at) return;
    const running = panAnim.current !== null;
    const view = running ? panGoal.current : { left: el.scrollLeft, top: el.scrollTop };
    const across = p.x - m.cardW / 2 < view.left || p.x + m.cardW / 2 > view.left + el.clientWidth - railInset.current;
    const y = padY.current + p.top;
    const top = at.top !== null && (y < view.top || y + m.cardH > view.top + el.clientHeight - sheetInset.current) ? at.top : undefined;
    if (across || top !== undefined) panTo(across ? at.left : view.left, top !== undefined ? top : running && panDown.current ? view.top : undefined);
  }, [positions, middleOf, panTo, m.cardW, m.cardH]);
  const onFocusCard = useCallback((id: string) => { setStop(id); keepVisible(id); }, [keepVisible]);

  /** Bring one card to the middle of what the panel leaves visible. */
  const panToCard = useCallback((id: string) => {
    const at = middleOf(id);
    if (at) panTo(at.left, at.top ?? undefined);
  }, [middleOf, panTo]);

  /** The same, at once: for arriving on the board, where a flight across ninety
   *  years from the left edge would be a spectacle, not a transition. */
  const placeCard = useCallback((id: string) => {
    const el = scroller.current;
    const at = middleOf(id);
    if (!el || !at) return;
    cancelPan();
    el.scrollLeft = at.left;
    if (at.top !== null) el.scrollTop = Math.max(0, Math.min(at.top, el.scrollHeight - el.clientHeight));
  }, [middleOf, cancelPan]);

  // A card opened in brief that is not yet on the wall is laid out on the next
  // render; the pan to it waits for its position.
  const pendingPan = useRef<string | null>(null);
  const wantCentre = useRef<Step | null>(null);
  const clearSelection = useCallback(() => {
    pendingPan.current = null;
    wantCentre.current = null;
    applied.current = '';
    setChain(null);
    setHover(null);
    setPinned(null);
    setFileOpen(false);
  }, []);
  const focusCard = useCallback((id: string) => {
    setChain(null);
    setHover(null);
    // The file stays open across cards: a name clicked inside one dossier
    // opens the next dossier in the same drawer, so digging never leaves the wall.
    setPinned(id);
    applied.current = id;
    navigate({ id, clue: null, lead: null, rung: null }, true);
    // Never from this render's positions: clearing a chain or opening a card
    // in brief re-lays the wall, and the pan must use the layout that results.
    pendingPan.current = id;
  }, [navigate]);
  useEffect(() => {
    const id = pendingPan.current;
    if (id && positions[id]) { pendingPan.current = null; panToCard(id); }
  });

  /** Close whatever the panel holds and hand focus back to the card it opened
   *  from, so a keyboard reader is never dropped on <body>. */
  const leave = useCallback(() => {
    const back = pinned || (chain && chain.length ? chain[Math.min(step, chain.length - 1)].to : null);
    clearSelection();
    navigate({ clue: null, id: null, lead: null, rung: null }, true);
    // With nothing selected the lanes rest flush with the top again (on a
    // desk they never left it, and this only stops a pan still under way).
    if (scroller.current) panTo(scroller.current.scrollLeft, padY.current);
    // In brief a card that was only on the wall because it was open leaves it
    // now; focus goes to the scrubber instead of being dropped on <body>.
    // The card is judged against the whole frame: the sheet is going.
    const stays = back && graph.index[back] && (full || graph.index[back].landmark);
    const el = stays ? document.getElementById('card-' + back) : scrubRef.current;
    sheetInset.current = 0;
    if (el) el.focus({ preventScroll: true });
  }, [pinned, chain, step, navigate, full, graph.index, panTo, clearSelection]);

  /** Put a walked chain on the board at one of its steps, and pan to it. */
  // The step to centre on is remembered and centred after the render that
  // places it: a chain opened in brief may add cards to the wall, and a pan
  // computed from the positions before that render would miss them.
  const showChain = useCallback((steps: Step[], index: number, replaceUrl: boolean) => {
    setPinned(null);
    setHover(null);
    setFileOpen(false);
    setChain(steps);
    setStep(index);
    setSaid(null);
    applied.current = keyOf(steps[index]);
    wantCentre.current = steps[index];
    if (replaceUrl) navigate(patchOf(steps[index]), true);
  }, [navigate]);
  useEffect(() => {
    const s = wantCentre.current;
    if (!s || !positions[s.from] || !positions[s.to]) return;
    wantCentre.current = null;
    centre(s);
  });

  /** Walk a lead from one of its rungs. */
  const openLead = useCallback((id: string, rung?: number | null) => {
    const l = leadInFull(id);
    if (!l) return;
    const steps = leadChain(graph, l);
    if (!steps.length) return;
    const index = Math.max(0, Math.min(steps.length - 1, (rung || 1) - 1));
    showChain(steps, index, true);
  }, [graph, showChain]);

  /** Open one specific string as a walked clue. buildChain only ever follows the
   *  first-authored link at each hop, so without naming the parent, a share of
   *  the strings could not be reached from any click at all. */
  const openClue = useCallback((from: string, to: string) => {
    const built = buildChain(graph, to, from);
    const index = built.steps.findIndex((s) => s.from === from && s.to === to);
    if (index >= 0) showChain(built.steps, index, true);
  }, [graph, showChain]);

  const openChain = useCallback((id: string, atStep?: number | null) => {
    const built = buildChain(graph, id);
    if (!built.steps.length) { focusCard(id); return; }
    showChain(built.steps, typeof atStep === 'number' ? atStep : built.start, true);
  }, [graph, showChain, focusCard]);

  // The board's geometry, as a stamp: it changes when the frame is measured or
  // resized, and a placement made before that is made again after it.
  const geometry = board3.width + '×' + m.lane + '×' + RAIL_W;

  // Leaving the board remembers where it was; coming back without an address
  // returns there once the frame is measured.
  // (Read from a ref kept by onScroll: by the time the cleanup runs the canvas
  // has left the DOM and measures as nothing.)
  const fraction = useRef<number | null>(null);
  useEffect(() => () => { if (fraction.current !== null) lastFraction = fraction.current; }, []);
  const restoredAt = useRef<string>('');
  useEffect(() => {
    const el = scroller.current;
    if (!el || route.id || route.clue || route.lead || lastFraction === null || settled.current || restoredAt.current === geometry) return;
    restoredAt.current = geometry;
    el.scrollLeft = lastFraction * (el.scrollWidth - endRoom.current - el.clientWidth);
  }, [route.id, route.clue, route.lead, geometry]);

  // Deep links: ?id=… opens a card, ?clue=a>b opens the walkthrough at that string.
  // The board is laid out once with a guessed frame and again when the frame is
  // measured, so a card placed on the first pass can end up under the rail on the
  // second. The placement is therefore repeated whenever the geometry changes —
  // until the reader pans by hand, after which the view is theirs.
  const placedAt = useRef<string>('');
  useLayoutEffect(() => {
    if (!box.w) return;
    const key = route.lead ? 'lead:' + route.lead + ':' + (route.rung || 1) : route.clue ? route.clue.from + '>' + route.clue.to : route.id || '';
    // Filters and browser history can change the address without going
    // through the panel's own Close button.
    if (!key) {
      if (applied.current || pinned || chain) clearSelection();
      return;
    }
    // A path can cross topics. Give an explicit destination priority over
    // a filter inherited from a previous page or a shared address.
    if ((route.category !== 'all' || route.query) && (route.lead || route.clue ||
      (route.id && graph.index[route.id] && !positions[route.id]))) {
      navigate({ category: 'all', query: '' }, true);
      return;
    }
    if (!board3.nodes.length) return;
    const fresh = key !== applied.current;
    if (!fresh && (settled.current || placedAt.current === geometry)) return;
    applied.current = key;
    placedAt.current = geometry;
    if (fresh) settled.current = false;
    // Only the geometry moved under an address the board has already answered:
    // put the same step or card back in view. Rebuilding the chain here would
    // walk from the current step's first-authored parent and could hand the
    // reader a different chain than the one they were stepping.
    if (!fresh) {
      if (current) centre(current);
      else if (pinned && positions[pinned]) placeCard(pinned);
      return;
    }
    if (route.lead) {
      const l = leadInFull(route.lead);
      const steps = l ? leadChain(graph, l) : [];
      if (steps.length) { showChain(steps, Math.max(0, Math.min(steps.length - 1, (route.rung || 1) - 1)), false); return; }
      navigate({ lead: null, rung: null }, true);
      return;
    }
    if (route.clue) {
      const built = buildChain(graph, route.clue.to, route.clue.from);
      const index = built.steps.findIndex((s) => s.from === route.clue!.from && s.to === route.clue!.to);
      if (index >= 0) { showChain(built.steps, index, false); return; }
      // A clue that names no string on the board still names a card: land there
      // rather than on empty cork, and let the address say what was found.
      if (positions[route.clue.to]) {
        setPinned(route.clue.to);
        placeCard(route.clue.to);
        navigate({ id: route.clue.to, clue: null }, true);
      }
      return;
    }
    if (route.id && positions[route.id]) {
      setChain(null);
      setFileOpen(false);
      setPinned(route.id);
      placeCard(route.id);
    }
  }, [box.w, route.id, route.clue, route.lead, route.rung, route.category, route.query, graph, positions, board3.nodes.length, geometry, showChain, placeCard, navigate, current, pinned, chain, clearSelection, centre]);

  // Brief and full lay the axis out differently — a hundred cards more or fewer
  // warp it by thousands of pixels — so a switch puts back what the reader was
  // looking at: the open card, the current step, or else the year at the head
  // of the frame.
  const headYear = useRef<number | null>(null);
  const wasFull = useRef<boolean>(full);
  const wasGrouped = useRef(grouped);
  useEffect(() => {
    if (wasFull.current === full && wasGrouped.current === grouped) return;
    wasGrouped.current = grouped;
    wasFull.current = full;
    const el = scroller.current;
    if (!el) return;
    cancelPan();
    if (current) { centre(current); return; }
    if (pinned && positions[pinned]) { placeCard(pinned); return; }
    if (headYear.current !== null) {
      el.scrollLeft = Math.max(0, board3.xOf(headYear.current) - Math.min(el.clientWidth * 0.4, 380));
      onScroll();
    }
  }, [full, grouped]); // eslint-disable-line react-hooks/exhaustive-deps

  // Filtering a 4200px board to five cards used to leave you staring at empty
  // cork, with the results somewhere off-screen. Changing a filter now pans to
  // the first surviving card.
  const filterKey = route.category + '|' + route.query;
  const lastFilter = useRef<string>(filterKey);
  useEffect(() => {
    if (filterKey === lastFilter.current) return;
    lastFilter.current = filterKey;
    if (route.id || route.clue || route.lead) return;
    setHover(null);
    setStop(null);
    const el = scroller.current;
    if (!el || !board3.nodes.length) return;
    const first = board3.nodes.reduce((a, n) => (n.x < a.x ? n : a), board3.nodes[0]);
    panTo(first.x - el.clientWidth * 0.28, padY.current);
  }, [filterKey, route.id, route.clue, route.lead, board3.nodes, panTo]);

  // Closing a panel can remove non-highlighted neighbours. Look up the
  // destination after that layout change so the jump lands on the right year.
  const [jumpYear, setJumpYear] = useState<number | null>(null);
  useEffect(() => {
    if (!jumpYear || pinned || chain) return;
    const target = order.find(n => jumpYear > NOW ? n.event.future : n.event.year >= jumpYear) || order.at(-1);
    if (target) {
      setStop(target.event.id);
      panTo(Math.max(0, target.x - m.cardW * .78), padY.current);
    }
    setJumpYear(null);
  }, [jumpYear, pinned, chain, order, m.cardW, panTo]);

  // A step redraws the panel in place, so the control the reader stepped with —
  // Previous, Next, a row of the chain, or wherever focus was when an arrow key
  // did it — keeps focus. Which element in the panel held it is noted all the
  // same: a step can take a control away (a source link on a card that has
  // none, the string a rung lacks), and then the panel starts again at its
  // heading, never <body>.
  const steppedFrom = useRef<Element | null>(null);
  // Focus that stays put says nothing, though: Next is still Next, and a
  // screen reader hears no step at all. So the step is noted in words as well,
  // where it lands, for the live region to say once the step is drawn.
  const stepWords = useRef<string | null>(null);
  /** Go to one step of the walked chain. The step already shown is put back in
   *  the middle of what the reader sees. */
  const jump = useCallback((index: number) => {
    if (!chain || !chain[index]) return;
    if (index !== step) {
      const had = document.activeElement;
      steppedFrom.current = had && panelRef.current && panelRef.current.contains(had) ? had : null;
      stepWords.current = saidOf(graph, chain, index);
    }
    setStep(index);
    applied.current = keyOf(chain[index]);
    navigate(patchOf(chain[index]), true);
    wantCentre.current = chain[index];
  }, [chain, step, navigate, graph]);
  const move = useCallback((delta: number) => {
    if (!chain) return;
    const next = Math.min(chain.length - 1, Math.max(0, step + delta));
    if (next !== step) jump(next);
  }, [chain, step, jump]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // The search field owns its own keys, and so does the header's sheet.
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      if (t && t.closest && t.closest('dialog, [role="dialog"]')) return;
      if (e.key === 'Escape') {
        // One layer per press: the file, then a chain, then a pinned card, then a preview.
        if (fileOpen) { setFileOpen(false); return; }
        if (chain) { leave(); return; }
        if (pinned) { leave(); return; }
        setHover(null);
      }
      if (chain && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); move(e.key === 'ArrowRight' ? 1 : -1); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [chain, move, pinned, leave, fileOpen]);

  // A card pinned — by a click, a link in the panel or the address — is where
  // the wall's Tab stop rests, and so is the card a walk has reached. A step
  // taken with ← → from the wall takes the keyboard with it: the card that
  // holds focus is always the one Tab stop.
  useEffect(() => { if (pinned) setStop(pinned); }, [pinned]);
  const walkedTo = current ? current.to : null;
  useEffect(() => {
    if (!walkedTo) return;
    setStop(walkedTo);
    const had = document.activeElement;
    const el = isCard(had) && had.dataset.card !== walkedTo ? document.getElementById('card-' + walkedTo) : null;
    if (el) el.focus({ preventScroll: true });
  }, [walkedTo]);

  const onScroll = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    // The scrubber, the header's bar and the place remembered for coming back
    // measure the canvas less the room past the wall's end on a desk
    // (endRoom): that room is not more of the record, and their readings must
    // not shift as it comes and goes. Panned into it, they read the end.
    const span = el.scrollWidth - endRoom.current;
    const max = span - el.clientWidth;
    const left = el.scrollLeft;
    setBlock(Math.floor(Math.max(0, left) / BLOCK_WIDTH));
    const along = Math.min(left, max);
    const right = left + el.clientWidth;
    const fr = (x: number) => Math.min(1, Math.max(0, (x - PAD) / (board3.width - PAD * 2)));

    // Read the years off the cards in view. Where a lane has been pushed past its
    // year positions, the x->year map lies; the cards themselves do not.
    const seen = board3.nodes.filter((n) => n.x + m.cardW / 2 > left && n.x - m.cardW / 2 < right);
    let lo: number, hi: number;
    if (seen.length) {
      lo = Infinity; hi = -Infinity;
      seen.forEach((n) => { if (n.event.year < lo) lo = n.event.year; if (n.event.year > hi) hi = n.event.year; });
    } else {
      lo = yearAtFraction(fr(left)); hi = yearAtFraction(fr(right));
    }
    // State only when the readout would actually change: a scroll frame that
    // stays inside the same years must not re-render the board.
    setViewport((v) => (v[0] === lo && v[1] === hi ? v : [lo, hi]));
    // Until the reader chooses a card, Tab lands on the first one in view.
    if (followView.current) {
      const first = firstInView(order, left, m.cardW);
      const id = first ? first.event.id : null;
      setFirstSeen((v) => (v === id ? v : id));
    }

    fraction.current = max > 0 ? along / max : 0;
    if (thumbRef.current) {
      thumbRef.current.style.left = (along / span * 100).toFixed(2) + '%';
      thumbRef.current.style.width = Math.max(4, el.clientWidth / span * 100).toFixed(2) + '%';
    }
    if (scrubRef.current) scrubRef.current.setAttribute('aria-valuenow', String(Math.round(along / span * 100)));

    if (onYear) {
      const head = left + Math.min(el.clientWidth * 0.4, 380);
      let nearest = null as Node | null;
      board3.nodes.forEach((n) => { if (!nearest || Math.abs(n.x - head) < Math.abs(nearest.x - head)) nearest = n; });
      headYear.current = nearest ? nearest.event.year : yearAtFraction(fr(head));
      onYear(String(headYear.current), fraction.current);
    }
    trimRoom();
  }, [board3.width, board3.nodes, m.cardW, onYear, order, trimRoom]);

  useEffect(() => { if (box.w) onScroll(); }, [onScroll, box.w]);

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const el = scroller.current;
    if (!el) return;
    takeOver();
    const startX = e.clientX;
    const startLeft = el.scrollLeft;
    dragged.current = false;
    el.setAttribute('data-grabbing', 'true');
    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      if (Math.abs(dx) > 4) dragged.current = true;
      el.scrollLeft = startLeft - dx;
      onScroll();
    };
    // `pointercancel` as well as `pointerup`: the browser takes a gesture back
    // whenever it decides the touch was really a scroll or a system edge swipe,
    // and it fires no pointerup when it does. Without this the move listener
    // stayed bound and the next touch jumped the wall by the distance between
    // the abandoned gesture and the new one.
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      el.removeAttribute('data-grabbing');
      setTimeout(() => { dragged.current = false; }, 40);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  // Wheel turns vertical scrolling into horizontal panning. React registers
  // onWheel as a passive listener, inside which preventDefault is a no-op that
  // logs an error on every tick — so this is attached natively, non-passive.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      takeOver();
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      const max = el.scrollWidth - el.clientWidth;
      if ((delta < 0 && el.scrollLeft > 0) || (delta > 0 && el.scrollLeft < max)) {
        e.preventDefault();
        el.scrollLeft = Math.min(max, Math.max(0, el.scrollLeft + delta));
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [takeOver]);

  const onScrub = (e: ReactPointerEvent<HTMLDivElement>) => {
    takeOver();
    const track = e.currentTarget;
    const pan = (ev: { clientX: number }) => {
      const rect = track.getBoundingClientRect();
      const el = scroller.current;
      if (!el) return;
      // The track is the canvas less the room past its end, as the thumb's
      // is (onScroll).
      el.scrollLeft = Math.max(0, ((ev.clientX - rect.left) / rect.width) * (el.scrollWidth - endRoom.current) - el.clientWidth / 2);
      onScroll();
    };
    pan(e);
    // Same as the wall's own pan: a gesture the browser takes back fires no
    // pointerup, and a scrub left listening follows the next touch anywhere.
    const up = () => {
      window.removeEventListener('pointermove', pan);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
    window.addEventListener('pointermove', pan);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  // One identity, so the memoised cards are not re-rendered on every render.
  const clickCard = useCallback((event: Event) => {
    if (dragged.current) return;
    focusCard(event.id);
  }, [focusCard]);
  const hoverable = canHover && !chain && !pinned;

  /** The arrow keys on the wall (layout.ts says where each goes). Focus moves
   *  without scrolling, and the card's focus pans the wall if it must. A run
   *  of ↑ ↓ keeps aiming at the year it began from, so ↓ then ↑ returns. */
  const onWallKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const asked = MOVES[e.key];
    const id = isCard(e.target) ? e.target.dataset.card : undefined;
    const here = id ? positions[id] : undefined;
    if (!asked || !id || !here || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    // During a walk ← and → are the walk's: the window's listener steps it.
    if (chain && (asked === 'earlier' || asked === 'later')) return;
    // Handled or not, the key must not scroll the canvas under the card.
    e.preventDefault();
    const vertical = asked === 'up' || asked === 'down';
    const from = vertical && aim.current && aim.current.at === id ? aim.current : { year: here.event.year, x: here.x, at: id };
    const next = seek(board3.nodes, id, asked, from);
    aim.current = vertical ? { ...from, at: next || id } : null;
    const el = next && next !== id ? document.getElementById('card-' + next) : null;
    if (el) el.focus({ preventScroll: true });
  };

  // The one first-time hint the board gives. Keys are only offered where a
  // keyboard is likely — a phone reader would only wonder where the arrows are.
  const keys = canHover ? ' · ← → to step · Esc to close' : '';
  const hint = chain
    ? (lead ? 'Following a lead · ' + lead.title : 'Walking a chain') + keys
    : openId
      ? 'Card selected · ' + ((graph.adjacency[openId] || []).length) + ' strings attached'
      : graph.edges.length + ' connections · select a card to follow its threads';


  const panelOpen = !!box.w && !!(current || openId);
  // The room past the wall's end is kept while anything is open, and given
  // back once nothing is.
  endHeld.current = panelOpen;
  useEffect(() => { if (!panelOpen) trimRoom(); }, [panelOpen, trimRoom]);
  /** Start the panel again at its top and give focus to the heading there: the
   *  card's title, the walk's place along its chain, the file's card. The panel
   *  has been scrolled to it, so the focus itself scrolls nothing. */
  const toHeading = useCallback(() => {
    const el = panelRef.current;
    if (!el) return;
    el.scrollTop = 0;
    const h = el.querySelector<HTMLElement>('h1, h2, h3') || el.querySelector<HTMLElement>('[data-file-title]');
    if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  }, []);
  // Whenever what the panel holds is replaced — a card pinned, a walk begun from
  // a card, a string or a lead, a rung's card opened, the file opened or closed,
  // a link followed inside it — the panel starts at its heading. A control in
  // the panel that did it went with what it replaced, and focus fell to <body>;
  // now the next Tab goes on into what replaced it, and a screen reader hears
  // what is in hand. Escape still hands focus back to the card. A step along a
  // chain replaces none of these, and a hover preview is never given focus.
  useEffect(() => {
    if (panelOpen) toHeading();
  }, [panelOpen, chain, pinned, fileOpen, toHeading]);
  // After a step (noted by jump, above) the reader hears one thing, never two.
  // A step that took away the control which held focus starts the panel at its
  // heading, and a screen reader reads the heading, as when a walk begins; the
  // live region is emptied, so it neither talks over the heading nor holds
  // words the next step might need to say again. Any other step leaves focus
  // where it was, and the live region says where the step landed.
  useEffect(() => {
    const had = steppedFrom.current;
    const words = stepWords.current;
    steppedFrom.current = null;
    stepWords.current = null;
    if (words === null) return;
    if (had && !had.isConnected) { toHeading(); setSaid(''); }
    else setSaid(words);
  }, [step, toHeading]);
  // There is no hover preview any more (see openId): the panel only ever
  // holds what was clicked, so it always takes the pointer.
  const preview = false;

  // The context panel is always in one place, whatever card is selected and
  // whether it was hovered or clicked. On a wide screen it is a rail down the
  // right edge that never covers a lane. On a narrow one it is a sheet at the
  // bottom with three heights — a peek strip that only says what is selected,
  // half the frame, and nearly all of it — pulled between them by its handle,
  // so the wall is never covered unless the reader asks for it.
  // The rail, and the sheet's larger heights, are exactly as tall as what they
  // hold, up to the cap, and scroll past it. Never a fixed block with dead
  // space under short content, and never a snap between sizes: the height is
  // measured and the change is animated.
  const PEEK_H = 58;
  const halfRoom = Math.max(180, box.h - Math.ceil(m.cardH * 1.1) - 22);
  const CAP = { half: Math.min(halfRoom, Math.max(180, Math.round(shellH * 0.46))), full: Math.max(240, Math.round(shellH * 0.8)) };
  const [sheet, setSheet] = useState<Stop>('half');
  // The sheet is always its full height and is slid down by what is not shown,
  // so pulling it moves a transform — composited, no layout per frame — and
  // the content below the fold is reachable by scroll because the inner block
  // carries that much padding.
  const stopH = (which: Stop): number => (which === 'peek' ? PEEK_H : Math.min(CAP[which], Math.max(PEEK_H, panelContentH || CAP[which])));
  const shown = railMode ? 0 : stopH(sheet);
  // The sheet opens at half, or at full for the file (the effect below sets
  // it); a card centred on the render that opens it is centred against that
  // stop, not the one the sheet was last left at.
  const wasOpen = useRef<boolean>(false);
  const stopAhead: Stop = fileOpen ? 'full' : (panelOpen && !wasOpen.current ? 'half' : sheet);
  sheetInset.current = railMode || !panelOpen ? 0 : stopH(stopAhead);
  padY.current = railMode ? 0 : Math.round(box.h / 2);
  // With nothing selected the lanes rest flush with the frame's top: the room
  // above them is only ever used to bring a card to the middle.
  useEffect(() => {
    const el = scroller.current;
    if (el && !panelOpen && !route.id && !route.clue && !route.lead) el.scrollTop = padY.current;
  }, [box.h, railMode, panelOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  // When the frame changes kind — rail to sheet or back — the room above the
  // lanes comes or goes under whatever is open, so it is placed again, whether
  // or not the reader had panned by hand: the view they had is gone anyway.
  const wasRail = useRef<boolean>(railMode);
  useEffect(() => {
    if (wasRail.current === railMode) return;
    wasRail.current = railMode;
    // A phone has no room past the wall's end (its lanes stop with the
    // record); a desk makes its own afresh.
    if (!railMode) resizeRoom(0);
    const el = scroller.current;
    if (!el) return;
    // The height goes to its rest for the new kind — the lanes flush on a
    // rail, the sheet's room above them on a phone — and then what is open
    // is placed again. A pan across is left running; one that was moving the
    // height is stopped, its target gone.
    if (panDown.current) cancelPan();
    el.scrollTop = padY.current;
    if (current) centre(current);
    else if (pinned && positions[pinned]) placeCard(pinned);
  }, [railMode]); // eslint-disable-line react-hooks/exhaustive-deps
  // The sheet slides in by the same transform it is pulled with: it mounts
  // below the frame and moves up on the next frame. (A keyframe animation
  // would do — but one that ends on `transform: none` and fills forwards
  // would pin the sheet there, over the transform the drag writes.)
  const [sheetIn, setSheetIn] = useState(false);
  useEffect(() => {
    if (!panelOpen || railMode) { setSheetIn(false); return undefined; }
    const id = requestAnimationFrame(() => setSheetIn(true));
    return () => cancelAnimationFrame(id);
  }, [panelOpen, railMode]);
  const PANEL_CAP = railMode ? box.frameH : CAP.full;
  const panelH = railMode ? (fileOpen ? PANEL_CAP : Math.min(PANEL_CAP, panelContentH || PANEL_CAP)) : CAP.full;
  useEffect(() => { if (!panelOpen) setPanelContentH(0); }, [panelOpen]);

  // Measure the panel's content so the panel can be exactly as tall as it.
  useEffect(() => {
    const el = panelInner.current;
    if (!el || !window.ResizeObserver) return;
    const read = () => setPanelContentH(Math.ceil(el.getBoundingClientRect().height));
    const ro = new ResizeObserver(read);
    ro.observe(el);
    read();
    return () => ro.disconnect();
  }, [panelOpen]);
  // The file's bar is measured too, as the header is for the page: the panel's
  // scroll padding must clear it, and its height is the type's, not a number
  // the board chose.
  const fileBar = useRef<HTMLDivElement>(null);
  const [fileBarH, setFileBarH] = useState(0);
  useEffect(() => {
    const el = fileBar.current;
    if (!el || !window.ResizeObserver) return;
    const read = () => setFileBarH(el.offsetHeight);
    const ro = new ResizeObserver(read);
    ro.observe(el);
    read();
    return () => ro.disconnect();
  }, [fileOpen]);
  const subject = current ? positions[current.to] : (openId ? positions[openId] : null);
  // The sheet opens at half, with the selected card centred in what it
  // leaves; the reader pulls it up to read, or down to the peek strip. The
  // file always takes the full height.
  const subjectId = current ? current.to : openId;
  useEffect(() => {
    if (railMode) return;
    const opening = panelOpen && !wasOpen.current;
    wasOpen.current = panelOpen;
    if (!panelOpen) return;
    if (fileOpen) { setSheet('full'); return; }
    if (opening) setSheet('half');
  }, [panelOpen, fileOpen, railMode, subjectId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!fileOpen && !railMode && sheet === 'full') setSheet('half'); }, [fileOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  // Pulling the sheet: the whole of it is the handle, as on a phone. A touch
  // that starts to move is the sheet's or the content's by the native rule
  // (sheetClaims): the content scrolls only at the top stop, or when it is
  // pulled back down from part-way through; otherwise the finger has the
  // sheet, which follows it, one transform per animation frame, and past either
  // end gives less and less — the rubber band. On release it springs to the
  // nearest of the three stops — or, after a flick, to the next stop in that
  // direction — at the speed the finger let go, so a flick carries through and
  // a slow pull settles softly. A tap on the strip toggles peek and half; a
  // tap anywhere else is the tap it was, on whatever it landed on.
  //
  // The decision is made on the first movement and never revisited, and the
  // touchmove that carries it is cancelled from a listener that can cancel it
  // (React's own is passive), so the browser's scroll never starts under a pull.
  // The pointer is only captured once the pull is a pull: capturing on the
  // press would take the click away from the button under the finger.
  const sheetDrag = useRef<SheetDrag | null>(null);
  const pulledSheet = useRef(false);
  const sheetAtTop = useRef<boolean>(false);
  sheetAtTop.current = sheet === 'full';
  const claim = (d: SheetDrag, dx: number, dy: number): Claim => {
    if (d.claimed !== null) return d.claimed;
    // A mouse gets a little slack, so a press with a wobble is still a click,
    // and a drag on text is not a selection.
    if (d.mouse && Math.abs(dx) < 6 && Math.abs(dy) < 6) return null;
    d.claimed = sheetClaims({ dx, dy, scrollTop: d.scrollTop, atTop: sheetAtTop.current, onHandle: false });
    if (d.claimed === 'sheet' && panelRef.current) {
      panelRef.current.style.transition = 'none';
      if (d.mouse) { panelRef.current.style.userSelect = 'none'; const sel = window.getSelection(); if (sel) sel.removeAllRanges(); }
    }
    return d.claimed;
  };
  useEffect(() => {
    const el = panelRef.current;
    if (!el || railMode || !panelOpen) return undefined;
    const block = (e: TouchEvent) => {
      const d = sheetDrag.current;
      if (!d || e.touches.length !== 1) return;
      const t = e.touches[0];
      if (claim(d, t.clientX - d.x0, t.clientY - d.y0) === 'sheet' && e.cancelable) e.preventDefault();
    };
    el.addEventListener('touchmove', block, { passive: false });
    return () => el.removeEventListener('touchmove', block);
  }, [railMode, panelOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  const onSheetDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (railMode || e.button !== 0) return;
    const el = panelRef.current;
    if (!el) return;
    const onHandle = !!(e.target as HTMLElement).closest('[data-sheet-handle]');
    pulledSheet.current = false;
    sheetDrag.current = {
      x0: e.clientX, y0: e.clientY, h0: shown, h: shown, moved: false, t: performance.now(), y: e.clientY, v: 0, raf: null,
      claimed: onHandle ? 'sheet' : null, scrollTop: el.scrollTop, mouse: e.pointerType === 'mouse'
    };
    if (onHandle) el.style.transition = 'none';
  };
  const onSheetMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = sheetDrag.current;
    const el = panelRef.current;
    if (!d || !el) return;
    if (claim(d, e.clientX - d.x0, e.clientY - d.y0) !== 'sheet') return;
    const now = performance.now();
    // Velocity in px/ms, smoothed, from the last few moves.
    const dt = Math.max(1, now - d.t);
    d.v = 0.6 * d.v + 0.4 * ((d.y - e.clientY) / dt);
    d.t = now; d.y = e.clientY;
    const dy = d.y0 - e.clientY;
    if (!d.moved) {
      if (Math.abs(dy) <= 6) return;
      d.moved = true;
      pulledSheet.current = true;
      // Now that it is a pull, the panel keeps the pointer past its own edges.
      try { el.setPointerCapture(e.pointerId); } catch { /* the pointer has already gone */ }
    }
    const raw = d.h0 + dy;
    d.h = raw > CAP.full ? CAP.full + rubberBand(raw - CAP.full, 20) : raw < PEEK_H ? PEEK_H - rubberBand(PEEK_H - raw, 20) : raw;
    if (d.raf === null) {
      d.raf = requestAnimationFrame(() => {
        d.raf = null;
        el.style.transform = 'translateY(' + (CAP.full - d.h) + 'px)';
      });
    }
  };
  const onSheetUp = () => {
    const d = sheetDrag.current;
    const el = panelRef.current;
    sheetDrag.current = null;
    if (!d || !el) return;
    if (d.raf !== null) cancelAnimationFrame(d.raf);
    if (d.mouse) el.style.userSelect = '';
    if (d.claimed !== 'sheet') return;
    // Let the button handle all taps and keyboard activation. Moving the sheet
    // on pointerup would send the subsequent touch click to the card behind it.
    if (!d.moved) { el.style.transition = SHEET_TRANSITION; return; }
    // A finger that stopped before lifting was not a flick.
    if (performance.now() - d.t > 80) d.v = 0;
    const stops = (['peek', 'half', 'full'] as Stop[]).map((k): [Stop, number] => [k, stopH(k)]);
    let next: Stop | null | undefined;
    if (Math.abs(d.v) > 0.45) {
      // A flick goes one stop in its direction; a slow pull lands at the nearest.
      const hit = d.v > 0 ? stops.find((st) => st[1] > d.h + 4) : stops.slice().reverse().find((st) => st[1] < d.h - 4);
      next = hit ? hit[0] : null;
    }
    if (!next) next = stops.reduce((best, st) => (Math.abs(st[1] - d.h) < Math.abs(best[1] - d.h) ? st : best))[0];
    // The finger's speed at release, in whole distances a second toward the
    // stop, held to what a spring can take; the transition end restores the
    // resting spring, which is the transition React believes the sheet holds.
    // The transform is set to exactly what React will render for the stop, and
    // React only rewrites a style whose value changed since its last render, so
    // the settle is never interrupted whether or not the stop changes.
    const dist = stopH(next) - d.h;
    const v0 = Math.abs(dist) < 1 ? 0 : Math.max(-3, Math.min(12, (d.v * 1000) / dist));
    el.style.transition = settle(v0);
    el.style.transform = 'translateY(' + (CAP.full - stopH(next)) + 'px)';
    setSheet(next);
  };
  const onSheetSettled = (e: ReactTransitionEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget && e.propertyName === 'transform' && !sheetDrag.current) e.currentTarget.style.transition = SHEET_TRANSITION;
  };
  const peekLabel = current && current.lead
    ? 'Rung ' + current.rung + ' / ' + current.of + ' · ' + (leadById[current.lead] ? leadById[current.lead].title : '')
    : current
      ? 'Clue ' + (step + 1) + ' / ' + chain!.length + ' · ' + graph.index[current.from].year + ' → ' + graph.index[current.to].year + ' ' + graph.index[current.to].title
      : openId && graph.index[openId]
        ? graph.index[openId].year + ' · ' + graph.index[openId].title
        : '';
  railInset.current = RAIL_W;
  // How wide the lanes run: on a desk, the record and whatever room past its
  // end the wall has been given (endRoom), which is written to the lanes as
  // it is made; on a phone, the record alone.
  const groundW = railMode ? 'calc(' + board3.width + 'px + var(--end-room, 0px))' : board3.width;

  return (
    <div
      ref={root}
      style={{
        height: shellH, display: 'flex', flexDirection: 'column', overflow: 'hidden',
        padding: '0 clamp(10px,1.6vw,20px) 6px', boxSizing: 'border-box'
      }}
    >
      <BoardTools dates={viewport} count={visible.length} grouped={grouped} onGroup={setGrouped}
        jump={year => {
          if (chain || pinned) navigate({ clue: null, id: null, lead: null, rung: null }, true);
          setJumpYear(year);
        }} />
      <span className="sr-only" aria-live="polite" aria-atomic="true">{chain ? (said ?? hint) : pinned ? hint : ''}</span>
      <span id="wall-keys" hidden>
        Arrow keys move between cards. Home and End go to the first and last card.
        Enter opens a card. Left and right move along an open connection.
      </span>

      <div ref={frameRef} style={{ position: 'relative', flex: 1, minHeight: 0, overflow: 'clip' }}>
        <div
          ref={scroller}
          onScroll={onScroll}
          onPointerDown={onPointerDown}
          id="board-canvas"
          className="grab"
          style={{
            position: 'absolute', inset: 0, overflowX: 'auto', overflowY: m.fits ? 'hidden' : 'auto',
            border: '1px solid rgba(243,240,234,0.12)', borderRadius: 3, touchAction: m.fits ? 'pan-x' : 'auto',
          }}
        >
          <div style={{ width: board3.width, minWidth: '100%', height: board3.height + 2 * padY.current + (railMode ? 0 : CAP.half), paddingTop: padY.current, boxSizing: 'border-box' }}>
          <div
            role="group"
            aria-label="The wall"
            aria-describedby="wall-keys"
            onKeyDown={onWallKey}
            style={{ position: 'relative', width: board3.width, height: board3.height, minWidth: '100%' }}
          >
            {/* The lanes' ground and labels, for the eye: a screen reader has
                each thread's name from the group that holds its cards. On a
                desk the ground runs on past the record into any room the wall
                has been given at its end, and is what makes the canvas that
                much wider. */}
            <div ref={lanesRef} style={{ position: 'absolute', left: 0, top: 0 }}>
            {bands.map((thread, i) => (
              <div key={thread.id} aria-hidden="true" style={{
                position: 'absolute', left: 0, top: m.ruler + i * m.lane, width: groundW, height: m.lane,
                borderTop: grouped ? '1px solid rgba(243,240,234,0.07)' : undefined,
                background: grouped && i % 2 ? 'rgba(243,240,234,0.012)' : 'transparent'
              }}>
                {/* The lane's label: pinned to the frame's left edge as the wall
                    pans, and riding with its lane as the wall scrolls. */}
                {grouped && <div style={{
                  position: 'sticky', left: 7, top: 0, display: 'inline-block', marginTop: 2, zIndex: 6, pointerEvents: 'none',
                  maxWidth: 'min(46vw,168px)', padding: '3px 7px', borderRadius: 2,
                  background: 'rgba(10,10,11,0.82)', border: '1px solid rgba(243,240,234,0.14)',
                  color: 'rgba(243,240,234,0.72)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                  font: '500 ' + (m.k < 0.55 ? 7.5 : 8.5) + 'px/1.3 ' + MONO, letterSpacing: '0.13em', textTransform: 'uppercase'
                }}>{thread.label}</div>}
              </div>
            ))}
            </div>

            {dates.filter(d => drawAt(d.x)).map(d => <div className="map-date" key={d.x} style={{ left: d.x }}>{d.label}</div>)}
            {grouped && TICKS.map((year) => (
              <div key={year}>
                <div style={{
                  position: 'absolute', left: board3.xOf(year), top: m.ruler - 6, width: 1, height: board3.height - m.ruler + 6,
                  background: year > NOW
                    ? 'repeating-linear-gradient(180deg,rgba(243,240,234,0.14) 0 3px,transparent 3px 8px)'
                    : 'rgba(243,240,234,0.06)'
                }} />
                <div style={{ position: 'absolute', left: board3.xOf(year) + 6, top: Math.max(2, m.ruler - 20), ...micro(5), letterSpacing: '0.1em', fontVariantNumeric: 'tabular-nums' }}>{year}</div>
              </div>
            ))}

            <div style={{
              position: 'absolute', left: board3.xOf(NOW + 1), top: m.ruler - 6, width: Math.max(0, board3.width - board3.xOf(NOW + 1)),
              height: board3.height - m.ruler + 6, borderLeft: '1px dashed rgba(243,240,234,0.35)',
              background: 'linear-gradient(90deg,rgba(243,240,234,0.035),transparent 60%)', pointerEvents: 'none'
            }} />

            {/* Keep unselected strings beneath readable captions. */}
            <svg style={{ position: 'absolute', inset: 0, width: board3.width, height: board3.height, overflow: 'visible', pointerEvents: 'none', zIndex: grouped ? 4 : 1 }}>
              <defs>
                {CATEGORIES.map((c) => (
                  <marker key={c.id} id={'tip-' + c.id} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6.5" markerHeight="6.5" orient="auto">
                    <path d="M0 0 L8 4 L0 8 z" style={{ fill: 'oklch(0.88 0.17 ' + c.hue + ')' }} />
                  </marker>
                ))}
              </defs>
              {strings.map((s) => {
                const from = positions[s.from].x, to = positions[s.to].x;
                // The two cubic control points lie between the pins. Keep
                // crossings even when both endpoint photos are far away.
                if (Math.max(from, to) < drawLeft || Math.min(from, to) > drawRight) return null;
                const onChain = chain ? (chainIds!.includes(s.from) && chainIds!.includes(s.to)) : (active && (s.from === focusId || s.to === focusId));
                const isStep = current && ((current.from === s.from && current.to === s.to) || (current.from === s.to && current.to === s.from));
                // Long cross-era links would cover dozens of unrelated entries.
                // Reveal their full path when either end is being inspected.
                if (!grouped && !onChain && Math.abs(to - from) > m.gap * 4.5) return null;
                return <StringPath key={s.id} s={s} strong={!!(isStep || (!chain && onChain))} onChain={!!onChain} dim={!!active} />;
              })}
              {/* The ladder: a lead's rungs joined in order, in the lead's hue,
                  dashed where the board draws no string of its own. The segment
                  into the current rung is lit. */}
              {ladder && ladder.segs.map((g) => {
                const lit = current && g.to.event === current.to && g.from.event === current.from;
                return (
                  <g key={'lead-' + g.to.event} style={{ opacity: lit ? 1 : 0.55, transition: 'opacity ' + DUR.move + 'ms ' + EASE }}>
                    {lit && <path d={g.d} style={{ fill: 'none', stroke: ladder.tone, strokeWidth: 9, opacity: 0.2, filter: 'blur(4px)' }} />}
                    <path d={g.d} style={{ fill: 'none', stroke: '#0a0a0b', strokeWidth: 4.4, strokeLinecap: 'round', opacity: 0.6 }} />
                    <path d={g.d} style={{ fill: 'none', stroke: ladder.tone, strokeWidth: lit ? 2.6 : 1.8, strokeLinecap: 'round', strokeDasharray: '2 6' }} />
                  </g>
                );
              })}
            </svg>

            {ladder && ladder.rungs.map((r) => (
              <div key={'rung-' + r.event} aria-hidden="true" style={{
                position: 'absolute', left: r.p.x - m.cardW / 2 - 6, top: r.p.top - 8, zIndex: 14, pointerEvents: 'none',
                minWidth: 20, height: 20, padding: '0 5px', borderRadius: 10, boxSizing: 'border-box',
                background: current && current.to === r.event ? ladder.tone : '#0a0a0b', color: current && current.to === r.event ? '#0a0a0b' : ladder.tone,
                border: '1px solid ' + ladder.tone, display: 'flex', alignItems: 'center', justifyContent: 'center',
                font: '500 9.5px/1 ' + MONO, letterSpacing: '0.04em', boxShadow: '0 3px 8px rgba(0,0,0,0.5)', animation: FADE, transition: STATE
              }}>{r.n}</div>
            ))}

            {strings.filter((s) => current
              ? (current.from === s.from && current.to === s.to) || (current.from === s.to && current.to === s.from)
              : grouped && active && (s.from === focusId || s.to === focusId)
            ).map((s) => (
              // The claim rides its string, above every card — a raised card
              // sits at 12, and a tag half-hidden behind it reads as a typo.
              <div key={'tag-' + s.id} style={{
                position: 'absolute', left: s.mx, top: s.my, transform: 'translate(-50%,-50%) rotate(-1.4deg)',
                zIndex: 14, pointerEvents: 'none', background: '#efe9da', color: '#17161a',
                border: '1px solid rgba(23,22,26,0.3)', boxShadow: '0 5px 12px rgba(0,0,0,0.5)', padding: '4px 7px',
                borderLeft: '3px solid ' + s.tone,
                font: '500 12px/1.3 ' + MONO, textAlign: 'center', maxWidth: 200,
                animation: FADE
              }}>{s.claim}</div>
            ))}

            {/* The cards, lane by lane: each lane a group named for its thread,
                so a screen reader names the thread as the keyboard crosses into
                it, and only the card while it moves along one. */}
            {bands.map((thread, i) => {
              const laneTop = m.ruler + i * m.lane;
              return (
                <div
                  key={'cards-' + thread.id}
                  {...(lanes[i].length ? { role: 'group', 'aria-label': thread.label } : {})}
                  style={{ position: 'absolute', left: 0, top: laneTop, width: board3.width, height: m.lane }}
                >
                  {lanes[i].map((node) => {
                    const e = node.event;
                    return (
                      <Card
                        key={e.id}
                        node={node}
                        compact={!grouped}
                        m={m}
                        draw={drawAt(node.x) || e.id === tabStop || e.id === focusId || e.id === current?.to}
                        lit={!active || active.includes(e.id)}
                        subject={current ? current.to === e.id : focusId === e.id}
                        raised={!!((current && (current.from === e.id || current.to === e.id)) || focusId === e.id)}
                        hoverable={hoverable}
                        tabbable={e.id === tabStop}
                        laneTop={laneTop}
                        onClick={clickCard}
                        onHover={setHover}
                        onFocusCard={onFocusCard}
                      />
                    );
                  })}
                </div>
              );
            })}
          </div>
          </div>
        </div>

        <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, zIndex: 6, pointerEvents: 'none' }} />

        {!visible.length && (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none', zIndex: 9 }}>
            {items.length ? (
              <div role="status" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, textAlign: 'center' }}>
                <span style={{ ...micro(5), letterSpacing: '0.14em' }}>
                  {items.length} {items.length === 1 ? 'match' : 'matches'} outside the highlights.
                </span>
                <div style={{ display: 'flex', gap: 10, pointerEvents: 'auto' }}>
                  <Btn tone="loud" onClick={() => setMode('full')}>Switch to full</Btn>
                  <Btn tone="dim" onClick={() => navigate({ category: 'all', query: '' }, true)}>Show everything</Btn>
                </div>
              </div>
            ) : (
              <Empty noun="card" route={route} navigate={navigate} style={{ padding: 0 }} />
            )}
          </div>
        )}

        {!(panelOpen && railMode) && <div style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 56, zIndex: 5, pointerEvents: 'none', background: 'linear-gradient(270deg,rgba(10,10,11,0.85),transparent)' }} />}
        {[['left', 'top'], ['right', 'top'], ['left', 'bottom'], ['right', 'bottom']].map(([x, y]) => (
          <div key={x + y} style={{
            position: 'absolute', [x]: 7, [y]: 7, width: 22, height: 22, pointerEvents: 'none', zIndex: 7,
            ['border' + (x === 'left' ? 'Left' : 'Right')]: '1px solid rgba(243,240,234,0.35)',
            ['border' + (y === 'top' ? 'Top' : 'Bottom')]: '1px solid rgba(243,240,234,0.35)'
          }} />
        ))}

        {panelOpen && (
          <div
            ref={panelRef}
            role="complementary"
            aria-label="Card context"
            // A preview is a glance, and goes when its card loses focus — so
            // it is out of reach of Tab as well as of the pointer: Tab from
            // the wall goes on past it, not into a panel that closes under it.
            // Enter pins the card, and the panel is the reader's to enter.
            inert={!!preview}
            // Whatever the reader does inside the panel stays inside it. A wheel
            // or a finger that reaches the end of the panel's text must not carry
            // on into the canvas behind it, on any device.
            onWheel={(e) => e.stopPropagation()}
            onTouchMove={(e) => e.stopPropagation()}
            onTransitionEnd={onSheetSettled}
            onPointerDown={onSheetDown}
            onPointerMove={onSheetMove}
            onPointerUp={onSheetUp}
            onPointerCancel={onSheetUp}
            style={{
              position: 'absolute', zIndex: 22, height: railMode ? (panelContentH ? panelH : 'auto') : panelH, maxHeight: PANEL_CAP,
              transition: railMode
                ? (panelContentH ? 'height ' + DUR.move + 'ms ' + EASE : 'none')
                : SHEET_TRANSITION,
              ...(railMode
                ? { top: 0, right: 0, width: RAIL_W, border: '1px solid rgba(243,240,234,0.14)', borderTop: 'none', borderRight: 'none', borderBottomLeftRadius: 3, animation: 'slideInRight ' + DUR.base + 'ms ' + EASE + ' both',
                    // The file's bar stays at the top of the rail as the file
                    // scrolls, and a control that keyboard focus brings in from
                    // above was laid against the top of the panel, under the
                    // bar, out of sight. The padding keeps the bar's height
                    // clear, with room for the focus ring, as the sheet's does
                    // for its handle.
                    scrollPaddingTop: fileOpen ? fileBarH + 8 : 0 }
                : { left: 0, right: 0, bottom: 0, borderTop: '1px solid rgba(243,240,234,0.16)', borderTopLeftRadius: 10, borderTopRightRadius: 10,
                    // The second shadow is the tail: the sheet's own colour, hung
                    // below it, so a bounce or a stretch above the top stop shows
                    // more sheet and never the floor of the frame.
                    boxShadow: '0 -10px 30px rgba(0,0,0,0.45), 0 ' + SHEET_TAIL + 'px 0 rgba(10,10,11,0.985)',
                    // Mid-drag a render must not yank the sheet back to its stop.
                    transform: 'translateY(' + (sheetDrag.current ? CAP.full - sheetDrag.current.h : sheetIn ? CAP.full - shown : CAP.full) + 'px)',
                    willChange: 'transform',
                    // A control that takes keyboard focus is brought into what
                    // the sheet shows. The browser scrolls it into the panel's
                    // scrollport, which is the whole sheet: past the fold it hangs
                    // below the frame's floor, clipped, and its top lies under the
                    // handle, so a control in either place counted as in view
                    // while the reader could not see it. The padding marks off
                    // both, with room for the focus ring, as the header's does for
                    // the page. A pointer's focus scrolls nothing, so a tap or a
                    // pull is as it was. With the file open its bar stands below
                    // the handle, and the top padding clears both.
                    scrollPaddingTop: PEEK_H + (fileOpen ? fileBarH : 0) + 8, scrollPaddingBottom: CAP.full - shown + 8 }),
              overflowY: !railMode && sheet === 'peek' ? 'hidden' : (railMode ? panelContentH > PANEL_CAP : panelContentH > shown) ? 'auto' : 'hidden', overscrollBehavior: 'contain',
              touchAction: 'pan-y', WebkitOverflowScrolling: 'touch',
              pointerEvents: preview ? 'none' : 'auto',
              // Near-opaque rather than blurred: a backdrop filter over a canvas
              // that pans behind it is a GPU pass on every frame of every walk.
              background: 'rgba(10,10,11,0.985)'
            }}
          >
           <div ref={panelInner}>
            {!railMode && (
              <div className="sheet-heading" style={{ height: PEEK_H }}>
                <button
                  data-sheet-handle=""
                  type="button"
                  className="grab sheet-handle"
                  aria-expanded={sheet !== 'peek'}
                  aria-label={(sheet === 'peek' ? 'Expand ' : 'Collapse ') + peekLabel}
                  onClick={e => { if (!e.detail || !pulledSheet.current) setSheet(v => v === 'peek' ? 'half' : 'peek'); }}
                >
                  <span aria-hidden="true" className="grabber" />
                  <span className="sheet-subject">{peekLabel}</span>
                  {sheet === 'peek' ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                </button>
                <button type="button" className="icon-control" onPointerDown={e => e.stopPropagation()} onClick={leave} aria-label="Close">
                  <X size={20} />
                </button>
              </div>
            )}
            {/* At peek the content below the strip is out of reach of the tab
                order too, so focus cannot drag the frame up to it. */}
            <div inert={!railMode && sheet === 'peek'}>
            {fileOpen && pinned && graph.index[pinned] ? (
              <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
                {/* The bar stays in view however far the file is read: at the
                    top of the rail, and on a phone just below the sheet's
                    handle rather than under it, so Back to the card is always
                    one tap away. */}
                <div ref={fileBar} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderBottom: '1px solid rgba(243,240,234,0.12)', position: 'sticky', top: railMode ? 0 : PEEK_H, background: 'rgba(10,10,11,0.985)', zIndex: 2 }}>
                  <span style={{ ...micro(3), color: RED_LIT }}>The file</span>
                  <span data-file-title="" style={{ ...micro(5), minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{graph.index[pinned].year} · {graph.index[pinned].title}</span>
                  <span style={{ flex: 1 }} />
                  <Btn size="sm" onClick={() => setFileOpen(false)}>Back to the card</Btn>
                  <Btn size="sm" tone="dim" onClick={leave}>Close</Btn>
                </div>
                {/* Links inside the file stay on the board: a card opens as the
                    pinned card, a clue opens as a walk, a lead as a ladder. Any
                    other page is a real navigation. Every href stays real. */}
                <RouteProvider value={{ route: { ...route, view: 'card', id: pinned, clue: null, lead: null, rung: null, hash: null }, navigate: (patch, replace) => {
                  if (patch.view === 'card' && patch.id) { focusCard(patch.id); return; }
                  if (patch.view === 'board' && patch.clue) { openClue(patch.clue.from, patch.clue.to); return; }
                  if (patch.view === 'board' && patch.lead) { openLead(patch.lead, patch.rung); return; }
                  if (patch.view === 'board' && patch.id) { focusCard(patch.id); return; }
                  navigate(patch, replace);
                } }}>
                  <Suspense fallback={<p role="status" style={{ padding: 14 }}>Loading event file…</p>}>
                    <EmbeddedFile graph={graph} route={{ view: 'card', id: pinned }} media={media} embedded />
                  </Suspense>
                </RouteProvider>
              </div>
            ) : (
            <CluePanel
              graph={graph}
              chain={chain}
              step={step}
              current={current}
              focus={openId ? graph.index[openId] : null}
              media={media}
              full={full}
              nested={railMode}
              onStep={move}
              onJump={jump}
              onExit={leave}
              onOpenChain={openChain}
              onOpenCard={focusCard}
              onOpenClue={openClue}
              onOpenLead={openLead}
              onOpenFile={pinned ? () => setFileOpen(true) : null}
            />
            )}
            </div>
           </div>
           {/* The fold: what the sheet hides below the frame, so the end of the
               content can be scrolled up into view. Not inside the measured block. */}
           {!railMode && <div aria-hidden="true" style={{ height: CAP.full - shown }} />}
          </div>
        )}
      </div>

      <div
        ref={scrubRef}
        onPointerDown={onScrub}
        onKeyDown={(e) => {
          const el = scroller.current;
          if (!el) return;
          const step = el.clientWidth * 0.4;
          if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); panTo(el.scrollLeft + (e.key === 'ArrowRight' ? step : -step)); }
          if (e.key === 'Home') { e.preventDefault(); panTo(0); }
          if (e.key === 'End') { e.preventDefault(); panTo(el.scrollWidth); }
        }}
        tabIndex={0}
        className="scrub"
        role="scrollbar" aria-label="Pan the board" aria-controls="board-canvas" aria-orientation="horizontal" aria-valuenow={0}
        style={{ marginTop: 4, height: 12, position: 'relative', cursor: 'pointer', display: 'flex', alignItems: 'center', flex: 'none' }}>
        <div style={{ position: 'absolute', left: 0, right: 0, height: 3, background: 'rgba(243,240,234,0.1)', borderRadius: 2 }} />
        <div ref={thumbRef} className="thumb" style={{ position: 'absolute', left: 0, width: '20%', height: 8, background: CYAN, opacity: 0.7, borderRadius: 2 }} />
      </div>
    </div>
  );
}
