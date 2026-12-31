# Procurement: what is counted and what is added

Read this before you change a number, a ranking or a sentence about one. File names without a
folder are under `src/features/procurement/`.

## Two kinds of record, three populations, never added together

`POPULATIONS` in `lib/analytics-model.ts` holds them.

| Tab | What it is | Its money |
| --- | --- | --- |
| `directe` | direct purchases | the counted values: checked, in lei, without VAT |
| `contracte` | ordinary contracts and orders under a framework (`contract_award`) | provisional |
| `acorduri` | framework agreements (`framework_agreement`, role `framework_ceiling`) | none: a ceiling is a limit |

A read of the frameworks must name the role. Without it the API counts purchases, and the
answer is zero frameworks.

## Counts

- **Direct purchases.** `recordCount` counts every record, also refused and expired offers and
  values not confirmed. `withValueCount` counts the purchases whose value is in the sum. A number
  of purchases beside money should be `withValueCount`. Today the front page, the institution,
  the supplier, the analysis and the purchase page still print `recordCount`, and the numbers of
  firms and institutions cover all records of the question too:
  [`DA-010`](issues/DA-010-purchase-count-holds-refused-offers.md). A number of suppliers counts groups, the
  reserved ones included; a supplier's number of institutions in the last twelve months is read to 100 and is then
  a lower bound.
- **Contracts.** One award is one record, also for several lots.
- **A joint win** is one record in the country's and the institution's counts. In a ranking of
  firms it stands apart and is credited to no member.
- **A firm's awards** (`awardsCount` in `lib/supplier-text.ts`) count contracts and framework
  agreements together, and say so. The link from that number opens the contracts alone, so its list can be
  smaller.

## Sums

- An award may be added only when its status is `awarded` and it is additive: `counted` in
  `caRowOf` (`lib/contract-award-model.ts`). An award under review is shown with a note and is in
  no total. `groupByNotice` (`lib/notice-groups.ts`) asks for the status and not yet for `additive`.
- A ceiling is never added to anything. Where a notice holds no contract that counts, its ceilings are shown as one
  limit or as a range (`groupMoney` in `components/profile/award-groups.tsx`).
- On a firm's page the amount of a joint win is the whole contract's. It is shown with that note
  and left out of the firm's sums (`isShared` in `lib/notice-groups.ts`): SEAP does not publish a
  member's part.
- No amount here is a payment: it was awarded, bought at a price, offered, estimated or set as a limit. No page may
  say "paid". A direct purchase that does not count can carry an amount whose currency or VAT is not confirmed.

## Unknown is not zero

`null` means the API gave no answer or no amount. It is written as a dash or left out. Never turn
it into `0` before a comparison or a sentence; `?? 0` is only for the height of a bar.
`changeText` (`lib/analytics-text.ts`) gives no change when either side is `null`: give it the `null`. Two places
still turn it into a zero first: the changes in `components/analytics/analytics-years.tsx`, and the purchase page's
counts of a pair (`yearsOf` in `api/procurement-direct-purchase-api.ts`).

## Shares

Two shares of "the first supplier" exist, with different bases:

- `top1Share` and `top5Share` (`procurementConcentration`): of the money, or in the analysis of the number, **with a
  known supplier**. The institution's sentence says "cu furnizor cunoscut" (`concentrationLede` in
  `lib/buyer-text.ts`).
- `shareOfScope` (`procurementBreakdown`): of all the money in the question. The institution's rows and strip use it.
  The analysis works its rows' shares out from the buckets it was given (`rowsOf` in
  `components/analytics/analytics-view.ts`).

The analysis can also show lei a resident: a county's direct purchases by its population, and for contracts and
frameworks their number per 100,000 residents. The population is the one of 1 January of the last whole year.

A share may be said of "the first supplier" only while the first bucket is one supplier and not a
reserved group (`concentrationOf`).

## Rankings

- `rankedBy` in the answer says what the API ranked by. It can be the number although the page
  asked for value: the rows and their caption follow the answer. The analysis's own choice of a measure stays as the
  reader set it.
- A list is read to a first page: 50 awards around a contract and on an institution's page, up to 100 on a supplier's, 25 records in the analysis, 20 in a
  winner's list. What is worked out from the rows read (offers, partners, places) is said of the whole period only
  when the page holds all of it; a place among the first 50 stands also in a longer year. Totals come from the API.
- An amount under review stands in no ranking (`isRankable` in `lib/contract-award-context.ts`).

## A company's page

The company page adds the published values of the instruments named beside the number: contracts,
direct purchases, PNRR payments, budget payments. PNRR commitments are obligations and stay out
(`isReceiptFlow` in `src/features/private-companies/lib/public-money-display.ts`). The same
transaction can stand in two sources, so the number is a sum of published values, not what the
firm received.

A turnover, a net result or a number of employees is printed as a figure only through `reportedNumber`,
`qualifiedNet` or `admittedNet`
(`src/features/private-companies/lib/financial-qualification.ts`), on every page that prints one.
`admittedNet` can give a profit alone: it then keeps that name. The plain fields of a statement also hold values its
check holds back; they are shown only as what the source says, with their status.
