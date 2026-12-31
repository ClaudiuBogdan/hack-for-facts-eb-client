# Procurement: what is counted and what is added

Read this before you change a number, a ranking or a sentence about one. File names without a
folder are under `src/features/procurement/`.

## Three populations, never added together

`POPULATIONS` in `lib/analytics-model.ts` holds them.

| Tab | What it is | Its money |
| --- | --- | --- |
| `directe` | direct purchases | checked, in lei, without VAT |
| `contracte` | ordinary contracts and orders under a framework (`contract_award`) | provisional |
| `acorduri` | framework agreements (`framework_agreement`, role `framework_ceiling`) | none: a ceiling is a limit |

A read of the frameworks must name the role. Without it the API counts purchases, and the
answer is zero frameworks.

## Counts

- **Direct purchases.** `recordCount` counts every record, also refused and expired offers and
  values not confirmed. `withValueCount` counts the purchases whose value is in the sum. A number
  of purchases beside money should be `withValueCount`. Today the front page, the institution,
  the supplier, the analysis and the purchase page still print `recordCount`, and the numbers of
  firms and institutions cover all records too:
  [`DA-010`](issues/DA-010-purchase-count-holds-refused-offers.md).
- **Contracts.** One award is one record, also for several lots.
- **A joint win** is one record in the country's and the institution's counts. In a ranking of
  firms it stands apart and is credited to no member.
- **A firm's awards** (`awardsCount` in `lib/supplier-text.ts`) count contracts and framework
  agreements together, and say so. The analysis counts them on two tabs, so a link from that
  number leads to a smaller list.

## Sums

- An award is added only when its status is `awarded` and it is additive: `counted` in
  `caRowOf` (`lib/contract-award-model.ts`). An award under review is shown with a note and is in
  no total.
- A ceiling is never added to anything. A group of ceilings is shown as a range (`groupMoney` in
  `components/profile/award-groups.tsx`).
- On a firm's page the amount of a joint win is the whole contract's. It is shown with that note
  and left out of the firm's sums (`isShared` in `lib/notice-groups.ts`): SEAP does not publish a
  member's part.
- Every amount is what was awarded, not what was paid. No page may say "paid".

## Unknown is not zero

`null` means the API gave no answer or no amount. It is written as a dash or left out. Never turn
it into `0` before a comparison or a sentence; `?? 0` is only for the height of a bar.
`changeText` (`lib/analytics-text.ts`) gives no change when either side is `null`.

## Shares

Two shares of "the first supplier" exist, with different bases:

- `top1Share` and `top5Share` (`procurementConcentration`): of the money **with a known
  supplier**. The sentence says "cu furnizor cunoscut" (`concentrationLede` in
  `lib/buyer-text.ts`).
- `shareOfScope` (`procurementBreakdown`): of all the money in the question. The rows and the
  strip use it.

A share may be said of "the first supplier" only while the first bucket is one supplier and not a
reserved group (`concentrationOf`).

## Rankings

- `rankedBy` in the answer says what the API ranked by. It can be the number although the page
  asked for value: the caption and the measure follow the answer, not the question.
- A list is read to its first page of 50. "The largest" is said of the whole period only when the
  period fits that page. Otherwise the page says how many there are.
- An amount under review stands in no ranking (`isRankable` in `lib/contract-award-context.ts`).

## A company's page

The company page adds the published values of the instruments named beside the number: contracts,
direct purchases, PNRR payments, budget payments. PNRR commitments are obligations and stay out
(`isReceiptFlow` in `src/features/private-companies/lib/public-money-display.ts`). The same
transaction can stand in two sources, so the number is a sum of published values, not what the
firm received.

A turnover, a net result or a number of employees is read only through `reportedNumber`,
`qualifiedNet` or `admittedNet`
(`src/features/private-companies/lib/financial-qualification.ts`), on every page that prints one.
The plain fields of a statement also hold values its check holds back.
