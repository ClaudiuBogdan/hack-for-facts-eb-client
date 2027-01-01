# Awards won by a company

`/procurement/contract-awards/winners/$cui` is a list of award records.
The server renders a generic page with `noindex` and no list data.
The browser fills in the heading, document title and list.

## Address

`parseProcurementContractAwardWinnerSearch` in `src/schemas/procurement-contract-award-winner.ts` drops each invalid choice independently.

| Key | Meaning | Default |
| --- | --- | --- |
| `year` | One calendar year from 2007 to 2100 | All published years |
| `ordine` | `noi` newest, `vechi` oldest, `valoare` largest amount | `noi` |
| `pagina` | Page 1 to 500, 20 records per page | 1 |

Changing year or order clears the page number.
The controls replace the address without scrolling.
The year menu runs from the first published year through `SEAP_WHOLE_YEAR + 1`.
It also keeps a requested year outside that menu.

## Read and display

`ProcurementContractAwardWinnerPage` calls `useWinnerContractAwards` with the code, year, sort and effective page.
`fetchWinnerContractAwards` in `api/procurement-contract-award-api.ts` asks for the summary and rows together in `ProcurementWinnerContractAwards`.
Only a selected year sends January 1 and December 31 as bounds.
`readConsistent` allows one more attempt for a republication or different `dataAsOf` values.
A second mismatch fails the read.

`winnerLede` gives the period's record count, count with published value and identity reviews.
A year wholly before `window.floor` gets a coverage notice alone.
A year cut by the floor gets counts for the published part and the notice.
`WinnerList` reports undated awards separately and warns when only the first 10,000 rows are reachable.
Each amount belongs to the whole award.
A framework amount is a ceiling.
See [money and counts](../money-and-counts.md) and [periods](../periods.md).

## States and links

- A pending read shows placeholders without another selection's rows.
- A missing result says there is no published list.
- `CaRecordsOffError` says awards are temporarily unavailable. Other ordinary failures offer retry.
- A zero total on page one says there are no awards in scope. An empty later page offers page one.
- `useHoldLaterPage` keeps the requested page in the address while showing page one until access allows more.
  Later pages require sign-in. A refusal offers sign-in or renewal and a return to page one.
- The back link opens [procurement home](home-page.md).
  The supplier link, when present, carries the selected year.
  Each title opens the [award](contract-award-page.md).
  A linked buyer opens the [institution](profile-pages.md) for the row's award year when known.
  Internal links preserve the language.

## Tests

`src/routes/procurement/-contract-award-winner-route.test.ts` covers the parser, headers and absence of a loader.
`components/contract-award/procurement-contract-award-winner-page.test.tsx` covers floor dates, changing selections, links, empty results and sign-in.
