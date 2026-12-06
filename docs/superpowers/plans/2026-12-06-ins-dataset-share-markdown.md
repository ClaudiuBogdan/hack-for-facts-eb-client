# INS dataset share image and Markdown: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/ins/seturi/$cod` shares an image of exactly what the page shows (layout C), and answers `/ins/seturi/<CODE>.md` with the approved Markdown.

**Architecture:**
- One pure function turns the route's own reads into what the page shows: the page's `resolveDetailSelection` plus `deriveDetailSeriesView`, then labels. That view feeds both the image adapter and the Markdown renderer, so neither can drift from the page.
- The image is a new family in the existing share-image engine (registry, worker pool, cache, static fallback).
- The Markdown is a new entry in the agent Markdown registry.

**Tech Stack:**
- TanStack Start routes
- Lingui (`dynamicActivate`, `translatorFor` + `msg`)
- satori/resvg through `drawPng`
- vitest

**Spec:** `docs/superpowers/specs/2026-12-06-ins-dataset-share-markdown-design.md` (approved by the owner, 6 Dec 2026)

## Global Constraints

**Image rules** (spec §Constraints):
- 1200×630, split theme, Inter;
- text at least 22 px; PNG under 100 KB;
- the brand column's foot empty;
- the engine's 11-digit text guard;
- `iv` from `SHARE_IMAGE_VERSIONS`;
- a static fallback, `no-store`, for anything not drawn from complete data.

**Inputs and language:**
- The INS code check is the sitemap's: `/^[A-Z0-9][A-Z0-9_.-]{0,63}$/u`. Anything else gets the static image, with no read, no cache key and no log of the value.
- Romanian unless the page URL has `lang=en` (`shareImageLang`); never from a cookie.
- No literal in an added line has a run of 13 or more digits. Build such values from shorter strings.

**Commits:**
- subjects at most 50 characters, conventional style;
- no AI-attribution trailers.

**Running things:**
- Every test, check and build runs as `RUN <command>`, where `RUN` = `flock -x /home/sysadmin/projects/agent-sessions/client-heavy.lock systemd-run --user --wait --pipe -q -p MemoryMax=8G -p MemorySwapMax=0 --working-directory=/home/sysadmin/projects/worktrees/client-ins-share`.
- No edits while it runs.

**Translations:** new Lingui ids are extracted (`yarn i18n:extract`). Each gets its ro msgstr = the Romanian source and its en msgstr translated by hand. `admin.po` and `pnrr.po` are restored after extracting.

## Review Focus

1. **A shared URL with `din`/`pana`:** the image's latest, maximum and chart cover the page's window, not the whole series. Task 1 test `uses the page's year window`.
2. **The newest period is provisional, or has no value:** the latest figure carries the page's status words, and never a later readable value passed off as the newest. Task 1 test `carries the page's status on the latest value`.
3. **`lang=en` on a set whose `name_en` is empty:** the Romanian name, never the code alone or "undefined". Task 1 test `falls back to Romanian names`.
4. **The same view, keys in another order or with extra keys** (`?b=1&a=2` vs `?a=2&b=1`, plus `utm_source`): one cache key. Task 3 test `one cache key per view`.
5. **A county-level or national selection:** the subtitle names the county alone, or "România"; never ", null". Task 1 test `names counties and the country`.

---

### Task 0: Workspace and fixtures

**Files:**
- Create: `src/features/statistics/test/ins-share-reads/{POP107D-siruta-65342,POP107D,SOM101E-siruta-65342,SOM101F-siruta-65342}.json`
- Create: `src/features/statistics/test/ins-share-fixtures.ts`
- Remove: `/home/sysadmin/projects/worktrees/client-spatial-place/src/__design__/` (the design fetch harness)

**Interfaces:**
- Produces: `insShareRead(name: 'POP107D-siruta-65342' | 'POP107D' | 'SOM101E-siruta-65342' | 'SOM101F-siruta-65342'): { search: StatisticsDatasetDetailSearch; tier0: StatisticsDatasetTier0; series: ResolvedDatasetSeries }`.

- [ ] **Step 1:** Hard-link `node_modules`, as in `scratchpad/sp-setup.sh`, from `client-spatial-place`, whose `package.json` and `yarn.lock` must be identical. Copy `.husky/_`.
- [ ] **Step 2:** Write `design/trim-fixtures.py` in the agent-sessions workspace and run it.
  - **Input:** `design/reads/*.json`.
  - **It keeps:**
    - `search` and `tier0.latest`;
    - `tier0.dataset`, without `metadata.custody_sha256` and `metadata.transform_contract_sha256`;
    - `series.{nativeContract, representative, issues}`;
    - `series.series.{nativeContract, readMode, inspectionTruncated, totalCount, sourceDescriptor}`;
    - each observation's `{id, dataset_code, value, value_status, time_period, territory, unit, classifications}`, plus `dimensions.geography.{pairs, resolution, flags, resolvedTerritory}`.
  - **Expected:**
    - four files, each under 200 KB;
    - `grep -cE '[0-9]{13,}'` gives 0 on each.
- [ ] **Step 3:** Write `ins-share-fixtures.ts`. It imports the JSON and casts it through the zod schemas the API layer already uses, so a fixture that drifts from the contract fails to load. Commit: `test(ins): share fixtures from real reads`.

### Task 1: The page's view, as data

**Files:**
- Create: `src/features/statistics/lib/ins-share-view.ts`, `src/features/statistics/lib/ins-share-view.test.ts`
- Modify: `src/lib/ins/source-contract.ts:45-48` (type `resolvedTerritory.parentNameRo?: string | null` and `nameRo`)

**Interfaces:**
- Consumes:
  - `insShareRead` (Task 0);
  - `resolveDetailSelection`;
  - `deriveDetailSeriesView`;
  - `getDatasetDataStatus`;
  - `shortIndicatorName`, `datasetDisplayName`, `comparisonPlaceName`;
  - `figureUnitWord`, `describeValueStatus`, `formatHubPeriod`, `insText`.
- Produces:
  ```ts
  export type InsShareFigure = { readonly value: number; readonly text: string; readonly period: string; readonly periodText: string }
  export type InsShareView = {
    readonly code: string
    readonly title: string              // shortIndicatorName of the locale's name, Romanian fallback
    readonly officialName: string       // datasetDisplayName
    readonly place: string              // "Târgoviște, Dâmbovița" | county alone | "România"/"Romania"
    readonly filters: readonly string[] // non-"Total" classification labels, page order
    readonly unitWord: string           // figureUnitWord, as the page's summary
    readonly cadence: 'ANNUAL' | 'QUARTERLY' | 'MONTHLY'
    readonly updated: string            // dataset.metadata.source_last_update (YYYY-MM-DD)
    readonly state:
      | { readonly kind: 'series'; readonly points: readonly { readonly period: string; readonly value: number | null }[];
          readonly latest: InsShareFigure & { readonly status: string | null }; readonly peak: InsShareFigure; readonly trough: InsShareFigure;
          readonly mean: number; readonly rows: readonly { readonly period: string; readonly periodText: string; readonly text: string; readonly status: string | null }[] }
      | { readonly kind: 'card'; readonly reason: string } // catalog-only, incomplete, unavailable source, empty cell
  }
  export function insShareView(input: { readonly dataset: InsDatasetDetails; readonly latest: StatisticsLatestValue | null; readonly resolved: ResolvedDatasetSeries | null; readonly search: StatisticsDatasetDetailSearch; readonly locale: 'ro' | 'en' }): InsShareView | null // null: a selection the page refuses (resolved.series === null with issues)
  ```
  - `points` are the page chart's points (`view.chartSeries.points`, capped at 200 as the page caps them).
  - `rows` are every row of `view.windowedRows`.
  - The figures come from `view.windowStats`. `latest` is `view.latestSourceRow`, with `describeValueStatus` when it has a status.
  - Number text uses the page's formatter, with the locale's digits.

- [ ] **Step 1: Write the failing tests** in `ins-share-view.test.ts`. They call `dynamicActivate(locale)` first, as the HTML render does.
  - `mirrors POP107D for Târgoviște`:
    - `title === 'Populatia dupa domiciliu la 1 ianuarie'`;
    - `place === 'Târgoviște, Dâmbovița'`;
    - `filters` is `[]`;
    - `state.kind === 'series'`;
    - `latest.value === 85122` with `latest.period === '2026'`;
    - `peak.value === 100971` with `peak.period === '1997'`;
    - `rows.length === 35`;
    - every figure equals the page's: `deriveDetailSeriesView(...).windowStats` for the same input.
  - `uses the page's year window`: with `{ teritoriu: 'siruta:65342', din: 2000, pana: 2010 }`:
    - `rows[0].period === '2000'`, `latest.period === '2010'`;
    - `peak` lies inside 2000–2010.
  - `carries the page's status on the latest value`: copy the fixture with the newest row's `value_status` set to `'p'`. Then `latest.status === 'date provizorii'`. With its `value` set to `null`, `latest` is the page's absent row (period 2026, status as given), not 2025.
  - `takes the cadence the page takes`:
    - SOM101E: `cadence === 'MONTHLY'` and `points.length <= 200`;
    - with `frecventa: 'ANNUAL'`, `cadence === 'ANNUAL'`.
  - `names counties and the country`:
    - POP107D without a selection gives `place === 'România'` (`'Romania'` in en);
    - the Târgoviște fixture with `parentNameRo: null` gives `place === 'Târgoviște'`.
  - `falls back to Romanian names`: in en, with `name_en: ''`, `title` is the Romanian short name.
  - `draws a card when the page has no figure`:
    - `data_status: 'CATALOG_ONLY'` gives `state.kind === 'card'`;
    - `canDerive` false (a non-geographic fixture with no pins, or `clasificari` naming a missing member) gives a card or `null`, as the page decides.
  - `formats percentages as the page does`: SOM101F `latest.text` is `'0,6'` and `unitWord` is the page's percent word.
- [ ] **Step 2:** `RUN npx vitest run src/features/statistics/lib/ins-share-view.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 3:** Implement `insShareView` in `ins-share-view.ts`.
  - It calls the page's functions in the page's order: `resolveDetailSelection({ search, dataset, latest, representative: resolved?.representative ?? null })`, then `deriveDetailSeriesView({ series: resolved?.series ?? undefined, scope, canDerive, search, answered: true })`.
  - It ports no logic from the design drafts.
  - The county name comes from the first row's `dimensions.geography.resolvedTerritory.parentNameRo`, normalised with `normalizeRomanianDiacritics`.
- [ ] **Step 4:** Run the tests again. Expected: PASS. Then `RUN yarn run check`. Expected: exit 0.
- [ ] **Step 5:** Commit: `feat(ins): the page's view as share data`.

### Task 2: Layout C template

**Files:**
- Create: `src/server/share-images/templates/ins-dataset.tsx`, `src/server/share-images/templates/ins-dataset.test.tsx`

**Interfaces:**
- Consumes: `InsShareView` (Task 1); `ShareCanvas`, `Title`, `Figures`, `Spacer`, `Text`, `contentWidth`, `drawable` from `parts.tsx`; `SHARE_THEMES.split`.
- Produces: `export type InsDatasetShareData = { readonly view: InsShareView; readonly current: boolean }` and `export function renderInsDatasetShare({ data, locale, assets }: { data: InsDatasetShareData; locale: ShareImageLocale; assets: ShareImageAssets }): ReactElement`.

- [ ] **Step 1: Write the failing tests:**
  - `draws layout C`:
    - for the Târgoviște view, the checked tree (`checkedTree`) holds the title, "Târgoviște, Dâmbovița", "85.122" (twice: at the line's end and in the figures), "maxim 100.971", "POP107D", "Statistici INS", "2026" and "INS Tempo, 2 apr. 2026";
    - `drawPng` gives fewer than 100,000 bytes.
  - `keeps every text at 22 px or more`: walk the tree; every `fontSize` is ≥ 22.
  - `draws no line under three values`: a view whose `points` has 2 non-null values has no `svg` in the tree, and still shows the latest figure.
  - `draws the card`: a card view shows the title, the place and its `reason`, with no `svg`.
  - `speaks English`: en labels are "INS statistics", "Latest value", "Highest", "Dataset".
- [ ] **Step 2:** `RUN npx vitest run src/server/share-images/templates/ins-dataset.test.tsx`. Expected: FAIL.
- [ ] **Step 3:** Implement layout C as `design/render-ins.tsx`'s `layoutC` and `LineArea` draw it, with three changes:
  - labels at 22 px;
  - the brand period is the latest period's `periodText`;
  - figures: Ultima valoare (note "în <period>", plus the status when set), Maxim (note "în <period>"), Set de date.

  The words go in a per-locale `TEXT` table, as in `adapters/legal-act.ts`. The card is the design's `layoutEmpty`, with the view's `reason`.
- [ ] **Step 4:** Run the tests again. Expected: PASS. Then `RUN yarn run check`.
- [ ] **Step 5:** Commit: `feat(share): INS dataset image template`.

### Task 3: Adapter, registry and image route

**Files:**
- Create: `src/lib/ins/dataset-code.ts` (`export const INS_DATASET_CODE = /^[A-Z0-9][A-Z0-9_.-]{0,63}$/u`). `src/server/sitemap/child-sitemaps.ts:70` uses it.
- Create:
  - `src/server/share-images/adapters/ins-dataset.ts`, `src/server/share-images/ins-dataset-route.ts`, `src/server/share-images/ins-dataset-route.test.ts`;
  - `src/routes/ins/seturi/$cod_.share-image[.]png.ts`.
- Modify: `src/server/share-images/registry.ts`, `src/lib/share-image-version.ts` (`'ins-dataset': 1`), `src/routeTree.gen.ts` (via `yarn router:generate`).

**Interfaces:**
- Consumes: `insShareView` (Task 1), `renderInsDatasetShare` (Task 2), the loader's `fetchDatasetTier0` and `resolveDatasetSeries`, `parseAppSearch`, `parseTerritoryPin`, `insSourceDimensionCodeSchema`, `insSourceMemberCodeSchema`.
- Produces:
  - `export type InsDatasetShareParams = { readonly code: string; readonly search: StatisticsDatasetDetailSearch; readonly v: string | null }`;
  - `loadInsDatasetShare({ params, locale, signal }): Promise<InsDatasetShareData | null>`:
    - it calls `dynamicActivate(locale)`, the two reads and `insShareView`;
    - `null` when the read fails or the page refuses the selection;
    - `current` is `v === dataset.metadata.source_last_update`;
  - `handleInsDatasetShareImageRequest(request: Request, code: string, load?): Promise<Response>`;
  - `insDatasetViewSearch(params: URLSearchParams): { search: StatisticsDatasetDetailSearch; v: string | null } | null`, exported for the head: `null` means a key fails its syntax.

- [ ] **Step 1: Write the failing tests** in `ins-dataset-route.test.ts`, in the shape of `legal-act-route.test.ts`, with the `load` injected:
  - `static image before any read`. Each of these gives the static bytes, `no-store`, and `load` is never called:
    - a code `pop107d!`;
    - a 65-character code;
    - `teritoriu=siruta:12a`;
    - `clasificari` not a list;
    - `v=2026-4-2`.
  - `one cache key per view`: `?teritoriu=siruta:65342&iv=1&utm_source=x&v=2026-04-02` and `?v=2026-04-02&teritoriu=siruta:65342&iv=1` give `load` the same params, and the second request is a memory hit (`load` called once).
  - `draws and caches a current image`:
    - with `load` returning `current: true`, the response is `200 image/png` with `cache-control` `public, max-age=86400`;
    - with `current: false`, it is `no-store`.
  - `the page's refusal is the static image`: `load` returns `null`, and the response is the static bytes, `no-store`.
  - `lang=en reaches the loader as en`.
- [ ] **Step 2:** `RUN npx vitest run src/server/share-images/ins-dataset-route.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement:
  - `insDatasetViewSearch` keeps only `teritoriu`, `clasificari`, `unitate`, `frecventa`, `din`, `pana` and `v`. It parses them with `parseAppSearch` plus `parseStatisticsDatasetDetailSearch`, and checks `teritoriu` with `parseTerritoryPin`.
  - `clasificari` must be a list of at most 7 `type:value` codes, each passing `insSourceDimensionCodeSchema` and `insSourceMemberCodeSchema`.
  - `unitate` must pass `insSourceMemberCodeSchema`, and `v` must match `/^\d{4}-\d{2}-\d{2}$/`.
  - The handler calls `shareImages.serve({ request, params, locale: imageLocale(...), seconds: 86400, template: { ...templates['ins-dataset'], load } })`.
  - The registry entry has `complete: (data) => data.current`.
  - The route file mirrors `legislation/acts/$actId_.share-image[.]png.ts`.
- [ ] **Step 4:** Run the tests and `src/server/share-images src/server/sitemap`. Expected: PASS. Then `RUN yarn run check`.
- [ ] **Step 5:** Commit: `feat(share): INS dataset image route`.

### Task 4: The page head names the image

**Files:**
- Modify: `src/features/statistics/lib/ins-head.ts` (`insPageMeta` gains `image?: { readonly url: string; readonly alt: string }`), `src/routes/ins/seturi/$cod.tsx:171-205`, `src/routes/ins/seturi/-cod.test.ts`

**Interfaces:**
- Produces: `insDatasetShareImageUrl({ siteUrl, code, search, lang, updated }): string`. It gives `${siteUrl}/ins/seturi/${CODE}/share-image.png?<view keys, stringifyAppSearch>&lang=en?&v=<updated>&iv=<SHARE_IMAGE_VERSIONS['ins-dataset']>`.

- [ ] **Step 1: Write the failing tests** in `-cod.test.ts`:
  - `names its own image`: the SSR head with the Târgoviște loader data has `og:image`, `twitter:image` (same URL, with `teritoriu=siruta%3A65342`, `v=2026-04-02` and `iv=1`), `og:image:width` 1200, `og:image:height` 630, and `og:image:alt` equal to the title.
  - `lang only from the URL`: `lang=en` in the image URL only when the page's search has it.
  - `a failed read keeps the generic image`: `failed: true` gives no `og:image` from the head.
  - `indexes the set without a selection`: `robots: index,follow`, while a selection keeps `noindex,follow`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement: `insPageMeta` emits the six tags of `page-head.ts:136-144`. The head builds the URL from `match.search` and `shareImageLang(match.search)`.
- [ ] **Step 4:** Run the tests and `RUN yarn run check`. Expected: PASS, exit 0.
- [ ] **Step 5: CI build check.**
  - Run CI's Build step locally with CI's env (`scratchpad/ck-build.sh`, pointed at this worktree).
  - Then fetch the built server's image URL for POP107D with Târgoviște. Expected: `200 image/png`, under 100 KB; the static bytes for `/ins/seturi/pop107d!/share-image.png`.
  - Save the PNG and look at it.
- [ ] **Step 6:** Commit: `feat(ins): the dataset page names its image`.

### Task 5: Markdown

**Files:**
- Create: `src/features/statistics/agent/ins-dataset-markdown.ts`, `src/features/statistics/agent/ins-dataset-markdown.test.ts`
- Modify:
  - `src/server/agent/representation.ts:60` (`MARKDOWN_PAGE_PATHS` gains `/^\/ins\/seturi\/[^/.]+$/u`);
  - `src/server/agent/markdown-response.ts:52-71` (the `'/ins/seturi/$cod'` entry);
  - `src/server/agent/representation.test.ts`, `src/server/agent/markdown-response.test.ts`;
  - `src/locales/{ro,en}/messages.po`.

**Interfaces:**
- Consumes: `insShareView` (Task 1), `StatisticsDatasetDetailLoaderData` (`$cod.tsx`), `insTempoDatasetUrl`, `translatorFor`.
- Produces: `hasInsDatasetMarkdown(loaderData): boolean`, true when `tier0?.dataset` is set and the read did not fail. Also `renderInsDatasetMarkdown(input: RendererInput & { loaderData: StatisticsDatasetDetailLoaderData; now?: Date }): string`.

- [ ] **Step 1: Write the failing tests:**
  - `renders the approved sections`: for the Târgoviște fixture, the output equals `design/md/POP107D-teritoriu_siruta_65342.md` section by section, with these differences:
    - `retrieved` comes from `now`;
    - the place line is the view's `place`;
    - `canonical` is the head's.

    The tests assert the section headings in order (`Selecție`, `Pe scurt`, `Seria …`, `Definiție`, `Metodologie`, `Observații INS`, `Linkuri`), 35 series rows, and the "Pe scurt" figures equal to the view.
  - `prints the status column only when a row has one`.
  - `a card state prints its reason`: no "Pe scurt", no series.
  - `English with lang=en`: headings in English; `definition_en` where INS has it.
  - `representation.test.ts`:
    - `/ins/seturi/POP107D.md` strips to `/ins/seturi/POP107D`;
    - `/ins/seturi/POP107D/share-image.png.md` stays as it is.
  - `markdown-response.test.ts`, with a stub router match whose head robots is `noindex,follow`:
    - the selection is noindex;
    - the set without a selection (`index,follow`) is indexable.
- [ ] **Step 2:** Run the four test files. Expected: FAIL.
- [ ] **Step 3:** Implement the renderer in the style of `company-markdown.ts`: front matter, `mdText` escaping and `translatorFor(locale)` with `msg`. Then run `yarn i18n:extract`, restore `admin.po` and `pnrr.po`, and fill each new id: ro = source, en by hand.
- [ ] **Step 4:** Run the tests, then `RUN yarn run check`. Expected: PASS, exit 0.
- [ ] **Step 5: CI build check.** Run CI's Build step again. On the built server, expect:
  - `/ins/seturi/POP107D.md?teritoriu=siruta:65342`: `200 text/markdown`, with `x-robots-tag` noindex;
  - `/ins/seturi/POP107D.md`: 200, no noindex;
  - `/ins/seturi/pop107d.md`: a redirect whose `Location` ends in `/ins/seturi/POP107D.md`;
  - the HTML `Link` header names the `.md` alternate.
- [ ] **Step 6:** Commit: `feat(ins): Markdown for INS dataset pages`.

### Task 6: Review, merge and the pre-push note

- [ ] **Step 1: Codex review of the whole branch.**
  - Model: `gpt-6.2-astra`, reasoning high, read-only, web search off, no database, cluster or network access.
  - The brief carries the spec, this plan's Review Focus and the diff range.
  - Fix confirmed findings test-first, and record the rest as rulings.
- [ ] **Step 2: Gates on the merged tree.**
  - Merge `origin/dev`, resolving `messages.po` by union plus `scratchpad/po-union-check.py`.
  - Run the full vitest suite, `yarn run check` and CI's Build step.
  - Scan the added lines for runs of 13+ digits: expect 0.
- [ ] **Step 3: Pre-push note to root.** Contents: SHA, base, files, checks, the review, and the built-server evidence of Tasks 4 and 5. Root pushes.
- [ ] **Step 4: After dev deploys.**
  - Fetch both image URLs and both `.md` URLs twice on dev-chronos.
  - Time the image's first fetch for the four fixture pages and report the p95 (spec, Risk).
  - Then ask the owner to test a share.
