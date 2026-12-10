# Saved charts in IndexedDB — design

Owner, 10 Dec 2026: store the saved charts in the browser database, as the maps editor does, and carry the charts
already in localStorage over so nobody loses one. It must feel fast, the code must be clean and well structured, and
the URL state stays as it is for sharing. Chosen approach: **A — an async chart store on Dexie**.

## Unchanged

- The chart being edited lives in the address: `chartUrlStateSchema`, the `chart` parameter and the compressed `z`
  format are untouched, so every shared link keeps working. The address is the source of truth; the database keeps
  the copy behind the list, favourites, categories and backup.
- The database stores the same shape localStorage held: `ChartSchema` plus `favorite`, `deleted`, `categories`.
- Behaviour of the editor, the list, favourites, categories, backup, import and paste-to-import.

## Why

- Today every edit, undo, redo and star reads the whole `saved-charts` string, validates every chart with Zod and
  writes the whole list back, synchronously, inside the navigation that applies the edit. The cost grows with the
  number of saved charts.
- localStorage holds about 5 MB per site; when full, the save fails with only a console warning.

## Goals, non-goals, anti-goals

- Goals: charts and categories in IndexedDB; nothing on the edit path waits on storage or touches more than the one
  chart; existing charts migrated automatically; same behaviour everywhere.
- Non-goals: local version history for charts, server sync, new UI.
- Anti-goals: an edit that waits on the database; an edit that lands on the wrong chart or before the chart's save;
  the list flashing "No charts yet" before it has read.

## Structure

`src/components/charts/local-store/`:

- `stored-chart.ts` — `storedChartSchema`, `chartCategorySchema`, their types, and the tolerant parsers used on read
  (schema defaults are how older charts keep opening; an invalid record is skipped and logged).
- `charts-db.ts` — the Dexie database `charts-local` v1: `charts` (`id`, multi-entry `*categories`), `categories`
  (`id`), `meta` (`key`). Dexie is imported only here, and this module is loaded with `import()` on the first
  storage call, so no page carries Dexie until it touches saved charts.
- `migrate-local-storage.ts` — the one-time copy, run in one transaction on the first storage call of a page.
- `write-queue.ts` — one serial queue: every storage call runs in issue order (a read sees every earlier write);
  edits of the same chart that have not started yet collapse into the latest.
- `charts-backup.ts` — the backup file schema and the pure import preview and plan.
- `charts-store.ts` — the store: every operation async, all through the queue, each write one transaction on what
  it touches; a `BroadcastChannel` message after each write so other tabs' lists reload.

`src/components/charts/chartsStore.ts` is replaced by `local-store/charts-store.ts`; callers import `chartsStore`.

## Write path (the editor)

- Entering `/charts/$chartId` (`onEnter`): `saveChart(chart)` — adds the chart if this browser has none under its
  id; never overwrites. Queued, not awaited; the route no longer loads the store before entering.
- Each edit, undo and redo: `updateSavedChart(chart)` — merges the address's chart into the saved one, keeping
  `favorite`, `deleted` and `categories`; nothing if the chart was never saved. Queued and coalesced per chart, not
  awaited. The search updaters do only that: no read, no validation of other charts.
- Order: the save on entering is queued before the editor can issue an edit, and the queue keeps that order; an
  edit never replaces a pending save.
- Errors: a failed background write is logged (Sentry) and never becomes an unhandled rejection.
- No debounce: a write starts as soon as the queue is free. A tab closed within milliseconds of its last edit can
  lose that edit from the list's copy; the address (history entry) still holds it.

## Read path (the list)

- The list reads once on mount (`loaded` flag: no empty-state flash), parsing each record tolerantly.
- Star, category and delete update the list's own state at once and write in the background, as today.
- Other tabs: their writes post on `BroadcastChannel('charts-local')`; the list reloads on a message from another
  tab only, so the tab's own clicks never trigger a re-read and re-parse of every chart.

## Migration

On the first storage call of a page, in one rw transaction over `charts`, `categories` and `meta`: if
`meta['migrated-from-local-storage']` is absent, read `saved-charts` and `chart-categories`, keep the entries that
parse (first one wins on a repeated id), add those the database lacks (read the keys first: a failing `bulkAdd`
would abort the whole transaction), then write the marker with the counts. Two tabs at once are safe: the second
finds the marker. The localStorage keys stay as a backup; a later release deletes them.

## Owner decisions (10 Dec)

- No localStorage fallback: if IndexedDB cannot open, the list is empty and saves fail (logged); the old keys stay.
- Migrate once; edits from a tab left open across the deploy stay only in the kept localStorage copy.

## Other changes

- Import runs in one transaction (all or nothing), replacing the hand-rolled rollback.
- Cookie policy (RO, EN): the chart keys move from the localStorage line to the IndexedDB line.
- Tests: unit tests on `fake-indexeddb`; `chart-compressed-link.spec.ts` checks the database, not localStorage, for
  "nothing saved under the placeholder"; `charts-redesign.spec.ts` keeps seeding localStorage, which exercises the
  migration end to end.
