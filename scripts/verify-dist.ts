/** Check what a crawler or a reader with scripting disabled actually receives.
 * Run after the production build. No development server or network required. */
import { readdirSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { deepStrictEqual } from 'node:assert/strict';
import headlines from '../data/news.json' with { type: 'json' };
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'parse5';
import type { DefaultTreeAdapterTypes as HTML } from 'parse5';
import { HOST, ORIGIN } from './site';
import { ranked, storiesOf } from '../src/lib/news';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const read = (file: string) => readFileSync(join(dist, file), 'utf8');
const revision = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
deepStrictEqual(JSON.parse(read('latest/news.json')), { revision, headlines }, 'News edition differs from the release');
const publishedLinks: string[] = [];
const files = new Set(readdirSync(dist, { recursive: true, encoding: 'utf8', withFileTypes: true })
  .filter(e => e.isFile()).map(e => join(e.parentPath, e.name).slice(dist.length).replaceAll('\\', '/')));
const sitemap = [...read('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1].replaceAll('&amp;', '&'));
const urls = new Set(sitemap);
const problems = new Set<string>();
const targets = new Map<string, Set<string>>();
const anchors = new Map<string, string>();
const titles = new Map<string, string>();
let totalLinks = 0;
const textOf = (n: HTML.Node): string => 'childNodes' in n ? n.childNodes.map(textOf).join('') : '#text' === n.nodeName && 'value' in n ? n.value : '';

if (!urls.size || urls.size !== sitemap.length) problems.add('Empty sitemap or duplicate URLs');
for (const file of files) {
  if (/(^|\/)index\.html$/.test(file)) {
    const url = ORIGIN + file.slice(0, -'index.html'.length).split('/').map(encodeURIComponent).join('/');
    if (!urls.has(url)) problems.add('Unlisted page ' + url);
  }
}
for (const page of urls) {
  if (!page.startsWith(ORIGIN) || !page.endsWith('/')) throw new Error('Invalid sitemap URL ' + page);
  const local = decodeURIComponent(page.slice(ORIGIN.length));
  const fail = (message: string) => problems.add((local || '/') + ' — ' + message);
  const ids = new Set<string>();
  const meta = new Map<string, string>();
  let heading = 0, main = 0, canonical = 0, structured = 0, title = '';
  targets.set(page, ids);

  function checkLink(value: string) {
    totalLinks++;
    const url = new URL(value, page);
    if (url.origin !== HOST) return;
    if (!url.href.startsWith(ORIGIN)) { fail('Outside base path ' + value); return; }
    const clean = url.origin + url.pathname;
    const file = decodeURIComponent(clean.slice(ORIGIN.length)) + (clean.endsWith('/') ? 'index.html' : '');
    if (!files.has(file)) fail('Missing file ' + value);
    if (url.hash && !url.search && file.endsWith('index.html')) anchors.set(clean + url.hash, local);
  }

  function visit(node: HTML.Node) {
    if ('tagName' in node) {
      const tag = node.tagName;
      const a = Object.fromEntries(node.attrs.map(attr => [attr.name, attr.value]));
      if (a.id) {
        if (ids.has(a.id)) fail('Duplicate id ' + a.id);
        ids.add(a.id);
      }
      if (tag === 'a' || tag === 'link') {
        if (tag === 'a' && local === 'latest/' && a['data-headline'] !== undefined) publishedLinks.push(a.href);
        if (a.href) checkLink(a.href);
        if (a.rel === 'canonical') {
          canonical++;
          if (a.href !== page) fail('Wrong canonical ' + a.href);
        }
      }
      if (tag === 'img' && !('alt' in a)) fail('Missing alt on ' + a.src);
      if (a.src) {
        if (new URL(a.src, page).origin !== HOST) fail('External asset ' + a.src);
        checkLink(a.src);
      }
      if (a.srcset) for (const part of a.srcset.split(',')) checkLink(part.trim().split(/\s+/)[0]);
      if (tag === 'title' && node.namespaceURI.endsWith('xhtml')) title = textOf(node);
      if (tag === 'meta' && (a.name || a.property)) meta.set(a.name || a.property, a.content);
      if (tag === 'h1' && textOf(node).trim()) heading++;
      if (tag === 'main') main++;
      if (tag === 'script' && ['application/json', 'application/ld+json'].includes(a.type)) {
        const payload = JSON.parse(textOf(node));
        if (a.type === 'application/ld+json') {
          if (!Array.isArray(payload) || !payload.length || payload.some(o => o['@context'] !== 'https://schema.org' || !o['@type'])) fail('Invalid JSON-LD');
          structured++;
        }
      }
    }
    if ('childNodes' in node) node.childNodes.forEach(visit);
  }
  visit(parse(read(local + 'index.html')));
  if (main !== 1 || heading !== 1) fail('Expected one main and one h1. Found ' + main + ' and ' + heading);
  if (!title || title !== meta.get('og:title')) fail('Missing or inconsistent title');
  if (titles.has(title)) fail('Title repeated on ' + titles.get(title));
  titles.set(title, local);
  const description = meta.get('description');
  if (!description || description.length > 160 || description !== meta.get('og:description')) fail('Invalid description');
  if (canonical !== 1 || meta.get('og:url') !== page || structured !== 1) fail('Missing or inconsistent canonical, social URL or structured data');
  const image = meta.get('og:image');
  if (!image?.startsWith(ORIGIN) || !meta.get('og:image:alt')) fail('Missing share image or description');
  if (image) checkLink(image);
}
deepStrictEqual(publishedLinks, ranked(storiesOf(headlines)).flat().map(h => h.url), 'The rendered news links must match the published edition');
for (const [url, from] of anchors) {
  const [to, id] = url.split('#');
  if (!targets.get(to)?.has(decodeURIComponent(id))) problems.add(from + ' — Missing anchor ' + url);
}
console.log('Checked ' + urls.size + ' pages and ' + totalLinks + ' links and asset references.');
if (problems.size) {
  console.error([...problems].slice(0, 30).join('\n'));
  console.error(problems.size + ' distinct issues.');
  process.exitCode = 1;
}
