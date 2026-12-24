import type { Papers } from './types.ts';

/** The event file stays chronological. Nearby dossiers share a transfer. */
export const PER_PART = 12;

/** Keep the search vocabulary identical in the generated index and on the server. */
export function searchWordsOf(p: Papers): string {
  return [p.why, ...(p.detail || []), ...(p.figures || []).flatMap(f => [f.label, f.value])]
    .filter(Boolean).join(' ').toLowerCase();
}
