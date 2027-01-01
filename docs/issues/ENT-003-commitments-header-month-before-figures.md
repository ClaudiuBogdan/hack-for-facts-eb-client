# ENT-003: The commitments header can name a month whose figures are not published yet

**Status:** open. **Type:** defect. **Priority:** P3 (root, 2026-12-14). **Related:** the "Ultimul raport" header fix (c4533edc9,
owner decision of 2026-12-14 in [entity-header.md](../design/entities/features/entity-header.md)), ENT-002 (the period picker).
Filed by finance-stats-raw-20261031 at root's request (refactor-architecture, 2026-12-14).

## Problem

The header fix moved the execution line ("Ultimul raport: …") to the newest month of the published execution series. The
commitments view keeps the old source, on purpose: the owner's question covered execution only ("Commitments pages unchanged").
`useLatestEntityReport` reads the newest `budgetReports` row for a commitment report type
(`src/features/challenges/components/analysis/challenge-entity-latest-report.ts`). The server orders that list by
`report_date desc` and gates nothing on publication.

For execution, report rows were written at staging, about a day before the month's figures were published. On 2026-12-14 the line
said November while the chart ended in October. Commitments use the same registry table, and their figures come from other views
(`budget.mv_commitment_summary_*`, server `src/modules/budget/shell/repo/budget-repo-shared.ts:50-69`). After the November refresh
on 2026-12-14, the newest month in `budget.mv_commitment_summary_monthly` was 9 (September). Whether the commitments registry
also lists a month before its figures appear has not been measured (inferred from the shared table).

## Impact

On the commitments view, the line can name a month whose commitment figures are not served yet. This is the symptom the owner
reported for execution, on a less-visited view.

## Fix

Measure first: compare, per entity, the newest commitments `report_date` with the newest month of the commitments series. If they
can differ, read the line from the commitments series, as execution now does, after the owner confirms the same rule for
commitments.

Closure: the commitments line names no month after the newest month with published commitment figures, or the measurement shows
the two cannot differ.

## Log

- 2026-12-14 · filed · the header fix left commitments on the registry. Recorded as a known limitation in entity-header.md, and
  root asked to file it (P3).
- 2026-12-31 · checked in the code · still unmeasured. The native commitments view reads its own first and last report month for the selected year
  (`native-commitments-view.tsx`), which does not settle the newest month over all years (client-entity-groups).
