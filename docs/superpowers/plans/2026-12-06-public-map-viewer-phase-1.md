# Public map viewer, phase 1: viewer core and public page — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A new read-only map viewer (`src/features/map-viewer/`) that replaces today's public map page, shows groups correctly, and uses one corrected group-total rule shared with the editor.

**Architecture:**
- Shared group totals: pure functions in `src/lib/map-series/`, used by the editor, the old viewer and the new one.
- The viewer is split into four parts:
  - a data hook that turns a public id, or a map state plus overrides, into one `MapViewerModel`;
  - a map layer on the engine chosen in Task 3;
  - controls, legend and details;
  - a table.
- The public route renders the viewer in page mode. The old public view stays in the repository until phase 5.

**Tech Stack:** TanStack Start (SSR), TanStack Router and Query, React 19, MapLibre 6, Lingui, Tailwind and shadcn, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-06-public-map-viewer-design.md`. Read it first; this plan implements its §5–§8, §10 phase 1 and §12.

## Global Constraints

- Session rules (`/home/sysadmin/projects/agent-sessions/client-maps-editor-20261205/briefs/COMMON.md`):
  - Edit only the files your task lists.
  - Write the test first and see it fail.
  - Run tests only through `tools/unit.sh`, and `tools/check.sh` once per task.
  - No git commands that change state: the lead commits.
  - No Lingui extract; list new texts with a Romanian proposal.
- Server rendering: nothing touches `window` or `document` at module scope or during the first render. MapLibre loads only in the browser, lazily.
- No module under `src/features/map-viewer/` may import `map-analytics-workspace.tsx`, `map-analytics-public-view.tsx` or anything under `src/features/advanced-map-analytics/components/` except `map-analytics-render-units.ts`.
- User-facing texts go through Lingui with English source text. Romanian texts from the spec, verbatim: "4 din 5 membri au date" (an ICU plural), "fără date", "nu se poate aduna", "Harta nu mai este publică", "Despre această hartă", "Copiază linkul", "Creează o copie editabilă".
- A missing value is never drawn or written as 0. No 13-digit runs of digits in any file.
- Mobile-first. Check at 360 px and at 1280 px. Use shadcn components first, and `/map`'s segmented control (`Segments` in `src/features/budget-map/components/map-page.tsx`) and picker (`MapPicker`) where they fit.
- Public data only: the viewer reads a public map by public id (`advancedMapAnalyticsPublicMapQueryOptions`) or takes a state the caller passes in. It never reads owner endpoints.

## Review Focus

1. **Active group set with every series switched off (ME-40).** The viewer shows "no active series" and never another group set's series. The test is in Task 4.
2. **A group whose member has no shape** (Bucharest, SIRUTA 179132) or no value. The group shows a partial total with "N din M membri au date", never 0 RON and never blank. The test is in Task 1.
3. **An unknown, unpublished or deleted public id.** The page answers 404 with the "map unavailable" card, never 500 and never a redirect loop. The test is in Task 9.
4. **360 px with a long map title and long series labels.** The control row wraps without horizontal scrolling, and the map keeps at least 320 px of height. The check is in Task 8, live.
5. **A map whose active series is per inhabitant, in a group view.** The group values come from the server's group values, never from adding member values. The test is in Task 2.

---

### Task 0 (lead): bring the branch up to dev

- [ ] Merge `origin/dev` into `feat/maps-editor-20261205` (never rebase). Resolve the catalogues by keeping both blocks, then check the msgid counts. Run `tools/check.sh`.

### Task 1: one group-total rule (ME-37, ME-17 for additive and non-additive series)

**Files:**
- Create: `src/lib/map-series/group-aggregate.ts`, `src/lib/map-series/group-aggregate.test.ts`
- Modify:
  - `src/features/advanced-map-analytics/components/map-analytics-render-units.ts` (`sumGroupMemberValues`)
  - `src/components/maps/advanced-map-analytics/advanced-map-analytics-table-rows.ts:380`
  - `src/lib/map-series/value-filters.ts:356`
  - `src/lib/map-series/grouping.ts:58`
  - each one's existing test file

**Interfaces — Produces:**
```ts
export type GroupAggregation = 'sum' | 'server' | 'not_additive'
export interface GroupAggregate {
  readonly value: string | undefined      // decimal string; undefined when no member has a value or not additive
  readonly membersWithValue: number
  readonly memberCount: number
  readonly status: 'complete' | 'partial' | 'empty' | 'not_additive'
}
export function seriesGroupAggregation(series: MapSupportedSeries | undefined): GroupAggregation
export function aggregateGroupMembers(params: { memberCodes: readonly string[]; values: MapSeriesVector | undefined; aggregation: GroupAggregation }): GroupAggregate
```
`seriesGroupAggregation` returns:
- `'server'` for financial per-inhabitant series (`isFinancialPerCapita` in `financial-groups.ts`);
- `'not_additive'` for INS series whose unit is a percentage, a rate or a density (decide from the series config fields and list them in the report), and for population density;
- `'sum'` otherwise.

`aggregateGroupMembers` with `'server'` returns `status: 'not_additive'` and no value; Task 2 fills those values from the server.

- [ ] **Step 1: Write the failing tests** in `group-aggregate.test.ts`:
  - `sums the members that have a value and counts them`: members `['1','2','3']` with values `{1:'10', 2:undefined, 3:'5'}` give `{ value: '15', membersWithValue: 2, memberCount: 3, status: 'partial' }`.
  - `a member with no shape counts as a member with no value`: members `['179132','2']` with `{2:'7'}` give `value: '7'`, status `partial`.
  - `no member with a value is empty, not zero`: gives `value: undefined`, status `empty`.
  - `every member with a value is complete`.
  - `not_additive never sums`: gives `value: undefined`, status `not_additive`.
  - `seriesGroupAggregation`: one case per series type (execution total → `sum`, execution `per_capita` → `server`, `per_capita_euro` → `server`, an INS percentage series → `not_additive`, an uploaded dataset → `sum`, a grouped-value series → `sum`).
- [ ] **Step 2: Run** `tools/unit.sh src/lib/map-series/group-aggregate.test.ts`. Expected: FAIL, the module is missing.
- [ ] **Step 3: Implement** both functions. Use `MapDecimal` for arithmetic; never JavaScript numbers.
- [ ] **Step 4: Replace the four `sumMapDecimals` call sites** with `aggregateGroupMembers(...).value`.
  - Thread a `groupAggregates` result wherever the caller already returns a per-group record: render units get `membersWithValue` and `memberCount` on `ActiveMapRenderUnit` (`src/components/maps/polygonLabels.ts`), and table group rows get the same two fields.
  - `sumMapDecimals` keeps its all-or-nothing rule for any other caller.
  - Update each caller's test with one partial-group case. Each must fail before the change.
- [ ] **Step 5: Run** the four test files plus `src/lib/map-series`. Expected: PASS. Then run `tools/check.sh` once.
- [ ] **Step 6:** The lead commits: `fix(maps): Group totals count members with data`.

### Task 2: per-inhabitant group values from the server in group views (ME-17)

**Files:**
- Modify: `src/lib/map-series/financial-groups.ts` (`buildFinancialMapGroups`), `src/hooks/useAdvancedMapAnalyticsSeriesData.ts`, and their tests

**Interfaces — Consumes:** `GroupAggregate` and `seriesGroupAggregation` from Task 1. **Produces:**
```ts
buildFinancialMapGroups(series, workspaces, activeGroupWorkspaceId?: string): FinancialMapGroupRequest[]
// series data result gains:
groupValuesBySeriesId: Map<string /*seriesId*/, Map<string /*groupId*/, FinancialMapGroupValue>>
```
- [ ] **Step 1: Failing test** in `financial-groups.test.ts`, `requests the active group set for a per-inhabitant series`: an execution series with `normalization: 'per_capita'`, no grouped-value series, and an active workspace with 2 groups give 2 requests with `sourceSeriesId` set to that series.
- [ ] **Step 2: Failing test** in the series-data hook test, `exposes server group values by series and group`. It uses a response with `groupValues` for one group, and `matchesFinancialMapGroups` must still decide whether the bundled snapshot is reused.
- [ ] **Step 3: Implement.**
  - The render-unit and table code use `groupValuesBySeriesId` when `seriesGroupAggregation(series) === 'server'`.
  - A `null` server value shows its `unavailableReason` in words: "fără date pentru unii membri" for the `*_member` reasons, "nu se poate calcula pe locuitor" for `normalization_unavailable`.
- [ ] **Step 4: Run** both test files plus `src/features/advanced-map-analytics`. Expected: PASS. Then run `tools/check.sh`.
- [ ] **Step 5:** The lead commits: `fix(maps): Per-capita group values from the API`.

### Task 3: engine comparison (measurement, no product code)

**Files:**
- Create: `src/development/prototypes/map-viewer/engine-compare.tsx` and its dev-only route, following `docs/design/prototyping.md`.
- Output: `/home/sysadmin/projects/agent-sessions/client-maps-editor-20261205/proposals/phase1-engine-compare.md`

- [ ] **Step 1:** Render the TEST public map `73dyMJXG1FLg` on two engines:
  - A: `InteractiveMap`, as today;
  - B: a minimal MapLibre setup modelled on `src/features/landing/components/budget-map/map-engine.ts` with the same UAT colours and group outlines.
- [ ] **Step 2:** The lead measures both on the preview at 1280 px and at 360 px, with no throttling and then with 4× CPU throttling: JS bytes for the map chunk, time to the first drawn map, long tasks, and frame time while panning. The numbers go in the output file.
- [ ] **Step 3:** The lead picks the engine and writes the reason in the output file. Tasks 5–8 use it.

### Task 4: viewer data model

**Files:**
- Create:
  - `src/features/map-viewer/model/map-viewer-model.ts`
  - `src/features/map-viewer/model/use-map-viewer-data.ts`
  - `src/features/map-viewer/model/map-viewer-options.ts`
  - their tests

**Interfaces — Produces:**
```ts
export type MapViewerSource =
  | { readonly kind: 'public'; readonly publicId: string }
  | { readonly kind: 'state'; readonly state: AdvancedMapAnalyticsUrlState; readonly overrides?: MapViewerOverrides }
export interface MapViewerOverrides { /* every override prop of MapAnalyticsPublicPreviewCard, names unchanged, incl. outlineGroupWorkspaceId */ }
export interface MapViewerOptions { view: 'map' | 'table'; table: boolean; seriesSwitch: boolean; seriesId?: string; legend: boolean; title: boolean; description: boolean; height: number; lang: 'ro' | 'en' }
export function parseMapViewerOptions(search: Record<string, unknown>): MapViewerOptions   // never throws; unknown or bad values fall back to defaults; height clamped to 320–900, default 480
export interface MapViewerModel {
  title: string; description: string
  series: readonly MapViewerSeries[]; activeSeriesId: string | undefined
  activeGroupWorkspace: MapGroupWorkspace | undefined
  valuesBySiruta: MapSeriesVector                      // active series, UAT domain
  groupAggregates: Map<string, GroupAggregate>         // active group set, active series
  bins: /* the palette and classes from useAdvancedMapAnalyticsBins */
  notesBySiruta: Map<string, MapViewerNote>            // uploaded series notes (ME-21)
  warnings: readonly MapSeriesWarning[]                // ME-21
  status: 'loading' | 'ready' | 'unavailable' | 'error'
}
export function useMapViewerData(source: MapViewerSource, options: MapViewerOptions): MapViewerModel
```
- [ ] **Step 1: Failing tests:**
  - `parseMapViewerOptions`: unknown keys are ignored, `height=5000` becomes 900, `height=abc` becomes 480, `view=chart` becomes `map`, `lang=fr` becomes `ro`.
  - `useMapViewerData`, with the API layer mocked from a recorded public read of `73dyMJXG1FLg`:
    - the active series and the active group set match the saved state;
    - **ME-40:** with every series of the active group set disabled, `activeSeriesId` is `undefined`, never another set's series;
    - a `state` source applies overrides exactly as `useMapPreviewRuntimeState` does today (port its test cases);
    - a 404 gives `status: 'unavailable'`.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement** on top of `useAdvancedMapAnalyticsSeriesData`, `useAdvancedMapAnalyticsBins` and Task 1–2's functions. Do not import the old public view.
- [ ] **Step 4: Run them, then `tools/check.sh`.** Expected: PASS.
- [ ] **Step 5:** The lead commits: `feat(map-viewer): Viewer data model`.

### Task 5: map layer

**Files:**
- Create: `src/features/map-viewer/map/map-viewer-map.tsx` (lazy, client only), `src/features/map-viewer/map/map-viewer-layers.ts` (pure style and expression builders), and tests for the pure part

**Interfaces — Consumes:** `MapViewerModel`; the engine from Task 3. **Produces:**
```ts
export function MapViewerMap(props: { model: MapViewerModel; height: number; startView?: { center: [number, number]; zoom: number } | { fitSiruta: readonly string[] }; onSelect?: (target: MapViewerTarget) => void; minZoom?: number }): JSX.Element
export type MapViewerTarget = { kind: 'uat'; siruta: string } | { kind: 'group'; groupId: string }
```
Behaviour:
- UAT fills come from the bins. Only the active group set's outlines are drawn.
- Hover shows the UAT's or the group's value, with the group's "N din M membri au date".
- Selecting fires `onSelect`.
- Minimum zoom is 4.5 inside the bounds box (as d35308c26).
- The `/map` gesture rule applies on touch.
- No layout shift: the frame keeps `height` while MapLibre loads.

- [ ] **Step 1: Failing tests:**
  - for the pure builders: the outline layer filter holds only the active set's group ids;
  - the fill expression gives the "no data" colour for a missing value, never the lowest class.
- [ ] **Steps 2–4:** run until they fail, implement, run until they pass, then `tools/check.sh`.
- [ ] **Step 5:** The lead commits: `feat(map-viewer): Map layer`.

### Task 6: controls, legend, details

**Files:**
- Create in `src/features/map-viewer/components/`: `map-viewer-controls.tsx`, `map-viewer-legend.tsx`, `map-viewer-details.tsx`, and tests

**Behaviour:**
- The control row: the "Hartă | Tabel" segmented control (Analysis only in page mode, Task 9), and the series picker when more than one series is shown and `seriesSwitch` is on.
- The legend shows the classes plus a "fără date" swatch.
- Details, for a selected UAT or group: name, county, value, the group's members with their values ("fără date" where missing), the uploaded note, and the warnings. They open as a side panel at 1024 px and wider, and as a shadcn `Sheet` from the bottom below that.
- The source line: "Sursa: … · Transparenta.eu".

- [ ] **Step 1: Failing component tests:**
  - the series picker is hidden with one series;
  - the details of a partial group list the missing member as "fără date" and show "2 din 3 membri au date";
  - the legend has a "fără date" item.
- [ ] **Steps 2–4:** run until they fail, implement, run until they pass, then `tools/check.sh`.
- [ ] **Step 5:** The lead commits: `feat(map-viewer): Controls, legend, details`.

### Task 7: table

**Files:**
- Create: `src/features/map-viewer/components/map-viewer-table.tsx` and its test
- Reuse: the row builder in `advanced-map-analytics-table-rows.ts`, with Task 1's aggregates

**Behaviour:**
- Three row views: UATs, Groups, Groups with UATs. The default is Groups with UATs when the active group set has groups.
- Sorting by header. Search on the page and when `height` ≥ 480. Filtering by colour class.
- A missing value is the text "fără date".
- On a phone, columns beyond the name and the active series scroll horizontally inside the table, never the page.
- No `localStorage`: preferences live for the page view only.

- [ ] **Step 1: Failing tests:**
  - the Groups view's rows and totals equal the editor's table rows for the same state, using a two-group-set fixture;
  - a missing value renders "fără date";
  - no `localStorage.setItem` call (spied).
- [ ] **Steps 2–4:** run until they fail, implement, run until they pass, then `tools/check.sh`.
- [ ] **Step 5:** The lead commits: `feat(map-viewer): Table`.

### Task 8: prototype for the owner (gate)

**Files:**
- Create: `src/development/prototypes/map-viewer/` with a page that mounts the viewer on `73dyMJXG1FLg` in page mode and in embed size, and a plain HTML test page that frames the embed size in an iframe. These are dev-only, following `docs/design/prototyping.md` and the keep-prototypes rule.

- [ ] **Step 1:** Build it. Offer two or three looks of the page layout side by side where the design leaves a choice: details beside the map against below it, and the control row placement.
- [ ] **Step 2:** The lead checks it live at 1280 px, at 360 px and in the iframe, including Review Focus 4. Then the lead sends the owner screenshots and the preview URL `https://zeus-agents-01.basa-discus.ts.net:3005/development/…`.
- [ ] **Step 3: Gate.** Continue only after the owner chooses a look. The choice is recorded in the spec's §12.

### Task 9: the public page on the viewer

**Files:**
- Modify: `src/routes/maps/public/$mapId.tsx` (and its lazy file, if any). The page component moves to `src/features/map-viewer/page/map-viewer-public-page.tsx`.
- Test: the route test, plus `tests/integration/map-viewer-public.spec.ts` against recorded API answers

**Behaviour:**
- The route's `head()` sets `<title>`, the description and the canonical from the map (ME-02).
- Server rendering follows the spec's §12, including the rule for when table rows are rendered on the server.
- Page actions: "Copiază linkul", "Creează o copie editabilă" (signed in, as today's quick action), and Analysis as the third view, reusing `AdvancedMapAnalyticsAnalyticsView` lazily.
- The selected UAT stays in the address, as today.
- The old `MapAnalyticsPublicPage` is no longer routed but is kept until phase 5.

- [ ] **Step 1: Failing tests:**
  - the route returns 404 for an unknown id (Review Focus 3);
  - `head()` holds the map's title;
  - the Playwright spec sees the title, the control row and the map frame in the server HTML at 360 px and at 1280 px.
- [ ] **Steps 2–4:** run until they fail, implement, run until they pass, then `tools/check.sh` and the integration spec on its own port (`integration-tests-own-port` rule).
- [ ] **Step 5:** The lead commits: `feat(maps): Public map page on the new viewer`.

### Task 10 (lead): speed and review

- [ ] **Step 1:** Measure the new public page exactly as in the spec's §12 baseline, and write the before and after numbers into the spec.
- [ ] **Step 2:** Codex Astra (high) runs a read-only review of the branch's phase 1 diff for speed and correctness. At most two rounds. Opus fixes what is accepted.
- [ ] **Step 3:** Run the full gate (`tools/gates.sh`), then check live on the preview with the TEST map. Then the owner's word to push, and the pre-push note to root.
