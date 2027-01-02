# SEAP periods

## Calendar years

`lib/direct-years.ts` sets `SEAP_WHOLE_YEAR = 2025` by hand.
It advances when both direct purchases and contract awards cover December, together with the API's constant, the
counties' population of the same year and the recorded answers of the front page.
The client and API use the same setting.
The calendar alone cannot advance it.
See [PROC-009](../../issues/PROC-009-the-whole-year-is-set-by-hand.md) and the [manual settings register](../../years-set-by-hand.md).

`homeYear()` in `lib/home-model.ts` selects that year for the national page.
The newest month in the contracts section is a separate choice.
The next year, 2026, remains incomplete even after the calendar year ends.
`POPULATIONS` and `openYearNote` mark contracts and frameworks from January of that year.
Direct purchases use their own cutoff.

## Finding a usable month

`readProcurementCutoff` reads national monthly record counts from January of the whole year to December of the following year.
It reads direct purchases and contract awards separately.
The monthly test uses all records, including direct records outside the money total.
Frameworks use the contract cutoff.

`cutoffMonth` sorts the whole year's monthly counts and takes the entry at index `floor(length / 2)` starting at zero.
That is the higher middle count for an even number of months.
A missing or nonpositive reference count gives no cutoff.
The newest finished month with at least half the reference count qualifies.
The running month in Bucharest and December of the following year cannot qualify.
A qualifying month may still gain records.

## Institution and supplier profiles

`periodChoice` in `lib/profile-period.ts` accepts a year through the year in progress.
An absent or out-of-range choice selects the last twelve months.
The default first year is 2018.
For an institution, `profileFirstYear` can extend it to an earlier contract floor year.
`directPublishedIn` keeps earlier years for contracts alone.
The [entity view](features/entity-contracts.md) passes its selected year directly.

`pageCutoff` takes the earlier known month or the only known month.
`recentWindow` includes that month and the preceding eleven.
For example, with May and March cutoffs the profile ends in March and starts the previous April.
`periodOf` compares with the twelve months immediately before that window.
With neither cutoff the profile falls back to the last whole year and marks the read partial.

For a whole calendar year, `periodOf` allows a direct money comparison with the preceding year from 2019 onward.
For the year in progress, `throughMonth` uses the common cutoff only if it falls in that year.
Otherwise the request uses the calendar year without claiming a month of completeness.
Neither case has a previous period.
`supplierAwardsRequestOf` needs a known end for the open year.

`mapBuyerProfile` and `mapSupplierProfile` use `truncatePartYear` for their direct series.
The buyer's annual award counts use it too.
It sums available monthly entries through the common cutoff and removes the open column without a cutoff in that year.

## Analysis

`readAnalyticsCutoff` uses December of the last whole year for a missing month in a successful cutoff answer.
A failed cutoff read leaves the answer waiting for a successful read.
`resolvePeriod` in `lib/analytics-model.ts` applies each tab's cutoff separately.
Two tabs on the same address can cover different months.

Recent means twelve inclusive months.
A year starts in January.
An explicit range starts at its first month.
Both end no later than the cutoff.
A request entirely beyond it resolves to the recent window with `replaced` set, and the notes warn with the months shown.
`clippedBucket` identifies partly covered time bars.

`resolvePeriod` shifts both ends back by the smallest whole number of years that avoids overlap.
January through May compares with January through May a year earlier.
A 13-month window shifts back two years.
`planAnswer` requests a comparison only for direct purchases whose comparison starts in 2018 or later.
`changeText` needs a known current value and a positive base.
The separate `YearsChart` omits change on the partial last year.
Contracts and frameworks have no change figures.

## Coverage and the old portal

`menuStartYear` starts the analysis menu at 2018 or an earlier contract floor year on the award tabs.
`comparableFromOf` starts the annual contract and framework series in the floor year if the floor is January 1.
A later day moves the series to the following year.
Without `meta.caAwardDayFrom` the comparable start defaults to 2021.
`readoutNotes` checks the floor month for a selection reaching further back.

`caWindowOf` converts profile months to inclusive days.
`floorCut` distinguishes periods entirely before `window.floor` from periods cut by that day.
The [winner list](features/winner-list.md) uses the returned floor for its first published year.
A clipped year covers only the published part.
An earlier year is outside coverage and cannot establish zero wins.

`DIRECT_COMPARABLE_FROM` is 2018 for direct money.
`holdsOldPortal` detects any overlap with January through March 2018.
The old portal recorded products separately, so counts can be roughly twice as high for the same buying.
`OldPortalNote` flags that interval.
Analysis `figuresOf` and `YearsChart` suppress count changes against it while allowing comparisons of money.
See [money and counts](money-and-counts.md) for the separate record-count issue.
