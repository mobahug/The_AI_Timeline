import { useCallback, useEffect, useRef, useState } from 'react';
import type { MouseEvent, PointerEvent } from 'react';

type Point = { x: number; y: number };
export type Positions = Record<number, Point>;
const zero = { x: 0, y: 0 };
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

function boundPan({ x, y }: Point, zoom: number, el: HTMLElement) {
  const limit = Math.max(.07, (zoom - 1) / 2 + .12);
  return { x: clamp(x, -limit * el.clientWidth, limit * el.clientWidth), y: clamp(y, -limit * el.clientHeight, limit * el.clientHeight) };
}

interface Drag {
  target: HTMLElement;
  card: number | null;
  pointerId: number;
  start: Point;
  pan: Point;
  moving: boolean;
  moveCard?: (d: Point) => Point;
}

/** Keep edits local to this layout. A new era or a new window size restores
 *  the arranged wall. Touch on a phone retains native scroll and pinch zoom. */
export function useWall(year: number) {
  const canvas = useRef<HTMLDivElement>(null);
  const [offsets, setOffsets] = useState<Positions>({});
  const [pan, setPan] = useState(zero);
  const [zoom, setZoom] = useState(1);
  const [dragging, setDragging] = useState<number | null>(null);
  const drag = useRef<Drag | null>(null);
  const suppress = useRef(false);

  const reset = useCallback(() => {
    drag.current = null;
    setDragging(null);
    setZoom(1);
    setPan(zero);
    setOffsets({});
    if (canvas.current?.parentElement) canvas.current.parentElement.scrollTop = 0;
  }, []);
  useEffect(() => {
    reset();
    let width = window.innerWidth;
    const resized = () => {
      // A phone's address bar can change viewport height while scrolling.
      if (!canvas.current || width === window.innerWidth && getComputedStyle(canvas.current).getPropertyValue('--compact').trim() === '1') return;
      width = window.innerWidth;
      reset();
    };
    window.addEventListener('resize', resized);
    return () => window.removeEventListener('resize', resized);
  }, [year, reset]);

  function magnify(step: number) {
    const next = clamp(Math.round(zoom * 100 + step) / 100, .7, 2.2);
    setZoom(next);
    if (canvas.current) setPan(next === 1 ? zero : boundPan(pan, next, canvas.current));
  }

  function start(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || e.button !== 0 || !canvas.current) return;
    suppress.current = false;
    const target = e.target as Element;
    if (getComputedStyle(canvas.current).getPropertyValue('--compact').trim() === '1') return;
    const card = target.closest<HTMLElement>('[data-slot]');
    const slot = card ? Number(card.dataset.slot) : null;
    const d: Drag = {
      card: slot, target: e.currentTarget, pointerId: e.pointerId, pan,
      start: { x: e.clientX, y: e.clientY }, moving: false
    };
    if (card && slot !== null) {
      // Percentages keep the SVG's endpoints and the paper pins identical.
      const bounds = canvas.current.getBoundingClientRect();
      const rect = card.getBoundingClientRect();
      const origin = offsets[slot] || zero;
      d.moveCard = delta => ({
        x: origin.x + 100 * clamp(delta.x, bounds.left - rect.left, bounds.right - rect.right) / bounds.width,
        y: origin.y + 100 * clamp(delta.y, bounds.top - rect.top, bounds.bottom - rect.bottom) / bounds.height
      });
    }
    drag.current = d;
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId || !canvas.current) return;
    if (!e.buttons) { end(e); return; }
    const delta = { x: e.clientX - d.start.x, y: e.clientY - d.start.y };
    if (!d.moving) {
      if (Math.hypot(delta.x, delta.y) < 6) return;
      d.moving = true;
      d.target.setPointerCapture(e.pointerId);
      setDragging(d.card ?? -1);
      suppress.current = true;
    }
    if (d.moveCard && d.card !== null) {
      const pos = d.moveCard(delta);
      setOffsets(prev => ({ ...prev, [d.card!]: pos }));
    } else {
      setPan(boundPan({ x: d.pan.x + delta.x, y: d.pan.y + delta.y }, zoom, canvas.current));
    }
  }
  function end(e: PointerEvent<HTMLDivElement>) {
    if (drag.current?.pointerId !== e.pointerId) return;
    drag.current = null;
    setDragging(null);
  }
  function click(e: MouseEvent) {
    if (suppress.current && e.detail > 0) { e.preventDefault(); e.stopPropagation(); }
    suppress.current = false;
  }
  return {
    canvas, offsets, pan, zoom, magnify, reset, dragging,
    changed: zoom !== 1 || pan !== zero || Object.keys(offsets).length > 0,
    controls: { onPointerDown: start, onPointerMove: move, onPointerUp: end, onPointerCancel: end,
      onLostPointerCapture: end, onClickCapture: click, onDragStart: (e: MouseEvent) => e.preventDefault() }
  };
}
