# ENT-002: The entity page's period picker offers months and years the API has no data for

**Status:** open, not fixed in the header fix (root, 2026-12-14). **Type:** defect. **Priority:** P1 for the years: the list stops at
2026 by constant, so 2027 cannot be picked once January 2027 is published (about February 2027); fix before then. P2 for the
months: a reader can pick a period that shows empty figures. **Related:** ENT-001 (a month the API does not serve broke the page on
29 November), the "Ultimul raport" header fix (owner report, 2026-12-14). Filed by finance-stats-raw-20261031 at root's request
(refactor-architecture, 2026-12-14).

## Problem

The period picker on `/entities/<cui>` and `/primarie/<cui>` (`ChallengeEntityReportControls`) offers every month of every year
from 2016 to 2026. Nothing checks which periods have data:
- the month toggle always has 12 options (`src/features/challenges/components/analysis/challenge-entity-report-controls.tsx:148-159`,
  rendered at `:368-391`);
- the years come from `defaultYearRange` (2016-2026) and `DEFAULT_SELECTED_YEAR = 2026` (`src/schemas/chart-defaults.ts:1-6`).

On 2026-12-14, before the November refresh, production served execution through October 2026. November and December 2026 could
still be picked, and their KPI cards had no figures. ENT-001 records that, on 29 November on Chronos dev, picking a month the API
did not serve yet rendered the error page.

The year list ends in 2026 by constant. Once January 2027 is published (about February 2027), 2027 cannot be picked, and every
default still opens 2026.

The chart and cards read the reported execution series (server `budget.mv_execution_reported_*` with admitted declared-zero
observations, `src/modules/budget/shell/repo/execution-observed-summary.ts`). That series' latest period is the published cutoff
the picker could follow.

## Impact

A reader can pick a period with no figures and see empty cards, with no notice that the month is not published yet. From 2027,
readers cannot reach the new year at all.

## Fix

Not in the header fix. Options for the owner and root:
- offer only periods up to the latest month of the reported series for the entity's report type, the same source the header
  will use after its fix;
- or keep every period but mark the unpublished ones;
- and derive the year range from the data or the current date instead of the 2026 constants.

Closure: the picker offers no period after the latest published month, or marks it, and its years follow the data.

## Log

- 2026-12-14 · filed · found by the trace of the "Ultimul raport" header bug (client ed692b244, server 821551aa). Root asked to
  file it separately and not fix it in the header change.
- 2026-12-14 · priority · the 2026 year constant is P1, due before January 2027 is published (about February 2027) (root).
- 2026-12-31 · checked · still so on the entity page and on the group page. Changing a quarter view to months picks December, published or not.
  The newest published month is read already, for the header (client-entity-groups).
