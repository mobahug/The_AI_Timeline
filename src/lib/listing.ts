import type { EventRaw } from './types';

type Listing = Pick<EventRaw, 'year' | 'title' | 'summary' | 'confidence'>;

/** Outside the board a title or a snippet may be all a reader sees. The
 * data checks reserve confidence labels for scenarios and require one on each. */
export function listingTitle(event: Listing): string {
  return event.confidence ? event.year + ' scenario · ' + event.title : event.title;
}

export function listingSummary(event: Listing): string {
  return event.confidence ? event.year + ' scenario (' + event.confidence.toLowerCase() + '). ' + event.summary : event.summary;
}
