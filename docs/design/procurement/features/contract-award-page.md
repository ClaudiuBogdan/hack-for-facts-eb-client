# The awarded contract's page

`/procurement/contract-awards/$id`. Prototype: `/development/procurement/contract-award`
(`?v=azi|fisa|benzi`, `&c=<key>`), on real contracts read live from the API.
Code: `src/development/prototypes/procurement/contract-award/`, with the parts it shares with
the other procurement prototypes in `shared/`.

Status: **`benzi` chosen by the owner, 29 December 2026.** To be built on the real page.

## What the page lacks today

It is a list of facts and the notice's text. It does not say how the firm was
chosen, whether the contract is large or small for its institution, what else the
two did together, or which records of the same notice belong with it. A long title
takes six lines and the notice's legal text fills most of the page.

## What the page has to answer

1. What was bought, by whom, from whom, for how much, when: one sentence.
2. How the firm was chosen: the procedure in plain words, and the offers received.
3. What it stands beside: the institution's other contracts of the year, and
   contracts of the same kind in the country.
4. What else there is between the institution and the firm since 2018.
5. What the notice holds: which records are shown, which of them are a sum, and
   what is a limit.

## What the data can say (read 29 December 2026)

- **Counted, shown, limit.** A notice's records are of two kinds. An order or a
  contract counts once, with its amount, when it is `awarded` and `additive`. A
  framework agreement's amount is a ceiling: it is shown and never added. Example,
  notice CAN1151038: 10 records, 9 orders of 577.7 million lei together, and one
  framework agreement of at most 616.3 million.
- **An institution's year.** The analysis lists one population (contracts and orders,
  or framework agreements) with its total and its 50 largest. A place among them is
  exact; past them the page says how many there are.
- **Offers.** The number is the whole contract's. An order often repeats its
  framework's number, and a framework's covers many lots, so only ordinary contracts
  are compared, and only for a year that fits one page.
- **The pair.** Counts by year since 2018, joint wins included; direct purchases with
  their lei, only the ones that count. Read only for a firm whose supplier page is shown;
  otherwise the part is absent. An answer the API abstains from is unknown, never zero.
- **Dates.** `publicationDay` is the day of the notice's current version, which can be
  months after the award: it is labelled „Ultima variantă publicată”, and no delay is
  computed from it.
- **VAT.** SEAP does not say it for awards. An estimate stands beside the value as a
  figure of its own; no percentage is computed between them.
- **Under review, or with no amount in lei.** Such an award is shown and never ranked, and
  its amount is in no sum.

## The variants

| Key | Shape | For it | Against it |
| --- | --- | --- | --- |
| `azi` | Today's page | | See above |
| `fisa` | One sheet: the value, one grid of facts, what was bought; the context in a tinted band | The direct purchase page's shape; about a tenth shorter | No way to jump to a part |
| `benzi` | A pinned bar, four figures that lead to their band, one band per question | The institution's and the firm's pages have this shape; easiest to move in | Longer |

Shared by both: the way back through the institution; the title cut at its first pause,
the rest quieter; one sentence with the parties linked; the notice's text folded after
five lines; the drawings below.

**The drawings.**

- *Offers:* one mark per offer, the chosen one solid.
- *Offers of the year:* the institution's ordinary contracts by the number of offers they
  drew, this contract's column solid.
- *The institution's year:* each contract a point, by its day and its value, on a scale
  where each step is ten times the one below; a point opens its contract, and the list
  beside it holds the same contracts for a keyboard.
- *A framework and its orders:* the ceiling as an outline, the orders inside it in the
  order they came. Drawn only when the notice holds one framework and nothing but orders
  that fit under it: any other mix does not say which record came under which.
- *The pair:* contracts and framework agreements by number, direct purchases by lei.

## What the API should add

The prototype works around the first two; the page must not.

1. The records of one notice, with a total. The prototype reads the institution's records
   of the same category and keeps the ones whose id names the notice, so it misses lots
   in another category.
2. The procedure's type on the award. The prototype asks the analysis which procedure's
   list holds it.
3. The day the award notice was first published.
4. An award's place by value within its category and year, or a distribution of values:
   past the 50 largest the page cannot say more.

## Decided (owner, 29 December 2026)

- `benzi`: a pinned bar, four figures, a band per question. `fisa` was not chosen; both stay
  as prototypes.
- The notice's records and the procedure's kind come to the page when the API serves them
  (points 1 and 2 above). Until then the page leaves them out.
