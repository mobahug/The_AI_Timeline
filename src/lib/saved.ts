import { useSyncExternalStore } from 'react';

/** A short list of event IDs, newest save first. No accounts or tracking. */
export const SAVED_KEY = 'aiTimeline.saved.v1';
const empty: string[] = [];
const listeners = new Set<() => void>();

export function parseSaved(text: string | null): string[] {
  try {
    const ids: unknown = JSON.parse(text || '[]');
    if (Array.isArray(ids)) return [...new Set(ids.filter((id): id is string => typeof id === 'string' && /^[a-z0-9-]+$/.test(id)))];
  } catch { /* Corrupt or disabled storage starts with an empty list. */ }
  return empty;
}

function read() {
  try { return parseSaved(localStorage.getItem(SAVED_KEY)); }
  catch { return empty; }
}

let current = typeof window === 'undefined' ? empty : read();
const notify = () => listeners.forEach(fn => fn());

function sync(event: StorageEvent) {
  if (event.key === SAVED_KEY || event.key === null) {
    current = read();
    notify();
  }
}

function subscribe(fn: () => void) {
  if (!listeners.size) window.addEventListener('storage', sync);
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
    if (!listeners.size) window.removeEventListener('storage', sync);
  };
}

export const useSaved = () => useSyncExternalStore(subscribe, () => current, () => empty);

export function toggleSaved(id: string) {
  current = current.includes(id) ? current.filter(v => v !== id) : [id, ...current];
  try { localStorage.setItem(SAVED_KEY, JSON.stringify(current)); } catch { /* Still usable this session. */ }
  notify();
}
