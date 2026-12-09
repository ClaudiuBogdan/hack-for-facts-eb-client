# Map Analysis Report Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the map "Analiză" widgets with the four-section report the owner approved, in the editor and on the public page, then delete the old view.

**Architecture:** The prototype (`src/development/prototypes/map-analysis/`, kept as is) moves into a feature module `src/features/map-analysis/`:
- `stats/`: pure statistics and axes;
- `model/`: report inputs built from either host;
- `components/`: the sections and charts.

The report is one component, `MapAnalysisReport`, with a host-neutral input `MapAnalysisInput`. Two adapters build that input: one from the public page's `MapViewerModel`, one from the editor workspace's state. Author settings live in a new `analysisReport` field of the map state. Reader choices live in the URL on the public page and in the editor's search state.

**Tech Stack:** TanStack Start/Router, React 19 (no compiler: memoize by hand), Lingui, shadcn/Tailwind 4, canvas + SVG charts, Vitest, Playwright.

**Spec:** `/home/sysadmin/projects/agent-sessions/client-maps-editor-20261205/proposals/analytics-report-design.md`, including its "Decisions after the prototype" section. The prototype's `RATIONALE.md` gives the statistics rules and the chart technique; the prototype is the reference look.

## Global Constraints
- The numbers match the map and the table:
  - values are read before value filters;
  - group totals follow `aggregateGroupMembers` (not-additive units are never summed);
  - per-inhabitant group values come from the server;
  - the editor's unit overrides (`displayUnitOverridesBySeriesId`) apply.
- Unusual rule: Tukey fences on log10 when the series' own scale is log, else on raw values. Presets are „Larg" k = 1,5, „Moderat" k = 2 and „Doar extremele" k = 3 (the default), plus „Altul…" (1–6, step 0,5). With fewer than 8 values there is no rule.
- The colour band under the histogram is 4 px at about 60 % opacity. The strip shows every UAT as a dot.
- Public URL keys: `aSeries`, `aVs`, `aScale` (`lin`|`log`), `aK` (number). `validateSearch` never throws; invalid values are dropped. The search merge returns every key.
- Every chart has a list or table equivalent and keyboard access. Values ≥ 0 never get axis ticks below zero. Number formats match the table („mii", „mil.", „mld.").
- Canvases size to their container (ResizeObserver, devicePixelRatio) and redraw on theme change.
- DESIGN.md: borders, not shadows; the accent is black; hairline section rules.
- Lingui: English source strings with ro translations, added by hand in the extract's format. Never run a full extract; never hand-edit generated files. No duplicate msgid.
- The repo is public: no 13-digit numbers in fixtures.
- Old maps, snapshots and config files with `analyticsWidgets` still parse.

## Review Focus
1. A group-domain series (4 values) as the default series: the small-n states must read well, and the default-series rule must pick a fuller series when the author set none.
2. A series whose values are all 0, or mostly 0, or contain negatives: no log scale, zeros counted apart, and no "zero variance" lie.
3. Switching series while a bar or a point is selected: the selection clears without errors, and the link to the map still selects the place after the series changes.
4. The editor: changing „Setări analiză" marks the map dirty, saves with the snapshot, survives export/import and undo.
5. 3,186 points with fast hover on a phone (tap) and on desktop: no long tasks over 50 ms per move; no work on mouse move except the hit test and the overlay.

---

### Task 1: Statistics and model module
**Files:** create `src/features/map-analysis/stats/{stats,scale,format}.ts` with tests (moved from the prototype's `report.stats.ts`, `report.scale.ts` and `report.format.ts`), and `src/features/map-analysis/model/{input,report-model}.ts` with tests.

**Interfaces:**
- Produces:
  - everything the prototype's `report.stats.ts` exports, with the same names;
  - `UNUSUAL_PRESETS = [{ id: 'wide', k: 1.5 }, { id: 'moderate', k: 2 }, { id: 'extreme', k: 3 }] as const` and `DEFAULT_UNUSUAL_K = 3`;
  - `findUnusual(sorted, scale, k)`;
  - `countUnusualForPresets(sorted, scale): Record<'wide'|'moderate'|'extreme', number>`.
- `MapAnalysisInput`:
  - `series: ReportSeries[]` (choosable, with label, unit after overrides, domain, period);
  - `vectors: ReadonlyMap<string, ReportVector>` (before filters);
  - `uatMeta: ReadonlyMap<string, { name: string; county: string }>`;
  - `groups?: { workspaceLabel: string; rows: ReportGroupRow[] }`;
  - `classBand: ClassBand`;
  - `hasValueFilters: boolean`;
  - `sourceLabel: string`.
- `resolveDefaultSeriesId(input, authorDefault?)`, following the spec rule (n < 8 falls back to the fullest).

- [ ] Move the prototype's 48 statistics tests and the scale and model tests, unchanged, so they pass against the new paths.
- [ ] Add tests:
  - presets: k = 3 on the Cheltuieli fixture gives the count the prototype measured for k = 3 (record it);
  - `countUnusualForPresets` agrees with `findUnusual` for each preset;
  - `resolveDefaultSeriesId`: an author default wins; active series n = 4 → the fullest series; active series n ≥ 8 → the active series;
  - the audit's failing inputs (`[0,0,0,0,0,0,0,5,1000]`, `[-1000,0,10,100,1000]`, n < 8).
- [ ] Implement them, run them, run `tools/check.sh`.
- The prototype keeps its own copies; don't change it.

### Task 2: `analysisReport` in the map state
**Files:**
- `src/schemas/advanced-map-analytics.ts`;
- `src/features/advanced-map-analytics/store/map-config-transfer.ts`;
- `map-editor-search.ts`;
- `map-delete-undo.ts` if it lists state keys;
- `components/map-analytics-draft-size.ts`;
- their tests.

**Interfaces:**
- Produces `AnalysisReportSettingsSchema`, a zod object with these fields (all optional except where a default is given):
  - `defaultSeriesId?: string`;
  - `defaultVersusId?: string`;
  - `unusualK`: number, 1–6, default 3;
  - `sections: { distribution, unusual, groups, relations }`: booleans, default true.
- `analysisReport` is a field of the map state, with defaults. A map without it parses to the defaults. When it is absent and the old `analyticsWidgets` has a distribution or outlier widget with a `seriesId`, that id seeds `defaultSeriesId` once, at parse.

- [ ] Write the tests first:
  - old map JSON (the fixture `public-read-test-map.json` and an editor snapshot) parses with defaults;
  - the seed from `analyticsWidgets`;
  - round-trip through config export/import;
  - draft size counts it;
  - invalid values fall back.
- [ ] Implement, run, check.

### Task 3: The report component
**Files:** create the following under `src/features/map-analysis/components/`, with tests:
- `map-analysis-report.tsx`;
- `report-head.tsx`;
- `distribution-section.tsx`;
- `unusual-section.tsx`;
- `unusual-rule-control.tsx`;
- `groups-section.tsx`;
- `relations-section.tsx`;
- `histogram.tsx`, `strip.tsx`, `scatter.tsx`, `group-strip.tsx`.

Port them from the prototype (`report.view.tsx`, `report.parts.tsx`, `report.histogram.tsx`, `report.strip.tsx`, `report.dots.tsx`, `report.groups.tsx`, `report.scatter.tsx`).

**Interfaces:**
- `MapAnalysisReport` props:
  - `input: MapAnalysisInput`;
  - `settings: AnalysisReportSettings`;
  - `reader: { seriesId?, versusId?, scale?, k? }`;
  - `onReaderChange(next)`;
  - `onShowOnMap({ seriesId, key })`;
  - `authorControls?: ReactNode`, rendered in the head for the editor.

**The unusual-rule control:**
- A segmented control with „Larg", „Moderat", „Doar extremele" and „Altul…". „Altul…" opens a number field, 1–6, step 0,5.
- The section header keeps the true count. „Cum alegem" is a popover that explains the rule in plain Romanian: fences at k times the middle half, measured on the log scale for money that spans many orders. It also shows the count each preset would give on this series.

**Charts:**
- the band is 4 px at about 60 % opacity;
- strips are dots;
- canvases redraw on theme change (observe the `dark` class or the theme context the app uses).

**Texts:** use Lingui `t` with English sources and ro msgstr, added by hand. Reuse the prototype's Romanian wording as the ro text.

- [ ] Render tests per section:
  - small-n states;
  - zero and negative columns;
  - preset buttons change k and the count;
  - „Altul…" accepts 2,5 and rejects 9;
  - keyboard on the bars;
  - the list equivalents exist;
  - „Arată toate (n)".
- [ ] Port and implement, run, check.

### Task 4: The public page uses the report
**Files:**
- `src/features/map-viewer/page/map-viewer-analysis.tsx` (replace its body);
- a new adapter `src/features/map-viewer/model/map-analysis-input.ts`;
- `page/map-viewer-page-search.ts` (the four keys);
- the route's `validateSearch`;
- `tests/integration/map-viewer-public.spec.ts`.

**Interfaces:**
- Consumes `MapAnalysisReport` and `MapAnalysisInput` from Tasks 1 and 3, and `analysisReport` from Task 2.
- `onShowOnMap` sets `view=map`, `series`, and `selectedSiruta` or `selectedGroup` in one navigation. That selection must survive the series change: read the prototype's note on `SelectionScopeWatch` and fix the ordering in the page, not with a timeout.

- [ ] Write the tests:
  - the search keys parse and are dropped when invalid, and the merge keeps other keys;
  - the adapter gives values before filters, overridden units and server group values;
  - integration: Analysis renders the four sections on the fixture map; changing a preset writes `aK`; „Arată pe hartă" lands on the map with the place selected.
- [ ] Implement, run the map-viewer and routes/maps unit tests and the integration spec (ports 3341/3342), check.

### Task 5: The editor uses the report
**Files:**
- `src/features/advanced-map-analytics/components/map-analytics-workspace.tsx` (the analytics branch);
- a new adapter `src/features/advanced-map-analytics/components/map-analysis-editor-input.ts`;
- a new `map-analysis-settings-popover.tsx` („Setări analiză");
- the tests.

**Interfaces:**
- Consumes Tasks 1–3.
- Reader choices in the editor live in the editor search state (same key names), not in the saved map.
- „Setări analiză" writes `analysisReport` through `updateState`: default series, default „față de", default rule, and the section switches. In read-only and preview layouts there is no popover.
- `onShowOnMap` switches the view to the map, selects the entity, and makes the analysed series active if it differs. That last part is an ordinary edit.

- [ ] Write the tests:
  - the popover marks the map dirty, and its changes appear in the saved state;
  - readers' choices don't dirty the map;
  - unit overrides reach the report;
  - the show-on-map behaviour.
- [ ] Implement, run the advanced-map-analytics tests, check.

### Task 6: Remove the old view
- Delete `advanced-map-analytics-analytics-view.tsx` and its test, and the workspace's widget handlers (`toggleAnalyticsWidgetEnabled`, `reorderAnalyticsWidgets`, `updateAnalyticsWidget`) if nothing else uses them.
- The old unrouted public view (`map-analytics-public-view.tsx`, `map-analytics-public-page.tsx`) still imports it. If no route and no live import reaches those two files, delete them, their tests and any helper left unused. The owner asked to replace the old viewer when done. If something still reaches them, list it and stop at that point.
- Keep `analyticsWidgets` in the schema, unused, so old maps parse.
- [ ] Grep the whole repo for the deleted names, plus `tests/` and the e2e snapshots. Then run check and the full unit suite under the flock.

### Task 7: Measure, review, check live
- Measure on the preview with Cheltuieli at 3,186 values:
  - the Analysis view's long tasks, before (old view) and after;
  - the hover cost on the scatter (desktop and a 4× CPU-throttled phone);
  - the size of the lazy chunk.
  Record the numbers in the spec.
- Run an Astra (high) review of the branch diff, read-only (`review/run-astra.sh`), and fix what is accepted.
- Live check on the 3005 preview, at 1280 and 360, public and editor (signed in, nothing saved):
  - every section;
  - presets and „Altul…";
  - „Cum alegem";
  - the link to the map;
  - Setări analiză;
  - dark mode;
  - no page errors.
- Send screenshots to the owner before the pre-push note.
