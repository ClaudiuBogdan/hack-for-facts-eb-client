# ENT-009: The old ranking can add two kinds of report

**Status:** open, filed 2026-12-31 17:23 UTC. **Type:** defect. **Priority:** P2: an amount counted twice, on a page no link of the site opens.
**Related:** ENT-004, `docs/design/entities/features/public-institutions.md`. Filed by client-entity-groups. Read in the code, not on the page.

## Problem

Asked without a kind of report, the API adds the principal officers' reports and the detailed ones. `/entity-analytics` sends none when
the address holds a `filter` without `report_type`, and when a reader presses the chosen kind once more in the filter panel
(`ReportTypeFilter` then clears it). The table, the breakdown and the CSV all follow. `/public-institutions` puts the principal kind back
by itself (`public-institutions-selection.ts`).

## Fix

The fallback moves to `resolveEntityAnalyticsFilter` (`src/lib/entity-analytics-query.ts`), which both pages use, and the copy in the new
page goes. If the old page becomes a redirect to the new one (a question for the owner), nothing else is needed.

Closure: neither page can send a budget read without a kind of report.
