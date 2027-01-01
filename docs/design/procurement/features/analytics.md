# Procurement analysis

`/procurement/analytics` answers one question at a time.
The bare address opens direct purchases over the last twelve months, grouped by CPV division and ranked by lei.
Use `furnizor` to filter to one supplier.
Use `dupa=firma` to rank suppliers.
A key called `firma` alone has no effect and gets no warning.

## Address

The route accepts the page keys in `SEARCH_KEYS`.
`queryOf` and `repaired` in `lib/analytics-model.ts` turn them into the question.
`scopeOf` in `api/procurement-analytics-api.ts` builds the API filters.

| Key | Values and effect |
| --- | --- |
| `tip` | `directe` for direct purchases, `contracte` for contracts and orders, `acorduri` for frameworks |
| `perioada` | Omit for recent months, use a year such as `2025` or inclusive months such as `2025-01..2025-03` |
| `cumparator`, `furnizor` | Buyer and supplier CUIs on every tab. The parser accepts an RO prefix and keeps 2 to 12 digits. |
| `cpv` | Every tab takes a 2, 3, 4, 5 or 8 digit code. Intermediate levels of 3 to 5 digits cannot end in zero. An eight-digit code can have a check digit after a hyphen. |
| `regiune`, `judet`, `localitate` | Direct purchases only. Use buyer region, county abbreviation or SIRUTA code. The finest valid place wins. |
| `valoare` | Direct purchases only. Use `100..500`, `100..` or `..500` in lei. A reversed range is unusable. |
| `titlu`, `procedura`, `regiune_firma`, `judet_firma`, `localitate_firma` | No tab takes these filters. |
| `dupa` | Records, grouping or time interval as below |
| `masura` | `numar`, `lei` or `locuitor`. Contracts and frameworks default to count. Frameworks have no lei measure. |
| `ordine`, `pagina` | Order and page for `dupa=inregistrari` only |

Each axis accepts one value.
`unreadParams` and `readoutNotes` identify recognized filters the answer could not use in the warning popover.
`takesFilter` controls the available filters.
`carriedOnSwitch` keeps unsupported filters such as a buyer county in the address across a tab switch.
Switching back can apply them again.
`populationQuestion` gives a dash for another tab whose count would ignore a filter.
A new question resets record order and page.

## Reading the answer

- `dupa=institutie` or `firma` ranks buyers or suppliers.
  A buyer filter alone defaults to suppliers and a supplier filter alone defaults to buyers.
- `categorie`, `grup`, `clasa`, `categorie5` and `cod` group by successively finer CPV levels.
  A category alone opens the next level, then suppliers at the finest level.
  The CPV path steps back up.
- `regiune`, `judet` and `localitate` group by buyer location.
  `procedura` groups contracts and frameworks.
  Grouping is distinct from filtering. Supplier location cannot group an answer.
- `GroupBar` offers levels that refine the current selection.
  `drillTakes` allows a row to narrow the question only where the corresponding filter works.
  Separate arrows can open [profiles](profile-pages.md) in the page language.
- The table asks for 25 leading groups and can expand to 100 for this question.
  The buyer county measure `locuitor` requests 50 groups and sorts by rate.
  See [money and counts](../money-and-counts.md) for the populations it divides by and [DA-010](../issues/DA-010-purchase-count-holds-refused-offers.md) for direct counts.
- `an`, `trimestru` and `luna` group by year, quarter and month.
  Selecting a year in the time answer opens its months.
  Selecting a quarter or month sets the period.
  The separate years chart keeps the filters and spans the comparable years unless the main answer already groups by year.

## Reads and states

`readProcurementAnalyticsForSsr` and `hooks/use-procurement-analytics.ts` share `planAnswer` and `planRecords`.
The cutoff supplies the months and data build for each population.
The server seeds successful reads by query key.
When it could not read a part in time the loader's answer says `late`, and the browser asks for what is missing one part
after another, each after a pause (`lib/in-turn.ts`); the reader sees the usual placeholders meanwhile.
Client navigation reads in the browser.

`AnalyticsFigures` reads statistics and any comparison.
`AnalyticsConcentration` supplies supplier counts and shares when the question has no fixed supplier.
The main answer uses `AnalyticsRanking`, `AnalyticsSeries` or `AnalyticsRecords`.
Annual series, labels, counties and CPV divisions have separate keys; a tab's count uses the key of that tab's own figures.
The server can read both contract tab counts together with `AnalyticsContractTabs`.
`usePinGuard` refreshes the cutoff once for each refused build, so the affected answers get new keys; while the API still
names the refused build, those reads stay failed with their retry.
How long an answer may be kept: [`design.md`](../design.md) §24.4 to §24.5a.

Loading sections show placeholders.
The figures display available facts only.
Failed figures, tables and charts offer their own retries.
The notes distinguish degraded and unavailable statistics.
The source line gives the cutoff and opens the calculation and scope.

## Records and links

`recordsViewOf` defaults to largest first (`ordine=valoare`) for direct purchases and contracts.
Frameworks always use newest first (`ordine=data`).
`readRecords` retries a refused value sort by date.
The control to return to value order is shown when the figures were read with a verdict on their money other than
`abstained`, and the sort was not refused.
Changing order starts at page one.

A page holds 25 rows up to page 400.
With sign-in configured, server HTML starts on page one.
`useHoldLaterPage` keeps the requested page in the URL while the browser resolves access.
Later pages need sign-in.
An access refusal offers sign-in and page one.
An ordinary failure offers retry.
An unavailable list, an empty selection and a page beyond the end have separate messages.

`readRecordsSorted` links every [direct purchase](direct-purchase.md), and an [award](contract-award-page.md) with `detailsAvailable === true`.
An award with an explicit false says that its details are not available yet.
Framework rows have no detail link here.

`shareUrl` writes the shareable question, language and nondefault record controls without unread fields.
A question the page could not answer whole is copied as it was asked, so it can be wider than the figures shown.
It fixes recent months and a selected year ending before December to the resolved months once known.
An explicit month range keeps its requested bounds.
See [periods](../periods.md).

`/procurement/search` and recognized explorer questions use `analyticsRedirectSearch`.
It translates population, parties, CPV, period and supported choices.
An explorer question with neither a year, nor dates, nor the choice of all years gets the last whole year.
Status, `value_state`, source, map options, old order and paging have no equivalent in the redirect.
`/procurement/categories/$code` redirects to the CPV filter and keeps site keys.
The path takes a code of two to eight digits; any other is a 404. The analysis groups by levels it knows, so a six- or
seven-digit code opens a question it cannot filter.
The bare page and a named CPV alone with optional `tip` are indexable.
`categoryLandingOf` normalizes the canonical query. Other custom questions are outside the index.

## Tests

See `src/routes/procurement/-analytics.test.ts`, `lib/analytics-model.test.ts`, `lib/analytics-legacy.test.ts`, `api/procurement-analytics-ssr.test.ts` and `hooks/use-procurement-analytics.test.tsx`.
The tests beside `components/analytics/` cover filters, tables, records, periods, sharing and source notes.
