import { describe, expect, it, vi } from 'vitest';
import { ORIGIN } from '../scripts/site';
import { feeds } from '../scripts/news';
import type { Feed } from '../scripts/news';
import { prepareNews, publishedNews } from '../scripts/pages-news';

const now = Date.parse('2026-03-20T14:00:00Z');
const revision = 'a'.repeat(40);
const headline = (age: number, feed: Feed = feeds[0]) => ({
  title: 'AI research in the lab ' + age, publisher: feed.publisher,
  published: new Date(now - 1000 * age).toISOString(),
  url: new URL('/article-' + age, feed.url).href
});
const config = { mode: 'refresh' as const, now, revision, committed: [headline(9)], events: [] };
const edition = { revision, headlines: [headline(3)] };
const current = async () => edition;
const read = (age: number) => async (feed: Feed) => feed === feeds[0] ? [headline(age)] : [];
const unavailable = async () => { throw new Error('Offline'); };

describe('the news edition on GitHub Pages', () => {
  it('only carries forward a validated edition from the project URL', async () => {
    const request = vi.fn(async () => Response.json(edition));
    expect(await publishedNews(now, request)).toEqual(edition);
    expect(request).toHaveBeenCalledExactlyOnceWith(ORIGIN + 'latest/news.json', expect.objectContaining({
      redirect: 'error', signal: expect.any(AbortSignal)
    }));
    for (const bad of [null, { revision: 'dev' }, { headlines: [] }, { headlines: [null] },
      { headlines: [headline(-10)] }, { headlines: [{ ...headline(2), title: '<script>Injected</script>' }] },
      { headlines: [{ ...headline(2), url: 'https://other.example/ai' }] },
      { headlines: Array(25).fill(headline(1)) }, { headlines: [headline(1), headline(1)] }]) {
      await expect(publishedNews(now, async () => Response.json(bad ? { ...edition, ...bad } : null)))
        .rejects.toThrow();
    }
    await expect(publishedNews(now, async () => new Response('x'.repeat(65537)))).rejects.toThrow('too large');
  });

  it('skips an unchanged refresh and publishes a new edition or a missed revision', async () => {
    expect(await prepareNews(config, current, read(3))).toMatchObject({ publish: false, picks: edition.headlines });
    expect(await prepareNews(config, current, read(2))).toMatchObject({ publish: true, picks: [headline(2)] });
    expect((await prepareNews({ ...config, revision: 'b'.repeat(40) }, current, read(3))).publish).toBe(true);
  });

  it('retains a failed publisher and stops when the whole refresh fails', async () => {
    const partial = await prepareNews(config, current, async f => f === feeds[0] ? unavailable() : f === feeds[1] ? [headline(1, f)] : []);
    expect(partial.picks).toContainEqual(edition.headlines[0]);
    expect(partial.warnings).toHaveLength(1);
    await expect(prepareNews(config, current, unavailable)).rejects.toThrow('All feeds failed');
    await expect(prepareNews(config, current, async () => [])).rejects.toThrow('No recent AI headlines');
  });

  it('handles the first release and a push while publishers are down', async () => {
    const build = { ...config, mode: 'push' as const };
    const rss = vi.fn(unavailable);
    const first = await prepareNews(build, unavailable, rss);
    expect(first.picks).toEqual(config.committed);
    expect(first.warnings).toHaveLength(1);
    const next = await prepareNews(build, current, rss);
    expect(next.publish).toBe(true);
    expect(next.picks[0]).toEqual(edition.headlines[0]);
    expect(rss).not.toHaveBeenCalled();
  });

  it('drops newly cited URLs when moving the live news desk to a new code release', async () => {
    const events = [{ title: 'A new event', url: headline(3).url }];
    const result = await prepareNews({ ...config, mode: 'push', events }, current, unavailable);
    expect(result.picks).toEqual(config.committed);
  });

  it('can restore the checked-in edition without reading any external service', async () => {
    const request = vi.fn(unavailable);
    expect(await prepareNews({ ...config, mode: 'offline' }, request, request))
      .toEqual({ picks: config.committed, publish: true, warnings: [] });
    expect(request).not.toHaveBeenCalled();
  });
});
