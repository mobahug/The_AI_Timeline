/** Browser smoke tests against the built site. CHROME_PATH can select a
 * local Chrome/Chromium installation. No browser is downloaded by npm ci. */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import type { Page } from 'playwright-core';
import { preview } from 'vite';
import { chapters, eraPath } from '../src/lib/chapters';
import connections from '../data/links.json' with { type: 'json' };
import headlines from '../data/news.json' with { type: 'json' };
import { ranked, storiesOf } from '../src/lib/news';
import { BASE } from './site';

const executablePath = [process.env.CHROME_PATH, '/usr/bin/chromium', '/usr/bin/google-chrome', chromium.executablePath()]
  .find(path => path && existsSync(path));
if (!executablePath) throw new Error('Set CHROME_PATH to an installed Chrome or Chromium executable.');
const browser = await chromium.launch({ executablePath });
const server = await preview({ logLevel: 'error', preview: { host: '127.0.0.1', port: 4190 } });
const address = server.httpServer.address();
assert(address && typeof address !== 'string');
const base = 'http://127.0.0.1:' + address.port + BASE;
const errors = new Set<string>();

function observe(page: Page) {
  page.setDefaultTimeout(7500);
  page.on('pageerror', e => errors.add(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.add(m.text()); });
  page.on('response', r => { if (r.status() >= 400) errors.add(r.status() + ' ' + r.url()); });
  page.on('request', r => { if (r.url().startsWith('http') && !r.url().startsWith(base)) errors.add('Unexpected request ' + r.url()); });
}

async function checkPage(page: Page) {
  const snapshot = await page.evaluate(width => {
    // Mobile Chromium can grow innerWidth to fit overflowing text. Check the
    // requested screen width, even if the browser zoomed out to hide a bug.
    const limit = Math.min(document.documentElement.clientWidth, width);
    const content = Math.max(document.body.scrollWidth, document.documentElement.scrollWidth);
    return {
      layout: content <= limit + 1 ? true : { content, limit },
      images: Array.from(document.images).filter(i => i.complete && !i.naturalWidth).map(i => i.src),
      hydration: window.__hydration || []
    };
  }, page.viewportSize()!.width);
  assert.deepEqual(snapshot, { layout: true, images: [], hydration: [] }, page.url() + ' ' + JSON.stringify(snapshot));
}

/** Visit the generated sitemap with a few tabs sharing a browser cache.
 * The static audit checks links. Here we also wait for React and web fonts. */
async function checkRoutes(width: number, mode: 'brief' | 'full') {
  const xml = readFileSync(new URL('../dist/sitemap.xml', import.meta.url), 'utf8');
  const paths = Array.from(xml.matchAll(/<loc>(.*?)<\/loc>/g), m => new URL(m[1]).pathname);
  assert(paths.length && paths.every(path => path.startsWith(BASE)));
  const context = await browser.newContext({
    viewport: { width, height: 810 }, hasTouch: width < 600, isMobile: width < 600, reducedMotion: 'reduce'
  });
  await context.addInitScript(reading => localStorage.setItem('aiTimeline.mode.v1', reading), mode);
  let next = 0;
  const inspect = async () => {
    const page = await context.newPage();
    observe(page);
    while (next < paths.length) {
      const path = paths[next++];
      try {
        await page.goto(new URL(path, base).href);
        await page.waitForFunction(() => window.history.scrollRestoration === 'manual' && !!document.querySelector('main h1'));
        await page.evaluate(async () => {
          await document.fonts.ready;
          await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
        });
        await checkPage(page);
        assert.equal(await page.locator('h1').count(), 1);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        errors.add(width + 'px ' + path + ' ' + message.slice(0, 360));
      }
    }
  };
  try {
    await Promise.all([inspect(), inspect(), inspect()]);
    console.log('Checked ' + paths.length + ' rendered pages at ' + width + 'px in ' + mode + ' mode.');
  } finally {
    await context.close();
  }
}

async function exercise(mobile: boolean) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce'
  });
  observe(page);
  const el = (selector: string) => page.locator(selector);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const close = async () => {
    if (mobile) await el('dialog[open] .close-control').tap();
    else await page.keyboard.press('Escape');
    await el('dialog[open]').waitFor({ state: 'detached' });
  };
  const open = async (path: string) => {
    await page.goto(base + path, { waitUntil: 'networkidle' });
    await checkPage(page);
  };
  await open('');
  const card = el('[data-slot="0"]');
  assert.equal(await el('.proof').count(), 7);

  if (!mobile) {
    const rect = await card.boundingBox();
    assert(rect);
    const original = await card.evaluate(e => getComputedStyle(e).getPropertyValue('--x'));
    const before = await el('.thread-wide .string-hit').evaluateAll(elements => elements.map(e => e.getAttribute('d')));
    await page.mouse.move(rect.x + 70, rect.y + 75);
    await page.mouse.down();
    await page.mouse.move(rect.x + 150, rect.y + 125, { steps: 12 });
    await page.mouse.up();
    assert.notEqual(await card.evaluate(e => getComputedStyle(e).getPropertyValue('--x')), original);
    assert.notDeepEqual(await el('.thread-wide .string-hit').evaluateAll(elements => elements.map(e => e.getAttribute('d'))), before);
    assert.equal(await el('dialog').count(), 0);
    await button('Zoom in').click();
    assert.equal(await el('.zoom-label').textContent(), '115%');
    await button('Reset board').click();
    assert.equal(await card.evaluate(e => getComputedStyle(e).getPropertyValue('--x')), original);
    await el('.thread-wide .string-hit').first().press('Enter');
    await el('dialog .endpoint').first().waitFor();
    assert(new URL(page.url()).searchParams.has('clue'));
    await el('dialog .endpoint').first().click();
    await el('dialog .evidence-title').waitFor();
    await close();
  }

  if (mobile) await card.tap(); else await card.click();
  await el('dialog .evidence-title').waitFor();
  assert(new URL(page.url()).searchParams.has('id'));
  await button('Save event').click();
  await button('Remove from saved events').waitFor();
  await close();
  await page.reload({ waitUntil: 'networkidle' });
  await button('Saved events').click();
  await el('.saved-row a').click();
  await page.waitForURL('**/card/turing-asks-the-question/');
  await el('main h1').waitFor();
  await button('Remove from saved events').click();
  await el('.file-jumps a[href$="#sources"]').click();
  await page.waitForURL('**/#sources');
  await el('#sources').waitFor();
  await checkPage(page);

  if (mobile) await button('Search timeline').tap(); else await page.keyboard.press('/');
  const input = page.getByRole('combobox', { name: 'Search events, people and terms' });
  await input.fill('ChatGPT');
  await el('#hit-0').waitFor();
  await input.press('ArrowDown');
  await input.press('Enter');
  await page.waitForURL('**/card/chatgpt/');
  await el('head meta[property="og:image"][content$="/og/card/chatgpt.png"]').waitFor({ state: 'attached' });
  assert.equal(await el('head meta[property="og:type"]').getAttribute('content'), 'article');
  const cardMetadata = JSON.parse(await el('head script[type="application/ld+json"]').innerText());
  assert(cardMetadata.url.endsWith('/card/chatgpt/'));
  await checkPage(page);
  const neighbours = connections.filter(l => l.from === 'chatgpt' || l.to === 'chatgpt');
  const reasons = el('.file-thread details');
  assert.equal(await reasons.count(), neighbours.length);
  assert.equal(await el('.file-thread details[open]').count(), 0);
  await reasons.first().locator('summary').click();
  await reasons.first().locator('p').waitFor();
  await button('Full').click();
  assert.equal(await el('.file-thread details[open]').count(), neighbours.length);
  await button('Brief').click();
  await checkPage(page);
  await page.getByLabel('The AI Timeline home').click();
  await button('Next era').click();
  await page.waitForURL('**/era/1974/');
  await el('link[rel="canonical"][href$="/era/1974/"]').waitFor({ state: 'attached' });
  assert.equal(await el('meta[property="og:type"]').getAttribute('content'), 'website');
  assert((await el('meta[property="og:image"]').getAttribute('content'))?.endsWith('/og.png'));
  await page.goBack();
  await el('.era-link[aria-current="step"]').filter({ hasText: 'Birth of AI' }).waitFor();
  await el('.events-link').click();
  await page.waitForURL('**/archive/?era=1943');
  await page.getByLabel('Find an event').fill('zzzzznonexistent');
  await page.getByText('No matching events', { exact: true }).waitFor();
  await button('Show all events').click();
  await page.getByLabel('Era', { exact: true }).selectOption('2026');
  await el('.entries a').first().waitFor();
  await page.getByLabel('Gallery', { exact: true }).click();
  await el('.entries-plates').waitFor();
  await page.getByLabel('Photos', { exact: true }).click();
  await el('.entries-mosaic').waitFor();
  assert.equal(new URL(page.url()).searchParams.get('era'), '2026');
  await checkPage(page);

  await open('board/?id=chatgpt');
  await el('.map-summary').waitFor();
  const cachedExcerpts = () => performance.getEntriesByType('resource')
    .some(entry => entry.name.endsWith('/wiki-cache.json'));
  assert.equal(await page.evaluate(cachedExcerpts), false, 'A map summary must not download the article cache');
  const fileAssets = await page.evaluate(() => performance.getEntriesByType('resource')
    .map(entry => entry.name).filter(name => /\/assets\/(CardView|links)-[^/]+\.js$/.test(name)));
  assert.deepEqual(fileAssets, [], 'Wait for an open file or clue before loading the full explanations');
  const cards = el('#board-canvas button[data-card]');
  assert((await cards.count()) > 100);
  const shown = new Set(await cards.evaluateAll(els => els.map(el => el.getAttribute('data-card'))));
  assert(neighbours.every(l => shown.has(l.from) && shown.has(l.to)), 'The selected card should reveal all its neighbours');
  assert((await el('#board-canvas .map-print').count()) < (await cards.count()) / 2);
  if (mobile) {
    const print = await el('#card-chatgpt .map-print').boundingBox();
    const panel = await el('.sheet-heading').boundingBox();
    const frame = await el('#board-canvas').boundingBox();
    assert(print && panel && frame && print.y > frame.y && print.y + print.height < panel.y,
      'The selected event should fit above the bottom sheet');
    const handle = el('[data-sheet-handle]');
    await handle.tap();
    await el('[data-sheet-handle][aria-expanded="false"]').waitFor();
    assert.equal(new URL(page.url()).searchParams.get('id'), 'chatgpt', 'Collapsing the sheet must not click a card behind it');
    await handle.tap();
    await el('[data-sheet-handle][aria-expanded="true"]').waitFor();
    assert.equal(await el('.sheet-subject').textContent(), '2022 · ChatGPT');
    await handle.press('Space');
    await el('[data-sheet-handle][aria-expanded="false"]').waitFor();
    await handle.press('Enter');
    await el('[data-sheet-handle][aria-expanded="true"]').waitFor();
    assert.equal(await handle.locator('button').count(), 0);
  }
  await button('Open file').click();
  assert.equal(await el('.dossier.embedded .dossier-name h2').textContent(), 'ChatGPT');
  await el('.dossier.embedded #sources blockquote').first().waitFor({ state: 'attached' });
  await page.waitForFunction(cachedExcerpts);
  await button('Back to the card').click();
  await button('Follow connections').click();
  await button('Next clue →').waitFor();
  await checkPage(page);
  const topic = page.getByLabel('Filter by category');
  await topic.selectOption('policy');
  await page.waitForURL('**/*cat=policy');
  await el('[aria-label="Card context"]').waitFor({ state: 'detached' });

  // Old shared addresses start with the home HTML. Loading the first batch
  // of citations must preserve the open file when the map chunk is lazy.
  await open('?view=board&id=chatgpt');
  await page.waitForURL('**/board/?id=chatgpt');
  await button('Open file').click();
  await el('.dossier.embedded #sources blockquote').first().waitFor({ state: 'attached' });
  assert.equal(await el('.dossier.embedded .dossier-name h2').textContent(), 'ChatGPT');
  await checkPage(page);
  await topic.selectOption('research');
  await el('[aria-label="Card context"]').waitFor({ state: 'detached' });
  assert.equal(await el('#card-chatgpt').count(), 0);
  await page.goBack();
  await el('.map-summary').waitFor();
  await page.waitForFunction(() => {
    const canvas = document.getElementById('board-canvas')!.getBoundingClientRect();
    const card = document.querySelector('#card-chatgpt .subject')?.getBoundingClientRect();
    return card && card.left >= canvas.left && card.right <= canvas.right;
  });
  await page.getByLabel('Jump to era').selectOption('2026');
  await el('[aria-label="Card context"]').waitFor({ state: 'detached' });
  await page.waitForFunction(() => document.querySelector<HTMLSelectElement>('[aria-label="Jump to era"]')?.selectedOptions[0].text.includes('2026'));

  await open('board/?cat=product&id=chatgpt');
  await button('Follow connections').click();
  await el('.map-print.subject').waitFor();
  assert.equal(await topic.inputValue(), 'all', 'Following a thread should show both ends across topics');
  const clueId = new URL(page.url()).searchParams.get('clue');
  const expected = connections.find(l => l.from + '>' + l.to === clueId);
  assert(expected);
  await page.waitForFunction(text => document.querySelector('.thread-explanation')?.textContent === text, expected.note);

  // A card far beyond the visible columns must remain a reachable focus
  // target. Check the paint after a keyboard jump in each arrangement.
  await open('board/');
  await button('All').click();
  const jumpAcross = async (key: 'Home' | 'End') => {
    const stop = el('#board-canvas [data-card][tabindex="0"]');
    const before = await stop.getAttribute('data-card');
    await stop.press(key);
    await page.waitForFunction(old => {
      const card = document.activeElement as HTMLElement;
      const frame = document.getElementById('board-canvas')!.getBoundingClientRect();
      const rect = card.getBoundingClientRect();
      return card.dataset.card && card.dataset.card !== old && card.childElementCount > 0 &&
        rect.x >= frame.x && rect.right <= frame.right;
    }, before);
    assert.equal(await stop.count(), 1);
  };
  await jumpAcross('End');
  await jumpAcross('Home');
  await button('Group by topic').click();
  await jumpAcross('End');
  await jumpAcross('Home');
  await topic.selectOption('research');
  await page.waitForURL('**/*cat=research');
  await checkPage(page);
  await button('Highlights').click();
  await open('lead/games-fall/');
  await el('a[href*="board/?lead=games-fall"]').first().click();
  await button('Next rung →').click();
  await page.waitForURL('**/*rung=2');
  await open('latest/#news');
  const stories = ranked(storiesOf(headlines));
  const expectedUrls = stories.flat().map(h => h.url);
  const publishedUrls = () => el('a[data-headline]').evaluateAll(anchors => anchors.map(a => a.getAttribute('href')));
  assert.deepEqual(await publishedUrls(), expectedUrls);
  if (stories.filter(s => s.length === 1).length > 3) {
    await el('#news summary').click();
    assert(await el('#news time').last().isVisible());
    await checkPage(page);
  }
  await open('archive/?order=newest');
  await el('.news-panel summary').click();
  assert.deepEqual(await publishedUrls(), expectedUrls);
  await checkPage(page);
  await page.getByLabel('Era', { exact: true }).selectOption('1943');
  await el('.news-panel').waitFor({ state: 'detached' });
  await open('horizon/');
  const scenario = el('.scenario').first();
  const date = scenario.locator('time');
  const year = await date.boundingBox();
  assert(year && year.width > 40 && year.height < 50, 'Keep the scenario date on a single line');
  await scenario.locator('summary').click();
  assert(await scenario.locator('.outlook-connections a').first().isVisible());
  await checkPage(page);
  await el('.section-lead a[href*="/case/"]').click();
  const thread = el('.evidence .follow-claim').first();
  await thread.waitFor();
  await checkPage(page);
  const clueUrl = await thread.getAttribute('href');
  assert(clueUrl && clueUrl.includes('board/?clue='));
  await thread.click();
  const destination = new URL(clueUrl, base);
  const clue = connections.find(l => l.from + '>' + l.to === destination.searchParams.get('clue'));
  assert(clue?.note);
  await page.waitForURL(destination.href);
  await el('.thread-explanation').filter({ hasText: clue.note }).waitFor();
  await checkPage(page);
  await page.close();
  console.log((mobile ? 'Phone' : 'Desktop') + ' interactions passed.');
}

try {
  const staticPage = await browser.newPage({ javaScriptEnabled: false });
  observe(staticPage);
  for (const chapter of chapters) {
    await staticPage.goto(base + eraPath(chapter.year));
    assert.equal(await staticPage.locator('h1').textContent(), chapter.title);
    assert.equal(await staticPage.locator('a.proof').count(), chapter.cards.length);
    await checkPage(staticPage);
  }
  await staticPage.close();
  console.log('All era pages passed without JavaScript.');
  if (process.argv.includes('--all-pages')) {
    await checkRoutes(320, 'full');
    await checkRoutes(1366, 'brief');
  } else {
    await exercise(false);
    await exercise(true);
  }
  assert.deepEqual([...errors], []);
} finally {
  await browser.close();
  await server.close();
}
