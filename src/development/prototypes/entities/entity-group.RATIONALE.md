# Entity group: rationale

Implemented at `/entities/group/<CUIs>` (branch feat/entity-groups-20261205, 5 Dec 2026).

**What it is.** The group page (`/entities/group/<CUIs>`) built from the entity page's parts on real dev-API reads. No shared file was changed.

**Order.** Header → key figures (`EntityFinancialSummary`) → note marker or strip → „Instituțiile din grup" (who is in the group comes first; over 8 members, the first 8 by amount and a full-width „Arată toate cele N instituții" button; members without a report stay last and count in N) → evolution (`EntityFinancialTrends` + table) → the entity page's shortcuts row (report kind, per inhabitant) → map → breakdown card (`BudgetTreemap`, `ChallengeEntityGroupedLineItems`).

**Address.** The prototype reads `?grup=` / `?cuis=` (the real page: the path). Every list, presets included, goes through `parseGroupCuis` (`canonicalEntityCui`, dedupe, sort). Over the cap or under two codes: no read at all. Fewer than two public institutions after the identity read: a message page. Anything left out is named in a `role="status"` notice.

**One filter base.** Every money read sends the report kind (`toReportTypeValue`), the valid CUIs, the measure, RON, nominal, and one report period. Balance = income − expenses per period, only where both answer.

**Periods.** `?period=YEAR|QUARTER|MONTH`, `?quarter=`, `?month=` as the entity page reads them, built with `buildChallengeEntityAnalysisReportPeriod` / `…TrendPeriod`. Figures, members, breakdown, transfers and population read the report period; the evolution reads the trend (the years, or the year's quarters or months, QoQ/MoM on the key figures). Member links carry the same keys.

**Variants.** `nota`: one `Info` marker opens the note (amount and codes from the expense rows). `banda`: a throwaway strip; its button drops 51.01/51.02 rows from the treemap and grouped lines only. Key figures and balance never move.

**Members.** Identity list joined with `entityAnalytics`; a member missing there says „fără raport de acest tip" and goes last. Share = member's lei ÷ the members' lei, so it holds per inhabitant too. Population per member is its own row.

**Map.** The entity page's own card (`MapAnalyticsPublicPreviewCard`, lazy, UAT view, the same overrides) with the selected definition's map state plus one group workspace: one group (label = the title, members = the on-map members' SIRUTA codes), active, so the editor's outline is drawn. The editor shows only the active workspace's series, so each series is scoped to it; every member then shows the group's value (the members' sum), as a map group does. Per inhabitant that sum would add per-inhabitant values, so that measure shows each UAT's own value without the outline and says so. On the map: a UAT (not a county) whose SIRUTA code is in the UAT GeoJSON; the rest are named in one line; none, no section. Viewport fitted to the members' combined frame once per group (a local copy of the entity page's zoom fit), then the reader's own. Kind switch `?harta=`. A click on a territory opens that UAT's `/entities/$cui`.

**Derived, to replace at implementation.** The group's population is expenses in total ÷ expenses per inhabitant for the selected year (the API's own divisor). It needs a proper API field. 2025 gives 2.124.150; 2024 gives 2.143.578 (the spec's figure). For a quarter or month the divisor is the year's.

**Prototype limits.** No compact bar on scroll. The money reads run in the browser (the server HTML has the picker and skeletons). Not built here, at implementation: county-level members on the map (and the municipality of Bucharest, whose SIRUTA code is not a GeoJSON feature), a link from a map group to this page, a population-weighted group value per inhabitant on the map, category evolution, map, reports list, FAQ, depth/expense-type/amount filters, the analytics modal, and a group form of the Markdown export (it now writes the title as the entity and the CUIs comma-joined on the CUI line).

**Unverified.** Screen readers; real phones (checked headless at 360 px only); the income treemap's drill-down; groups near the 100 cap.
