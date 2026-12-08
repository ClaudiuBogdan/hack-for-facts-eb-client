# Act page: a time limit on the server's wait (short design)

**Owner, 4 December 2026:** "Plan it after SEO": after the legislation SEO work is on dev, write a short plan,
including what crawlers get after the limit, and show it before building. The SEO work is on dev.
**Decision, 8 December 2026 (question dialog):** "Yes, build it". Branch `feat/legal-act-deadline`.

## The problem

`/legislation/acts/$actId` sends no HTML until its loader has the act (`src/routes/legislation/acts/$actId.tsx`:
`await fetchLegalActDetail(…)`, no limit). When the API is slow, a visitor who opens an act by its address, or
arrives from a search engine, looks at a blank tab for as long as the API takes. Entity, company and Parliament
record pages already stop waiting after 2 seconds (`entity-page-ssr-deadline.ts`, `parliament-record-loader.ts`).
The act's access signal already has its own 2-second limit; the act itself has none.

## Approaches

- **A. The same limit as the other detail pages (chosen).** Reuse `createEntityPageSsrDeadline` and
  `settleWithinDeadline`, and the one runtime switch `ENTITY_PAGE_SSR_DEADLINE_MS` (2 s by default, `0` turns it
  off).
- **B. Stream the page** (send the frame, then the act). The right long-term shape, but it changes how the act's
  head, status code and cache headers are decided; too large for this fix.
- **C. Leave it.** The blank tab stays.

## Design (A)

Only the server render changes; a navigation inside the app keeps today's behaviour (the page's own skeleton).

| The act read, on the server | The answer |
|---|---|
| arrives in time | as today: 200, the act's head, cached 10 minutes |
| says the act does not exist | as today: 404 |
| fails | as today: the error page (an outage is never a 404) |
| is still running at the limit | **503, `Retry-After: 5`, `no-store`**; the page's frame with its loading skeleton; no act title, no canonical, no structured data |

After a late answer the browser reads the act itself (`useLegalAct` already does when the loader gave none) and
shows it; the loader runs once more in the browser so the tab's title and head become the act's.

**What crawlers get after the limit:** a 503 that asks them to come back, never a page to index. Search engines
treat a 503 as temporary and keep the last indexed copy; link previews retry. Nothing about the shell is cached,
by us or by the CDN. The late read is logged (the act's id and "passed the SSR deadline"), so a slow API shows in
the logs.

## Tests

The loader under a fake clock: in time, missing, failed, late (503 marked, no `seo` in the data, the read's
abort signal untouched); the headers function answers `no-store` for a late render; the lazy route passes no
act to the page after a late render and re-runs the loader once.

## Left to the builder

Where the late state lives in the loader's data (a `degraded: true` field or a status union); the log's wording.
