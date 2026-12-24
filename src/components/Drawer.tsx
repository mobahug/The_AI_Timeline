import React, { useEffect, useId, useLayoutEffect, useRef } from 'react';
import { ArrowLeft, Bookmark, X } from 'lucide-react';
import { toggleSaved, useSaved } from '../lib/saved';
import type { ReactNode } from 'react';

interface DrawerProps {
  title: string;
  close: () => void;
  back?: () => void;
  children: ReactNode;
  kind?: string;
  page?: string;
}

/** Native modal semantics, including focus trapping and return to the opener.
 *  Close only when a press both begins and ends outside the actual sheet. */
export function Drawer({ title, close, back, children, kind = '', page }: DrawerProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const outside = useRef(false);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.scrollTop = 0;
    (dialog.querySelector<HTMLElement>('[data-initial]') || dialog.querySelector<HTMLElement>('.close-control'))?.focus({ preventScroll: true });
  }, [page]);
  return (
    <dialog ref={ref} className={'drawer ' + kind} aria-labelledby={titleId}
      onCancel={e => { e.preventDefault(); close(); }}
      onPointerDown={e => { outside.current = e.target === e.currentTarget; }}
      onClick={e => { if (outside.current && e.target === e.currentTarget) close(); }}>
      <div className="drawer-inner">
        <div className="drawer-head">
          {back && <button className="icon-control" aria-label="Back" onClick={back}><ArrowLeft size={20} /></button>}
          <h2 id={titleId}>{title}</h2>
          <button className="icon-control close-control" aria-label="Close" onClick={close}><X size={21} /></button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function SaveButton({ id, compact = false }: { id: string; compact?: boolean }) {
  const active = useSaved().includes(id);
  const label = active ? 'Remove from saved events' : 'Save event';
  return (
    <button className={compact ? 'icon-control save-control' : 'ctl save-control'} aria-pressed={active}
      title={label} aria-label={label} onClick={() => toggleSaved(id)}>
      <Bookmark size={18} fill={active ? 'currentColor' : 'none'} />{!compact && (active ? 'Saved' : 'Save')}
    </button>
  );
}
