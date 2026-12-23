# JUST-001: The justice pages' years come from a script somebody must rerun

**Status:** open. **Priority:** P3.
**Found:** 22 December 2026, while dating the analysis page's figures by the API.

## What happens

The years a reader can choose on `/justice/analytics` and on a court's page (`JUSTICE_CASE_YEARS`), the year the pages open on
(`JUSTICE_REFERENCE_YEAR`) and the last year (`JUSTICE_LAST_CAPTURE_YEAR`) are constants in `src/features/justice/lib/hub-years.ts`.
`scripts/generate-justice-hub-snapshot.mjs` writes them together with the front door's figures.

From the first case dated in a new year until the script is rerun and the site released, the new year cannot be chosen, although the API
holds its cases.

Nothing else goes wrong at New Year. The courts have been leaving the portal read here since November 2026
(`src/features/justice/lib/portal-move.ts`), so every year from 2026 on is incomplete: the pages keep opening on 2025, compare no year
after it, and say so. The script cannot make 2026 the default year, however late it runs, and the county map keeps its residents' year.

## What to do

Take the years from the API's own data, not from the constants: `judicialCaseload(groupBy: year)` answers them, and the analysis page
already makes that read for its years band. The routes validate `an` against the constants before any read, so they would accept a
plausible year and leave the page to say when it holds no case.

Until then: rerun the script against production once 2027 has cases worth choosing, not while it loads the day's cases. The sentence on
`/justice` and on the analysis page names 2026 alone (`portal-move-note.tsx`): once 2027 can be chosen it has to say „din 2026 încoace".

When the new portal is read too, `JUSTICE_INCOMPLETE_FROM` moves to the first year still incomplete, and the note on the pages goes.
