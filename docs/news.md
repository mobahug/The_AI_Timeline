# Updating the news desk

The [news desk](https://mobahug.github.io/The_AI_Timeline/latest/#news) and [newest-first timeline](https://mobahug.github.io/The_AI_Timeline/archive/?order=newest) show up to 24 dated publisher headlines. Stories that several publishers report come first. A recent card, person or organisation shows the headlines that name it. Opening an article is the only time a reader contacts its publisher. The public repository uses standard GitHub-hosted Linux runners and GitHub Pages. No AI service, database, personal token or paid API is needed.

## Publishing on GitHub Pages

[Deploy to GitHub Pages](https://github.com/mobahug/The_AI_Timeline/actions/workflows/deploy.yml) runs on the default branch. The build job has read-only repository access. Only the deployment job has permission to publish to Pages.

| Trigger | What happens |
| --- | --- |
| Every four hours from **02:17 UTC** | Read the eleven RSS feeds. Skip the build and deployment if the edition and source commit are already live. |
| Push to `main` | Always build the new code. Carry recent headlines forward from the last published edition and the checked-in copy. This path makes no requests to publishers. |
| **Run workflow** with the checkbox selected | Perform the same check as a scheduled run. |
| **Run workflow** with the checkbox cleared | Republish the checked-in edition without reading publishers or the previous site. |

Each publication runs tests, validates the built pages and exercises the interface in Chrome. The [published edition](https://mobahug.github.io/The_AI_Timeline/latest/news.json) records the source commit and headlines. The workflow compares its exact contents with the deployed file. This lets the next run carry headlines forward without writing daily commits to `main`. The repository copy remains a fallback and supports offline builds.

## Inspecting a run

1. Open the [workflow history](https://github.com/mobahug/The_AI_Timeline/actions/workflows/deploy.yml). The run summary reports the selected headline count and whether publication was needed. Look in **Prepare the news desk** for publisher warnings.
2. A complete feed outage or empty selection stops the refresh. Readers keep the last successful deployment. Retry with **Run workflow** on `main` after the problem clears.
3. For an incorrect headline, check the publisher and update the selection rules if needed. The unchecked manual option restores the committed copy immediately. The next scheduled check will apply the current selection rules.

GitHub can delay [scheduled workflows](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule) and can disable them after 60 days without repository activity in public repositories. Re-enable the workflow in Actions if necessary. Check [Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions) if the repository becomes private or uses larger runners.

## Local review

Run these commands from a full clone after `npm ci`.

```sh
npm run news:check   # preview candidates without writing files
npm run news:sync    # update only data/news.json
npm test
npm run build
npm run verify:dist
```

Review `git diff -- data/news.json public/sitemap.xml` before committing a new fallback edition. The `news:pages` command is reserved for the workflow runner.

## How candidates are selected

- The RSS 2.0 allowlist in [scripts/news.ts](../scripts/news.ts) covers MIT News, MIT Technology Review, Ars Technica, TechCrunch, Google, Google DeepMind, Hugging Face, OpenAI, WIRED, BBC and The Guardian (its opinion and culture sections left out). Each feed has a 15-second timeout and a 3 MB limit. No article HTML is fetched.
- The collector keeps plain headlines with a publication time in the past 14 days and an HTTPS URL on the configured publisher origin. It checks topic keywords, drops common promotions, removes tracking parameters and ignores links or titles already in the event file. It keeps at most three stories that only one publisher carries from each.
- Two headlines count as one story when they come from different publishers within three days and share at least three telling words that make up a good part of the shorter title ([src/lib/news.ts](../src/lib/news.ts)). The rule is strict: a missed pair leaves two rows, a false one would join two events. Names are matched the same way as on the cards, without short names that usually mean someone else.
- If a publisher is unavailable, its recent entries may stay. A complete outage or empty selection exits with an error and leaves the snapshot alone. Identical results produce no write. Dynamic timestamps, full articles and model-generated prose are excluded.
- To add a feed, add its publisher name and canonical feed URL to the allowlist. Check the publisher’s terms, then run the preview. A publisher that sends article links through another domain needs an explicit editorial decision.

## The to-do list

The [desk workflow](../.github/workflows/desk.yml) runs daily and keeps one GitHub issue, which it opens itself and closes when nothing waits. It lists stories that several publishers report and no card covers, watch-list dates and scenario years that have passed, and predictions due a verdict. On Mondays, or when run by hand with the box checked, it also reads every quoted page and lists the quotes that are gone; pages that refuse GitHub's machines are not counted as missing. It can write issues and nothing else, so it cannot change the site. Preview it with `npm run desk`.

Its text is rewritten on each run. Ticks and edits do not last: an item leaves when the board has dealt with it. GitHub notifies watchers when the issue opens, not when it is updated.

## Turning a headline into an event

1. Open the source and find the underlying paper, filing, public record or announcement. Separate what the author claims from what the evidence demonstrates.
2. Check for an existing event. Revise it if this is a correction. For a new event, follow the schema in [the project guide](../README.md), quote a short supporting passage, and connect the event to related records with the reason for each link.
3. Refresh the news snapshot. The new citation removes the matching headline. Update outstanding items in `data/watch.json`, record the review date in `data/threads.json`, and run the checks above.
