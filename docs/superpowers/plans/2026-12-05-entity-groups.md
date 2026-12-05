# Group of public institutions page: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/entities/group/<CUIs joined by dashes>` shows the combined budget of the listed public institutions, built from the entity page's parts.

**Architecture:** A new feature folder `src/features/entity-groups/` holds the address rules, the reads and the page; a new route pair renders it. The entity page (`ChallengeEntityAnalysisPage`) is not edited. Two shared components gain one optional prop each, with behaviour unchanged when the prop is absent. The approved prototype (`src/development/prototypes/entities/entity-group.*`) is the reference for layout, reads and copy; it stays in the repository.

**Tech stack:** TanStack Start (SSR) and file-based Router, TanStack Query, Zod, Lingui, Tailwind v4 + shadcn, Vitest, Playwright (`integration` project, mocked API).

**Spec:** `docs/superpowers/specs/2026-12-05-entity-groups-design.md`. Read it and the prototype before any task.

## Global constraints

- Owner rule (1 Dec): this plan is built only after the owner approves it in the session.
- `/entities/$cui` keeps working exactly as now: its URLs, head, JSON-LD and tests. Do not edit `challenge-entity-analysis-page.tsx`, `src/routes/entities.$cui*.tsx` or `src/features/entities/seo/`.
- Shared changes are only the three listed in Tasks 4, 6 and 7. Tell root (SendMessage to `bridge:session_01CYaNE4wYyPHW5AX5v334WN`) before each, with who else uses the file.
- Every analytics read sends exactly one `report_type`. No read is sent without it.
- Every read passes the query's abort signal (root, 5 Dec). The prototype's dropped signal is not copied.
- The balance is always income − expenses on the full figures.
- Population is never a sum of member rows.
- Cap: one constant, `MAX_GROUP_MEMBERS = 100`. Name: plain text, `MAX_GROUP_NAME_LENGTH = 80`.
- Texts: Lingui macros with Romanian source strings; fill `en` and `ro` catalogues (`yarn i18n:extract`, then check each new id in both `messages.po`; an empty `ro` renders the English); never duplicate a msgid; no hand edits of generated files; `routeTree.gen.ts` only through `yarn router:generate`.
- The repository is public: no 13-digit runs of digits in committed files.
- Commits: `git commit --only -F <msg file> -- <own paths>`, subject at most 50 characters, conventional (`feat(entities): …`), no AI-attribution trailers, never amend/rebase/reset. The pre-commit hook runs `yarn run check`, a heavy run: commit through a script under `flock -x /home/sysadmin/projects/agent-sessions/client-heavy.lock systemd-run --user --wait --pipe -q -p MemoryMax=8G -p MemorySwapMax=0 --working-directory=<worktree> bash <script>`. The full Vitest suite and Playwright runs take the same lock; browser checks that need WebGL (the map) run outside `systemd-run`.
- Nothing is pushed. Root pushes after the owner's word and a pre-push note.

## Review focus

1. **More than 100 CUIs, or fewer than two valid institutions:** a message page, no analytics read sent, never a partial sum. Tests in Tasks 1 and 5.
2. **A hand-edited value** (`?month=10`, `?year=abc`, `?report_type=x`, `?name=<b>…` or 300 characters): the page renders with defaults; the name is shown as plain text cut to 80. No 500. Tests in Tasks 2 and 4.
3. **The server read misses its deadline or fails:** the page still answers 200 with skeletons and the browser reads again. Test in Task 4.
4. **A member with no report of the chosen kind** (a hospital on the principal aggregate): listed and marked, not dropped; the totals do not change. Test in Task 5.
5. **A group with no territory on the map** (two directorates): no map section, no map code loaded. Test in Task 7.

---

## File structure

| File | Responsibility |
|---|---|
| `src/features/entity-groups/lib/group-address.ts` | Parse and normalise the CUI list, build the canonical path, clean the name, the two limits |
| `src/features/entity-groups/lib/group-search.ts` | The route's search schema and its defaults |
| `src/features/entity-groups/api/group-queries.ts` | Query options for the five reads, and the pure functions over their answers |
| `src/features/entity-groups/components/group-page.tsx` | Composes the sections in the approved order |
| `src/features/entity-groups/components/group-header.tsx` | Title, automatic line, period controls, compact bar on scroll |
| `src/features/entity-groups/components/group-sum-note.tsx` | „Ce înseamnă suma" marker and its note |
| `src/features/entity-groups/components/group-members.tsx` | Members list with amounts, shares, links, expander |
| `src/features/entity-groups/components/group-breakdown.tsx` | Treemap, grouped lines, evolution by category |
| `src/features/entity-groups/components/group-map.tsx` | Map section |
| `src/features/entity-groups/components/group-messages.tsx` | Message pages (too few, too many) and the left-out notice |
| `src/routes/entities.group.$cuis.tsx`, `.lazy.tsx` | Redirects, server reads, head; renders `GroupPage` |
| Tests | Beside each file (`*.test.ts[x]`); route tests in `src/routes/-entities.group.$cuis.test.tsx`; one Playwright spec in `tests/integration/` |

---

### Task 1: Group address

**Files:** Create `src/features/entity-groups/lib/group-address.ts` and its test. Modify `src/development/prototypes/entities/entity-group.state.ts` to import these names from the new file and delete its own copies.

**Interfaces (produces):**

```ts
export const MAX_GROUP_MEMBERS = 100
export const MAX_GROUP_NAME_LENGTH = 80
export type ParsedGroupCuis = {
  readonly cuis: readonly string[]      // canonical (canonicalEntityCui), deduped, sorted ascending as numbers
  readonly rejected: readonly string[]  // raw parts that are no CUI, in address order, deduped
  readonly isCanonical: boolean         // the raw value already equals cuis.join('-')
}
export function parseGroupCuis(raw: string): ParsedGroupCuis
export const groupPath = (cuis: readonly string[]): string // `/entities/group/${cuis.join('-')}`
export function cleanGroupName(value: unknown): string | null // trimmed, whitespace collapsed, control characters removed, cut to 80; null when empty or not a string
```

- [ ] **Step 1: failing tests** (`group-address.test.ts`):
  - `'4505359-4267117-4267117-RO4204038'` → `cuis ['4204038','4267117','4505359']`, `rejected []`, `isCanonical false`.
  - `'4204038-4267117'` → `isCanonical true`.
  - `'4267117-abc--12x'` → `cuis ['4267117']`, `rejected ['abc','12x']` (empty parts ignored).
  - `''` and `'---'` → `cuis []`.
  - 101 distinct CUIs → all 101 returned (the cap is the page's decision, not the parser's).
  - `cleanGroupName('  București   cu\nsectoare ')` → `'București cu sectoare'`; a 300-character value → length 80; `cleanGroupName(12)` and `cleanGroupName('   ')` → `null`; `'<b>x</b>'` is returned unchanged (it is rendered as text).
- [ ] **Step 2:** run `yarn vitest run src/features/entity-groups/lib/group-address.test.ts`; expect failures for a missing module.
- [ ] **Step 3:** implement, moving the prototype's `parseGroupCuis`, `groupPath`, `cleanGroupName` and the two constants (they already satisfy most cases; add `isCanonical` and `rejected` if the prototype's shape differs). Member CUIs go through `canonicalEntityCui` from `@/features/entities/lib/entity-page-views`.
- [ ] **Step 4:** tests pass; `yarn eslint --max-warnings=0` on both touched folders.
- [ ] **Step 5:** commit `feat(entities): group address rules`.

### Task 2: Search schema

**Files:** Create `src/features/entity-groups/lib/group-search.ts` and its test.

**Interfaces (produces):**

```ts
export const groupSearchSchema // zod object; every key optional with .catch(undefined), so a bad value never throws
export type GroupSearch = z.infer<typeof groupSearchSchema>
export type GroupReportType = 'PRINCIPAL_AGGREGATED' | 'DETAILED'
export type GroupMeasure = 'total' | 'per_capita'
export type GroupView = {
  readonly name: string | null
  readonly year: number                     // default: the entity page's default year
  readonly periodType: 'YEAR' | 'QUARTER' | 'MONTH'
  readonly quarter: TQuarter; readonly month: TMonth
  readonly reportType: GroupReportType      // default PRINCIPAL_AGGREGATED
  readonly measure: GroupMeasure            // default total
  readonly mapKey: ChallengeEntityMapPreviewKey // default 'expenses'
}
export function readGroupView(search: GroupSearch): GroupView
```

Keys and values are the entity page's own where both pages have the key (`src/components/entities/validation.ts`): `lang`, `period`, `year`, `quarter`, `month` (with its `monthSearchValue` preprocess), `report_type`, `normalization`. Two keys are new: `name` (string) and `map` (`ChallengeEntityMapPreviewKey`). The prototype's `raport`, `masura`, `harta`, `grup`, `cuis`, `max` are prototype-only and are not carried over.

- [ ] **Step 1: failing tests:** `{ month: 10 }` → `month '10'`; `{ year: 'abc' }`, `{ report_type: 'x' }`, `{ normalization: 'percent_gdp' }`, `{ map: 'nope' }` each parse without throwing and `readGroupView` gives the default; `{ name: 12 }` → `name null`; `{}` → the defaults above.
- [ ] **Step 2:** run, expect failures. **Step 3:** implement. **Step 4:** tests pass.
- [ ] **Step 5:** commit `feat(entities): group page search schema`.

### Task 3: Reads

**Files:** Create `src/features/entity-groups/api/group-queries.ts` and its test. Reference: `entity-group.data.ts` in the prototype (same reads, same filters).

**Interfaces (produces):**

```ts
export type GroupFilterBase = { readonly cuis: readonly string[]; readonly reportType: GroupReportType; readonly measure: GroupMeasure }
export type GroupIdentity = { readonly cui: string; readonly name: string; readonly isUat: boolean | null; readonly category: string | null; readonly territorialSirutaCode: string | null }
export type GroupKeyFigures = { readonly income: AnalyticsSeries; readonly expense: AnalyticsSeries } // the trend series; the period's figures are read from them
export const groupIdentityQueryOptions = (cuis: readonly string[]) => queryOptions(…)
export const groupSeriesQueryOptions = (base: GroupFilterBase, trendPeriod: ReportPeriodInput) => queryOptions(…) // data: GroupKeyFigures
export const groupPopulationQueryOptions = (base: GroupFilterBase, reportPeriod: ReportPeriodInput) => queryOptions(…)
export const groupBreakdownQueryOptions = (base: GroupFilterBase, reportPeriod: ReportPeriodInput, accountCategory: 'ch' | 'vn') => queryOptions(…)
export const groupMemberAmountsQueryOptions = (base: GroupFilterBase, reportPeriod: ReportPeriodInput) => queryOptions(…)
// pure, moved from the prototype with their behaviour:
export function groupFilter(base, accountCategory, period, measure?): AnalyticsFilter
export function valueAt(series: AnalyticsSeries, label: string): number | null
export function trendAt(series: AnalyticsSeries, label: string): { previousValue: number; currentValue: number } | undefined
export function combinedPopulation(total: number | null, perInhabitant: number | null): number | null
export function transferFigures(rows: readonly AggregatedNode[]): { readonly transfers: number; readonly expenses: number }
export function toLineItems(rows: readonly AggregatedNode[], accountCategory: 'ch' | 'vn'): readonly ExecutionLineItem[]
export function splitMembers(identities: readonly GroupIdentity[], cuis: readonly string[]): { readonly members: readonly GroupIdentity[]; readonly unknownCuis: readonly string[] }
```

Every `queryFn` takes `{ signal }` and passes it on. Query keys start with `['entity-group', …]` and include every filter value. The identity read asks `referencePublicEntities(filter: { cui: { in } }, first: 100)`; a CUI absent from the answer (unknown, or a company) lands in `unknownCuis`.

- [ ] **Step 1: failing tests** on the pure functions:
  - `groupFilter` always carries `report_type` and `entity_cuis`, and `normalization` follows the measure.
  - `combinedPopulation(23_606_000_000, 11_113.15)` → `2_124_150` ±1 (rounded division); `null` when either input is `null`, zero or not finite.
  - `transferFigures`: rows on economic codes `51.01…` and `51.02…` are counted as transfers; `51.03` is not.
  - `toLineItems`: one item per row, each with `account_category` set.
  - `splitMembers`: keeps the address order of `cuis`; a CUI with no identity goes to `unknownCuis`.
- [ ] **Step 2:** run, expect failures. **Step 3:** implement. **Step 4:** tests pass.
- [ ] **Step 5:** commit `feat(entities): group page reads`.

### Task 4: Route, redirects, server reads, head

**Files:** Create `src/routes/entities.group.$cuis.tsx`, `src/routes/entities.group.$cuis.lazy.tsx`, `src/routes/-entities.group.$cuis.test.tsx`. Regenerate `src/routeTree.gen.ts` with `yarn router:generate` (shared file: tell root first; check with `git diff` that only the new route's entries were added, and that the Start block the generator is known to drop is still there).

**Interfaces:** consumes Tasks 1–3. Produces loader data:

```ts
type GroupRouteLoaderData = {
  readonly cuis: readonly string[]
  readonly tooMany: boolean                 // cuis.length > MAX_GROUP_MEMBERS: nothing was read
  readonly requestSiteUrl: string | undefined
  readonly serverRead: 'complete' | 'partial' // 'partial' when a server read failed or passed its deadline
}
```

Rules, in `beforeLoad` (as `entities.$cui.tsx:183-201` does for one CUI):
- No valid CUI in the address → `notFound()`.
- Exactly one valid CUI and nothing rejected → 301 to `/entities/$cui`, keeping search and hash.
- `isCanonical` false → 301 to `groupPath(cuis)`, keeping search and hash. Malformed parts are dropped by this redirect without a notice: the address the reader lands on shows what was kept (my call; the prototype named them). Well-formed codes that are no public institution stay in the address and are named by the left-out notice (Task 5, `unknownCuis`).
- `/entities/group` with no list keeps today's behaviour (it reaches `/entities/$cui`, which answers 404).

Loader: when `tooMany`, return without reading. Otherwise prefetch through `context.queryClient` the identity read and the key-figures series for the default-or-requested view (`readGroupView(search)`), each under `withDeadline(signal, <the entity page's resolved SSR deadline>)` (`src/lib/ssr/deadline-signal.ts`, `src/features/entities/page-core/bootstrap/entity-page-ssr-deadline.ts`). A failed or late read is caught: the loader returns `serverRead: 'partial'` and the browser reads again. It never throws for a read. The request origin is carried in loader data as the PNRR loader does (`src/features/pnrr/seo/pnrr-seo-loader.ts:303-321`).

Head: `buildRouteHead` (`src/lib/page-head.ts`) with `indexable: false`, `path: groupPath(cuis)`, `siteUrl: requestSiteUrl`, `locale: match.context.locale`, title `{name} — Transparenta.eu` or the automatic title, description „Bugetul însumat al unui grup de {n} instituții publice: venituri, cheltuieli și instituțiile din grup." No JSON-LD, no share-image override, no sitemap entry. `validateSearch: groupSearchSchema`.

- [ ] **Step 1: failing tests** (follow `src/routes/-companies.$cui.test.ts` for calling `beforeLoad`, `loader` and `head` directly):
  - `'4267117'` → redirect to `/entities/$cui` with `statusCode 301`.
  - `'4505359-4267117'` → redirect to `/entities/group/4267117-4505359`, 301, search kept.
  - `'abc'` → `notFound`.
  - `'4267117-4505359'` → no redirect.
  - 101 CUIs → loader returns `tooMany: true` and the query client saw no fetch.
  - A key-figures read that never resolves, with a 50 ms deadline → loader resolves with `serverRead: 'partial'`.
  - Head: `robots` is `noindex,follow`; the canonical is the normalised address; `?name=<b>Zona</b>` gives the title text `<b>Zona</b> — Transparenta.eu` as a string value (the framework escapes it).
- [ ] **Step 2:** run, expect failures. **Step 3:** implement both route files; the lazy file renders `GroupPage` (Task 5; a placeholder component until then) and a pending component with the header and key-figure skeletons. **Step 4:** tests pass; `yarn router:generate`; `curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n'` on `:3007` for the three address cases gives `301`, `301`, `200`.
- [ ] **Step 5:** commit `feat(entities): group page route`.

### Task 5: The page

**Files:** Create the components listed above except `group-map.tsx`, with tests beside them. Reference: the prototype's `page.tsx`, `parts.tsx`, `members.tsx`, `breakdown.tsx` for structure, reused entity components and class names.

**Interfaces:** `export function GroupPage(props: { readonly cuis: readonly string[]; readonly tooMany: boolean }): JSX.Element`, reading the view from the route's search and writing changes with `navigate({ search, replace: true })` that returns every key (children merge over root search).

Section order (approved): header → key figures (`EntityFinancialSummary`) → sum note → left-out notice → members → evolution chart and table (`EntityFinancialTrends`, `EntityFinancialTrendsTable`) → report-kind pill („Arată doar entitatea" / „Arată entitatea și instituțiile") and per-inhabitant pill → map (Task 7) → breakdown (treemap and grouped lines for expenses and income) → evolution by category (Task 6).

Decisions:
- **Title:** the name, or „Grup de {n} instituții publice". Under it: the automatic line, the combined population (`combinedPopulation`, shown only when not null) and the period. Header form follows the entity header decision: whole name, large title, one-line bar on scroll (reuse the entity page's compact-bar parts where they take plain text; otherwise a local bar with the same classes).
- **Key figures** come from the series read at the period's anchor; the year-over-year badge from `trendAt`.
- **Sum note** (copy fixed): „Sumele adună rapoartele celor {n} instituții, așa cum apar pe paginile lor. Transferurile către instituții publice sunt incluse: {amount} din cheltuieli (codurile 51.01 și 51.02). Datele nu arată cine a primit un transfer, așa că banii trecuți de la un membru la altul nu pot fi separați." Popover `w-80 max-w-[calc(100vw-2rem)]`. The amount comes from the expenses breakdown; while it loads the sentence with the amount is left out. client-dev-polish's two lines replace this note later; keep it one component with no logic shared with other sections.
- **Members:** from the identity read, ordered by the amounts read (members without an amount last, by name). Each row: name through `formatEntityDisplayName`, population, amount, share of the group's expenses, link to `/entities/$cui` carrying `year`, `period`, `quarter`, `month`, `report_type`, `normalization`. A member with no amount for the chosen report kind is marked „fără raport de acest tip". First 8 rows, then „Arată toate cele {n} instituții".
- **Left-out notice:** when `unknownCuis` is not empty: „{k} coduri nu sunt instituții publice cunoscute și au fost lăsate deoparte: {codes}".
- **Message pages** (no analytics read mounted): `tooMany` → „Un grup poate avea cel mult 100 de instituții. Adresa are {n}."; fewer than two members after the identity read → „Un grup are nevoie de cel puțin două instituții publice." with the left-out codes and the entity search field.
- **States:** each section has its own skeleton, and its own error with a retry button; one failed read does not blank the page.

- [ ] **Step 1: failing component tests** (mock the query options' fetchers):
  - Seven identities and amounts → seven rows, first row „Municipiul Bucuresti", share „43,3%".
  - Fourteen members → eight rows and the expander; after a click, fourteen.
  - A member absent from the amounts → listed last with „fără raport de acest tip"; the expenses figure equals the series value.
  - `tooMany` → the message, and no fetch was made.
  - One identity out of two CUIs → the "at least two" message naming the left-out code.
  - A failing breakdown read → that section shows the retry button while key figures and members render.
  - The note popover opens on click and on Enter, and closes on Escape.
- [ ] **Step 2:** run, expect failures. **Step 3:** implement. **Step 4:** tests pass.
- [ ] **Step 5:** `yarn i18n:extract`; fill every new id in `src/locales/en/messages.po` and check its `ro` entry; `yarn i18n:compile`. Tell root before committing the catalogues (shared files).
- [ ] **Step 6:** commit `feat(entities): group page budget view`.

### Task 6: Evolution by category for a list (shared change)

**Files:** Modify `src/features/challenges/components/analysis/challenge-entity-category-evolution.tsx` (props at 34-56, filter at 245, scope key at 363) and its test; modify `group-breakdown.tsx`. Tell root first: users are the entity page and this page.

**Interface:** add `readonly entityCuis?: readonly string[]`. When given and non-empty it replaces `[entityCui]` in the filter and joins the cache scope; `entityCui` stays required and is still what every other use reads. When absent, the request and the cache key are byte-for-byte what they are today.

- [ ] **Step 1: failing tests:** without the prop, the filter sent is `entity_cuis: ['4267117']` and the existing snapshot of the query key is unchanged; with `entityCuis: ['4204038','4267117']`, the filter carries both and the scope differs from the single-entity one.
- [ ] **Step 2:** run, expect one failure (the new case). **Step 3:** implement; render it in `group-breakdown.tsx` after the grouped lines, with `entityCui = cuis[0]` and `entityCuis = cuis`. **Step 4:** the component's whole test file passes, and `yarn vitest run src/features/challenges` passes.
- [ ] **Step 5:** commit `feat(entities): category evolution for a list`.

### Task 7: Map with the group's outline (shared change)

**Precondition:** client-maps-editor's workspace fixes are on dev; merge `origin/dev` into the branch first (merge, never rebase). Root shows this task's diff to that session before the pre-push.

**Files:** Modify `src/features/advanced-map-analytics/components/map-analytics-workspace.tsx` (`MapAnalyticsWorkspaceProps` near 237; the `activeBoundaryGroupWorkspace` memo near 3191) and `map-analytics-public-preview-card.tsx`; add cases to their tests. Create `src/features/entity-groups/components/group-map.tsx` and its test. Reference: the prototype's `entity-group.map.tsx`.

**Interfaces:**
- Both shared components: `readonly outlineGroupWorkspaceId?: string`. In the memo only: when the active series has no group domain and `mapState.activeGroupWorkspaceId` is unset, the outlined workspace is the one with this id. Nothing else reads it: values, series filter, table and tooltips stay per locality.
- `export function splitMembersByMap(members: readonly GroupIdentity[], codes: ReadonlySet<string>): { readonly on: readonly GroupIdentity[]; readonly off: readonly GroupIdentity[] }` and `export function groupMapState(definition: AdvancedMapAnalyticsUrlState, label: string, sirutaCodes: readonly string[]): AdvancedMapAnalyticsUrlState`
- `export function GroupMapSection(props: { readonly members: readonly GroupIdentity[]; readonly title: string; readonly view: GroupView; readonly reportPeriod: ReportPeriodInput; readonly periodLabel: string; readonly onMapKeyChange: (key: ChallengeEntityMapPreviewKey) => void }): JSX.Element | null`

Decisions:
- The map state is the selected definition's state plus one workspace `{ id: 'entity-group', groups: [{ id: 'entity-group-members', label: title, memberSirutaCodes }] }`, **not active**, with `outlineGroupWorkspaceId: 'entity-group'`. The prototype's `active` mode and its per-inhabitant line are not carried over.
- On the map: members that are UATs (not county level) with a SIRUTA code present in the UAT GeoJSON. Only those codes go into the group (a code with no shape gave the whole group no value in the prototype).
- No member on the map → the section returns `null` and neither the GeoJSON nor the map card is requested when no member could be on it.
- Some members off the map → one line: „{k} din {n} instituții nu au un teritoriu pe hartă: {names}" (at most three names, then „și încă {r}").
- View fitted to the members' combined frame at the section's measured width (the prototype's `groupViewport` and width fallback), seeded once per group; the reader's pan and zoom then win.
- `onEntityCuiSelect` navigates to `/entities/$cui` carrying `year`, `period`, `quarter`, `month`, `report_type`, `normalization`.
- Map-kind pills as on the entity page, under the `map` search key.

- [ ] **Step 1: failing tests:**
  - Workspace: with `outlineGroupWorkspaceId` and no active workspace, the boundary hook receives that workspace and the series list is unfiltered; without the prop, today's behaviour (existing tests untouched and passing).
  - `splitMembersByMap`: the six sectors on, the City Hall (code not in the GeoJSON) and a county council off.
  - `groupMapState` output parses with `parseAdvancedMapAnalyticsUrlState`, has no `activeGroupWorkspaceId`, and its series carry no `groupWorkspaceId`.
  - Two directorates → the section renders nothing and `useGeoJsonData` was called with `enabled: false`.
  - The off-map line for one and for five names.
- [ ] **Step 2:** run, expect failures. **Step 3:** implement. **Step 4:** tests pass, with `yarn vitest run src/features/advanced-map-analytics` green.
- [ ] **Step 5:** browser check outside `systemd-run` (WebGL), at 1280 and 360 px, on `/entities/group/4305857-4485391-4485243-4485421-4378751-4923998-4354507`: every locality in view is coloured, the outline encloses the seven, the tooltip of Florești shows its own value, per inhabitant keeps the outline; `/entities/4305857` shows no outline and the same map as before.
- [ ] **Step 6:** commit `feat(entities): group outline on the map`.

### Task 8: End-to-end check, polish, hand-over

**Files:** Create `tests/integration/entity-group.spec.ts` (mocked API; own `PLAYWRIGHT_APP_PORT` and `PLAYWRIGHT_SSR_API_PORT`, CI's env). Update the spec's status line and the prototype's `RATIONALE.md` ("implemented at …").

- [ ] **Step 1: integration spec:** the canonical address renders the title, three key figures and seven members in the server HTML's hydrated page; a non-canonical address ends on the canonical one; a single CUI ends on `/entities/<cui>`; `?report_type=DETAILED` changes the key figures; the server HTML has `noindex,follow` and one canonical; no `console.error`; `document.documentElement.scrollWidth <= innerWidth` at 360 px.
- [ ] **Step 2: manual pass on `:3007`** against the dev API at 1280 and 360 px, for the București group, the Cluj group, a City Hall with a subordinate institution, a list with an unknown code, 101 codes: loading, empty and error states; keyboard order and visible focus through header controls, note marker, members links, expander, pills, map controls; no horizontal scroll; no script errors. Record what was and was not checked.
- [ ] **Step 3:** confirm `/entities/4267117` is unchanged: its route and SEO test files pass, and its server HTML head (title, canonical, robots, JSON-LD) is byte-identical before and after the branch for one request with a fixed date.
- [ ] **Step 4: gates,** one at a time under the heavy lock: `yarn run check`; `yarn test`; the integration spec; CI's Build step.
- [ ] **Step 5: review:** one Codex run (gpt-6.2-sol, xhigh, at most two rounds, web search disabled, brief says "no database, cluster, kubectl, ssh or network access of any kind"); read its command list and check 0 web_search events before using the result.
- [ ] **Step 6:** commit `test(entities): group page integration spec`; send root the pre-push note (SHA, base, files, check and test results, review result, the owner's words). Root pushes.

## Not in this plan

Commitments, procurement, INS, enterprises, PNRR and contact views for a group; ready-made groups; a link from an advanced-map group to this page; county-level members and the Bucharest City Hall on the map; a share image, JSON-LD, Markdown twin or sitemap entry; the two transfers lines from client-dev-polish (swapped in when they are on dev).
