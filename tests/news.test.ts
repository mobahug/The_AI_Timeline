import { describe, expect, it, vi } from 'vitest';
import events from '../data/events.json';
import news from '../data/news.json';
import { MAX_HEADLINES, articleUrl, collectNews, feeds, fetchFeed, parseFeed, selectNews } from '../scripts/news';
import type { Feed, Headline } from '../scripts/news';

const feed = feeds[0];
const origin = new URL(feed.url).origin;
const now = Date.parse('2026-03-20T14:00:00Z');
const title = 'AI research &amp; machine learning';
const xml = (text = title, target = origin + '/item?utm_source=feed', stamp = 'Fri, 20 Mar 2026 10:30:00 +0100') =>
  '<rss version="2.0"><channel><title>Channel</title><item><title>' + text + '</title><link>' + target +
  '</link><pubDate>' + stamp + '</pubDate><description><![CDATA[<img src=x>]]></description></item></channel></rss>';
function item(n: number, f: Feed = feed, time = now - n * 1000): Headline {
  return { publisher: f.publisher, title: 'Neural nets ' + n, url: new URL(f.url).origin + '/' + n, published: new Date(time).toISOString() };
}

describe('publisher feeds', () => {
  it('extracts plain headlines with UTC dates and no tracking or story contents', () => {
    expect(parseFeed(feed, xml())).toEqual([{
      publisher: feed.publisher, title: 'AI research & machine learning', url: origin + '/item', published: '2026-03-20T09:30:00.000Z'
    }]);
    expect(parseFeed(feed, xml('<![CDATA[OpenAI&#8217;s next model]]>'))[0].title).toBe('OpenAI’s next model');
    expect(parseFeed(feed, xml(title, origin + '/story', 'March 20'))).toEqual([]);
  });

  it('rejects malformed, oversized and entity-declaring XML', () => {
    expect(() => parseFeed(feed, '<rss><channel>')).toThrow();
    expect(() => parseFeed(feed, '<rss/>')).toThrow('No RSS items');
    expect(() => parseFeed(feed, '<!DOCTYPE rss>' + xml())).toThrow('DTD');
    expect(() => parseFeed(feed, 'a'.repeat(3_000_001))).toThrow('too large');
  });

  it('rejects title markup, spoofed origins, insecure links and misleading text', () => {
    for (const url of ['javascript:alert(1)', origin + '.example.com/a', 'https://name@www.technologyreview.com/a',
      'https://www.technologyreview.com:8080/a', 'http://www.technologyreview.com/a', origin + '/x\\y', '/local']) {
      expect(articleUrl(url, feed)).toBeNull();
    }
    expect(parseFeed(feed, xml('<![CDATA[<a>Untrusted AI story</a>]]>'))).toEqual([]);
    expect(parseFeed(feed, xml('AI \u202e report from somewhere'))).toEqual([]);
  });

  it('makes one bounded feed request, with no redirects or visits to article URLs', async () => {
    const read = vi.fn(async () => new Response(xml()));
    expect(await fetchFeed(feed, read)).toHaveLength(1);
    expect(read).toHaveBeenCalledExactlyOnceWith(feed.url, expect.objectContaining({ redirect: 'error', signal: expect.any(AbortSignal) }));
    await expect(fetchFeed(feed, async () => new Response('Error', { status: 503 }))).rejects.toThrow('503');
    await expect(fetchFeed(feed, async () => new Response('A'.repeat(3_000_001)))).rejects.toThrow('too large');
  });
});

describe('selecting leads for review', () => {
  it('deduplicates within feeds and against both kinds of existing citations', () => {
    const entries = [item(1), item(2), item(3), item(4), item(5), item(6)];
    const filed = [{ title: 'An older event', url: item(1).url + '/#ref', sources: [
      { url: item(2).url + '?utm_campaign=launch' }, { title: item(3).title.toUpperCase() + '!' }
    ] }];
    entries[4].url = entries[3].url + '?utm_medium=rss';
    entries[5].title = entries[3].title.toLowerCase();
    expect(selectNews(entries, filed, now)).toEqual([item(4)]);
  });

  it('skips stale, future, unrelated and promotional items', () => {
    const items = [item(1, feed, now - 86400_000 * 15), item(2, feed, now + 100),
      { ...item(3), title: 'A new kind of potato' }, { ...item(4), title: 'AI tips for Black Friday' }];
    expect(selectNews(items, [], now)).toEqual([]);
  });

  it('orders by time, caps each publisher and produces stable output regardless of arrival order', () => {
    const all = feeds.flatMap((f, index) => [1, 2, 3, 4].map(n => item(index * 10 + n, f)));
    const selected = selectNews(all, [], now);
    expect(selected).toHaveLength(MAX_HEADLINES);
    expect(selectNews(all.reverse(), [], now)).toEqual(selected);
    expect(selected.filter(h => h.publisher === feed.publisher)).toHaveLength(3);
    expect(selected[0]).toEqual(item(1));
  });

  it('retains a failed publisher’s recent leads and refuses to replace the snapshot during outages', async () => {
    const fail = async () => { throw new Error('Offline'); };
    const previous = [item(4)];
    const result = await collectNews([], previous, now, async f => f === feeds[1] ? [item(2, f)] : fail());
    expect(result.picks).toEqual([item(2, feeds[1]), item(4)]);
    expect(result.warnings).toHaveLength(feeds.length - 1);
    await expect(collectNews([], previous, now, fail)).rejects.toThrow('All feeds failed');
    await expect(collectNews([], previous, now, async () => [])).rejects.toThrow('Keeping existing');
  });

  it('keeps the published snapshot bounded, plain, dated and separate from the event record', () => {
    expect(news.length).toBeGreaterThan(0);
    const latest = Math.max(...news.map(h => Date.parse(h.published)));
    expect(selectNews(news, events, latest)).toEqual(news);
    for (const h of news) expect(Object.keys(h).sort()).toEqual(['published', 'publisher', 'title', 'url']);
  });
});
