# The AI Timeline

[Explore the board](https://mobahug.github.io/The_AI_Timeline/) · [Latest events](https://mobahug.github.io/The_AI_Timeline/latest/) · [Atom feed](https://mobahug.github.io/The_AI_Timeline/feed.xml) · [Deployment status](https://github.com/mobahug/The_AI_Timeline/actions/workflows/deploy.yml)

Trace a question through the history of artificial intelligence. Open a pinned photo to read the event, select a red thread to see why two events belong together, then follow the sources to check the claim. Each of seven eras has its own wall. The opening era, 1943–1973, follows the people and machines that gave AI its name.

The record covers 1900 through 2026. Later scenarios through 2050 carry confidence labels and a rationale. The news desk lists unreviewed publisher headlines separately.

## Explore

| Destination | What to try |
| --- | --- |
| [Evidence board](https://mobahug.github.io/The_AI_Timeline/) | Switch eras at the bottom. Drag photos, pan and zoom on a desktop. Scroll through the prints on a phone. |
| [Timeline](https://mobahug.github.io/The_AI_Timeline/archive/) | Search all records, filter by era and topic, or switch between list, gallery and photo views. |
| [Case files](https://mobahug.github.io/The_AI_Timeline/leads/) | Follow one question across events and inspect each step on the full board. |
| [Full board](https://mobahug.github.io/The_AI_Timeline/board/?id=chatgpt) | Explore the network around ChatGPT. Group by topic to see parallel developments. |
| [Latest](https://mobahug.github.io/The_AI_Timeline/latest/) | Read recent additions, check open questions and follow publisher links. |

Press `/` or `Ctrl/⌘ K` to search. Press `Escape` to close an open panel. Saved events and reading preferences stay in your browser. A link to an event, era or connection can be shared without an account.

## Run locally

Use Node.js 24 and a full Git checkout. The build reads the repository history to date entries in the feed and on event pages.

```sh
git clone https://github.com/mobahug/The_AI_Timeline.git
cd The_AI_Timeline
npm ci
npm run dev
```

Open the development URL printed by Vite. The development base is `/`. The production preview uses `/The_AI_Timeline/`.

## Verify a release

```sh
npm test
npm run build
npm run verify:dist
npm run test:browser
npm run test:routes
npm run preview
```

- `npm test` type-checks TypeScript and runs Vitest, including the graph, editorial rules, news parser, routes, server output and share images.
- `npm run build` generates the sitemap, Atom feed, browser bundles, thumbnails, share images and static HTML in `dist/`. Fonts, photos and article extracts are local. A normal build makes no requests to publishers.
- `npm run verify:dist` checks the sitemap against the rendered pages and validates internal links, fragments, asset references and page metadata.
- `npm run test:browser` starts a temporary local server. It exercises desktop and touch controls in Chromium and checks all seven eras with JavaScript disabled. Use `CHROME_PATH` to point to a local Chrome or Chromium executable if needed.
- `npm run test:routes` loads every sitemap URL in Chromium at 320 pixels with full detail and at 1366 pixels in brief mode. It catches layout overflow, missing images, unexpected requests and errors during hydration.

[GitHub Actions](.github/workflows/deploy.yml) tests the site, builds it, checks the static output and exercises it in Chrome before publishing `dist/` to GitHub Pages. Each deployment checks that Pages serves the expected commit and exact headline edition. Pushes to `main` also submit changed URLs to IndexNow. See [search engines](docs/search-engines.md) for indexing details.

## Update the record

1. Read the [data schema](docs/SCHEMA.md). Add a stable ID, accurate date, short summary and supporting sources in `data/events.json`. Check the quoted passage against the original. The optional command `npm run check:quotes -- --cards <id>` can help find transcription errors.
2. Explain each connection in `data/links.json`. Check the dates and describe what passed between the events. Distinguish shared context from direct influence. Review affected case files and open questions in `data/leads.json` and `data/watch.json`.
3. If an event belongs on an era wall, edit `data/board.json` and check its connections. Keep photo credits in `data/photos.json`. Run `npm run cache:extracts` for new Wikipedia citations.
4. Update the review date in `data/threads.json`. Run `npm run gen:sitemap` after adding or removing a page. Run the release checks and commit the sitemap with the data.

### News desk

GitHub Actions checks eleven RSS feeds every four hours and publishes changes to the [news desk](https://mobahug.github.io/The_AI_Timeline/latest/#news). A second daily job keeps [one issue](https://github.com/mobahug/The_AI_Timeline/issues) listing what needs an editor. The workflow has read-only access to the code. Historical events, quotations and connections stay under editorial review.

`npm run news:check` previews stories locally. `npm run news:sync` updates the local copy in `data/news.json`. Neither requires an API key. See [the news guide](docs/news.md) for selection rules, manual runs and recovery.

## Code map

- `src/components/Landing.tsx` and `src/components/wall/` render the evidence board. `src/lib/chapters.ts` defines era boundaries and links.
- `src/lib/data.ts` builds the graph. `scripts/split-events.ts` separates small event summaries, search text and detailed records. `src/lib/papers.ts` loads details in batches as readers navigate.
- `src/lib/views.ts`, `src/lib/url.ts` and `src/lib/pages.ts` define views, deep links and the list of indexable pages.
- `scripts/prerender.ts` writes static pages with canonical URLs, structured data and social previews. `scripts/share-images.tsx` uses the same credited photos and fonts as the site.

## Licences

The [code](LICENSE) is licensed under PolyForm Noncommercial 1.0.0. The project's [original writing](LICENSE-CONTENT.md) is licensed under CC BY-NC-ND 4.0. Quoted passages and headlines belong to their publishers. Wikipedia extracts are CC BY-SA 4.0. Images retain their individual [Wikimedia Commons licences](https://mobahug.github.io/The_AI_Timeline/about/#photographs). Font licences are included in [public/fonts](public/fonts).
