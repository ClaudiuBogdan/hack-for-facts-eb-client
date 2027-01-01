# Procurement on an institution's entity page

Open `/entities/$cui?view=contracts`.
The entity's search keys live in `src/components/entities/validation.ts`.
`year` follows the entity controls.
A budget `period=QUARTER` with `quarter` or `period=MONTH` with `month` still selects that year's procurement.
There is no procurement page number or separate sort control here.

`challenge-entity-analysis-page.tsx` loads `src/components/entities/views/ContractsView.tsx` with the selected year.
A chart choice in the entity's available years sets the entity period to `YEAR` and selects that year.
`ContractsView` needs the entity's CUI.

## Browser reads

`components/entity/entity-procurement-view.tsx` calls `useProcurementBuyer`.
`fetchProcurementBuyer` supplies the [institution profile](profile-pages.md) for the year.
Its figures, history and rankings feed the cards in `entity-procurement-cards.tsx`.
The [period rules](../periods.md) also apply to a year in progress.

`FiguresCard` separates direct lei, contract counts, framework counts and direct suppliers.
The direct count beside the money and the supplier count cover records beyond the counted purchases.
See [DA-010](../issues/DA-010-purchase-count-holds-refused-offers.md).
`WhoCard` shows up to five suppliers from the direct ranking when there are direct records.
Otherwise it can show award winners.
The caption follows the returned ranking basis.

`useNewestAwards` calls `useBuyerContractAwards` for page one in descending award date order.
`fetchBuyerContractAwards` reads counts and 20 rows together for the days from `caWindowOf`.
`AwardsCard` shows at most five rows, including framework agreements.
The cards have no pager.
For years before direct coverage the same read supplies the award floor.

## States

- The profile has loading placeholders and a retry on failure without data.
  During a year change the same buyer's previous cards can stay dimmed and inactive.
- If `hasAnyRecord` finds no positive annual record count or selected framework count, the view shows one absence notice.
- `isEmptyYear` requires zero awards, zero frameworks and either zero direct records or a year before direct coverage.
  An empty period retains the chart and links.
  Before direct coverage the award notice waits for the floor read.
- An unread contract count shows a dash. Missing direct money with positive records leaves out that figure.
- The award list distinguishes loading, service unavailable, a retryable failure, a period before the floor and an empty result.
  Its failure leaves the other cards in place.

## Links and tests

`Door` keeps the period and language on links to the procurement profile.
The monthly chart link adds `timp=luni`.
The largest awards link adds `ordine=valoare` at `#contracte`.
`AwardRow` opens the [award](contract-award-page.md) and uses the served party links.
Figures and rankings open [analysis](analytics.md) for this buyer.
`DoorsCard` also offers separate multi-year record lists for direct purchases, contracts and frameworks when applicable.

`src/features/entities/page-core/query-plan/entity-page-query-plan.test.ts` checks the entity query plan for `contracts`.
`src/routes/-entities.$cui.lazy.test.tsx` exercises the view key.
`lib/buyer-model.test.ts` covers the shared buyer model.
These checks do not establish the rendered card layout.
