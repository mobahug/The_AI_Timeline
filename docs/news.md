# Updating the news desk

The [news desk](https://mobahug.github.io/The_AI_Timeline/latest/#news) lists ten recent headlines with direct publisher links. Readers make no requests to publishers until they follow a link. The collector runs on Node 24, needs no keys, and uses no paid services or database.

## Refreshing the list

Run these commands from a full clone after `npm ci`.

```sh
npm run news:check   # print a live preview and leave the working tree unchanged
npm run news:sync    # update only data/news.json
npm test
npm run build
```

Check the changes in `git diff -- data/news.json`. Commit the snapshot to keep it across deployments. A push to main publishes the checked-in snapshot. For a one-off live refresh, use **Actions → Deploy to GitHub Pages → Run workflow** on main with **Refresh the news desk** enabled. This refreshes the build artifact only. A later push will use the latest committed snapshot.

## How candidates are selected

- The RSS 2.0 allowlist in [scripts/news.ts](../scripts/news.ts) covers MIT News, MIT Technology Review, Ars Technica, TechCrunch, Google, Google DeepMind, Hugging Face and OpenAI. Each feed has a 15-second timeout and a 3 MB limit. No article HTML is fetched.
- The collector keeps plain headlines with a publication time in the past 14 days and an HTTPS URL on the configured publisher origin. It checks topic keywords, drops common promotions, removes tracking parameters and ignores links or titles already in the event file. It keeps at most two stories per publisher. Two publications can describe the same story in different words.
- If a publisher is unavailable, its recent entries may stay. A complete outage or empty selection exits with an error and leaves the snapshot alone. Identical results produce no write. Dynamic timestamps, full articles and model-generated prose are excluded.
- To add a feed, add its publisher name and canonical feed URL to the allowlist. Check the publisher’s terms, then run the preview. A publisher that sends article links through another domain needs an explicit editorial decision.

## Turning a headline into an event

1. Open the source and find the underlying paper, filing, public record or announcement. Separate what the author claims from what the evidence demonstrates.
2. Check for an existing event. Revise it if this is a correction. For a new event, follow the schema in [the project guide](../README.md), quote a short supporting passage, and connect the event to related records with the reason for each link.
3. Refresh the news snapshot. The new citation removes the matching headline. Update outstanding items in `data/watch.json`, record the review date in `data/threads.json`, and run the checks above.

## Daily operation later

No timer is enabled. A future daily job could use GitHub’s standard Linux runner for this public repository, run the sync, test the result and publish only when the file changes. Keep repository write access limited to storing the snapshot if that is needed. A push made with a workflow’s built-in token usually does not trigger a second workflow, so use the same Pages build for the refresh or call a reusable build. Keep the existing deployment concurrency group. Verify [GitHub’s Actions billing rules](https://docs.github.com/en/billing/concepts/product-billing/github-actions) if the repository becomes private or uses larger runners.

The historical record, editorial links, quotations, review dates and Atom feed stay under human review. A new headline alone establishes none of them.
