# JUST-001: The justice pages' years come from a script somebody must rerun

**Status:** open. **Priority:** P3, with a date: from the first days of each January.
**Found:** 22 December 2026, while dating the analysis page's figures by the API.

## What happens

The years a reader can choose on `/justice/analytics` and on a court's page (`JUSTICE_CASE_YEARS`), the year the pages open on
(`JUSTICE_REFERENCE_YEAR`) and the last year (`JUSTICE_LAST_CAPTURE_YEAR`) are constants in `src/features/justice/lib/hub-years.ts`.
`scripts/generate-justice-hub-snapshot.mjs` writes them together with the front door's figures.

The portal's cases are captured every day. From the first case dated in a new year until the script is rerun and the site released:

- the new year cannot be chosen, although the API holds its cases;
- the year before is over, but the pages show no change against the year before it (`comparable` compares years before the last one);
- the pages still open on the year two back.

No wrong figure or date is shown: the dates come from the API, and a court's page offers only years it can describe.

## What to do

Take the years from the API's own data, not from the constants: `judicialCaseload(groupBy: year)` answers them, and the analysis page
already makes that read for its years band. The routes validate `an` against the constants before any read, so they would accept a
plausible year and leave the page to say when it holds no case.

One more thing the January rerun changes: the front door's county map needs residents of the year it describes.
`COUNTY_POPULATION` carries 2025 (from the companies' snapshot), so with 2026 as the reference year the map gives way to a note that
the counties' population is not there yet. Update the population first, or accept the note until INS publishes it.

Until then: rerun the script against production in the first days of January, not while it loads the day's cases.
