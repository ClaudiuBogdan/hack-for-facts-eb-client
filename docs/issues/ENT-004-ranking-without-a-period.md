# ENT-004: The ranking without a period adds up eleven years

**Status:** repaired in the code 2027-01-01 01:14 UTC, open until it is live; filed 2026-12-31 17:20 UTC. **Type:** defect. **Priority:** P1: a figure many times too large under a headline that names no year.
**Related:** ENT-002, `docs/design/entities/features/public-institutions.md`. Filed by client-entity-groups.

## Problem

On `/public-institutions`, „Filtre” lets a reader take the period out (its ✕, or „clear” on the period's section). The filter is then
sent without `report_period`, and `ensureReportPeriod` (`src/lib/filterUtils.ts`) fills in 2016 to the newest year. The page keeps the
ranking: on dev, 2026-12-31, the first institution showed 1,73 trillion lei. The headline reads „Cheltuielile instituțiilor publice”,
without a year; the year control says „altă perioadă”; the figures band is not shown.

The same happens for a link whose `filter` has no period, on this page and on the old `/entity-analytics`.

## Fix

Taking the period out goes back to the year the page opens on, and a link without a period reads that year too. A range of years a
reader chose stays as it is. The default belongs in one place, where the address is read
(`entityAnalyticsFilterSchema`), so the request, the headline and the CSV read the same period.

The filter panel's „clear” on the period also takes out an older link's `reporting_years`, or those years would come back. The map
editor's link to the table names every year its series covers, since it no longer can say so by leaving the period out.

Closure: on `/public-institutions`, no address and no click shows a sum of years that the headline does not name. The old
`/entity-analytics`, which no page links to any more, reads the same period but keeps its general heading.
