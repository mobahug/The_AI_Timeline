import { isDeepStrictEqual } from 'node:util';
import { collectNews, fetchFeed, MAX_HEADLINES, readText, selectNews } from './news';
import { ORIGIN } from './site';
import type { Headline, Source } from './news';

interface Edition {
  revision: string;
  headlines: Headline[];
}
export type NewsMode = 'push' | 'refresh' | 'offline';

/** Use the last successful deployment as the previous edition. This keeps the
 * repository read-only and carries new stories across ordinary code pushes. */
export async function publishedNews(now: number, request: typeof fetch = fetch): Promise<Edition> {
  const page = await readText(ORIGIN + 'latest/news.json', 'application/json', 64 * 1024, request);
  const { revision, headlines } = JSON.parse(page);
  if (typeof revision !== 'string' || !/^[0-9a-f]{40}$/.test(revision) ||
      !Array.isArray(headlines) || !headlines.length || headlines.length > MAX_HEADLINES ||
      !headlines.every(h => h && ['publisher', 'published', 'title', 'url'].every(k => typeof h[k] === 'string'))) {
    throw new Error('Invalid news edition');
  }
  // Apply the same origin, title, size and deduplication rules as for fresh RSS.
  // Expiry is handled separately when combining editions.
  const newest = Math.max(...headlines.map(h => Date.parse(h.published)));
  if (!Number.isFinite(newest) || newest > now || !isDeepStrictEqual(selectNews(headlines, [], newest), headlines)) {
    throw new Error('Invalid published headlines');
  }
  return { revision, headlines };
}

interface Options {
  mode: NewsMode;
  revision: string;
  committed: Headline[];
  events: Source[];
  now: number;
}

export async function prepareNews(options: Options, current = publishedNews, read = fetchFeed) {
  const { mode, revision, committed, events, now } = options;
  const warnings: string[] = [];
  if (mode === 'offline') return { picks: committed, warnings, publish: true };

  let live: Edition | undefined;
  try {
    live = await current(now);
  } catch {
    // Includes first publication, where the endpoint does not exist yet.
    warnings.push('Could not read the previous Pages edition. Using the repository copy as a fallback.');
  }
  const previous = selectNews([...(live?.headlines || []), ...committed], events, now);
  if (mode === 'push') {
    // A code release never depends on third-party publishers. Keep dated
    // headlines if all the sources have gone quiet for over two weeks.
    const picks = previous.length ? previous : committed;
    return { picks, warnings, publish: true };
  }

  // An outage fails the refresh before Pages can replace a working site.
  const result = await collectNews(events, previous, now, read);
  const publish = live?.revision !== revision || !isDeepStrictEqual(result.picks, live.headlines);
  return { ...result, warnings: [...warnings, ...result.warnings], publish };
}
