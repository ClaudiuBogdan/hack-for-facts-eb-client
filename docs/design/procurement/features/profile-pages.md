# The institution's and the supplier's pages

`/procurement/institutions/$cui` and `/procurement/suppliers/$cui`. Prototypes:
`/development/procurement/institution-page` and `/development/procurement/supplier-page`
(`?v=scurt`, `&c=<key>`), on real institutions and firms read live from the API; their code:
`src/development/prototypes/procurement/profile/` and `shared/`.

Status: **both chosen by the owner and built, 29 December 2026.**

## The pages' code (`src/features/procurement/`)

| Part | Where |
| --- | --- |
| The institution's page, its own bands | `components/buyer/procurement-buyer-page.tsx`, `buyer-bands.tsx` |
| The supplier's page, its own bands | `components/supplier/procurement-supplier-page.tsx`, `supplier-bands.tsx`, `supplier-sales.tsx` |
| What both pages draw: categories, contracts, largest purchases, how to read | `components/profile/profile-bands.tsx`, `contracts-band.tsx`, `largest-purchases.tsx` |
| Awards by notice | `components/profile/award-groups.tsx`, rules in `lib/notice-groups.ts` |
| A period's contracts as points and as a ranking | `components/awards/` |
| A category cut into its first parties; a one-line ranking; the terms | `components/profile/category-parties.tsx`, `compact-rank.tsx` with `rank-lines.ts`, `glossary.tsx` |
| Reads, in the browser only | `api/procurement-profile-awards-api.ts`, `api/procurement-category-parties-api.ts`, `hooks/use-profile-reads.ts` |

The categories are the pages' heaviest read: each category's first firms are a ranking of their own. They
are asked for when the reader is within a screen of the band, two categories in one question and one
question after another; the band shows all of them at once, or that they could not be read. A new
publication of the suppliers' names in between ends the read, which then starts again.

The address keeps the year, the months view (`timp`) and the contracts' order (`ordine=valoare`);
the choices the page no longer has (`ce`, `mari`, `pagina`, the oldest first) are dropped from an
old link. The profile no longer reads the contracts' categories, which no band shows.

## What the pages lacked

- **They are long.** One large hospital's page is 9,427 px on a desktop and 14,885 px on a phone.
- **They repeat.** One notice gives a contract to each of eight firms, and the list says the
  same five-line title eight times. Contracts are told in four places: the figures, „Cum
  cumpără", the ranking by number, the list.
- **Some lists say nothing.** Eight firms with „1 contract, 5,0%" and a full bar each.
- **What and from whom stand apart**, so „ce cumpără de la firma asta" has no answer.
- **Words are not a reader's.** Purchases are named „79400000-8 - Consultanta … (Rev.2)", and a
  note under the contracts' money lists the read's own filters.

## What changes

The same six bands on both pages, the roles swapped:

| Band | Institution | Firm |
| --- | --- | --- |
| An de an | as today | as today |
| De la cine / Cine cumpără | first ten in one line each, beside the ones that return every year | the same, and the counties as one strip |
| Ce și de la cine / Ce vinde | each category a bar cut into its three first firms and the rest | each category a whole bar: the API has no answer yet for its institutions |
| Contractele | how much, how the firms were chosen, when and how large, which | the same, and with whom it wins |
| Cele mai mari achiziții directe | named by their category's words | the same |
| Cum citești cifrele | five terms in one sentence each, the facts, the source | the same |

- **Contracts by notice.** A notice with one contract opens it; one with several says how
  many, with whom and for how much, and opens in place. Contracts are added; a framework's
  ceiling is said as „cel mult" and several ceilings as a range, never as a sum. On a firm's
  page a joint win is said with the whole contract's amount and left out of the firm's sum.
- **One contracts band.** The money awarded, and the framework agreements apart: one with its
  ceiling, several by their number; the procedures as one strip; the contracts as points by
  date and value, with the same contracts as a list.
- **Counted purchases.** The categories count the purchases whose lei they show. The head, the
  figures, the years and the numbers of firms still count every record:
  [`DA-010`](../issues/DA-010-purchase-count-holds-refused-offers.md) corrects them together.
  The prototype shows how (`countedDirect`).
- **No text the API composed for itself.** The two figures say what they are.

Removed: the count of suppliers or clients by year; the two rankings side by side with their
links under each row; the counties' own band; „Cum cumpără" as a band.

## Measured (29 December 2026, 2025 as the period)

| Page | Today, desktop | Prototype, desktop | Today, phone | Prototype, phone |
| --- | --- | --- | --- | --- |
| Institution (large hospital) | 9,427 px | 7,349 px | 14,885 px | 10,363 px |
| Supplier (builder) | 7,176 px | 6,930 px | 10,255 px | 9,650 px |

The prototype's heights hold about 100 px of its own controls on a desktop and 300 px on a
phone.

## What the API should add

1. The records of one notice (see `contract-award-page.md`): a notice cut by the end of the
   list's page shows only the part that was read.
2. A category with its first firms in one answer: today it is one read for the categories and
   up to four for their firms. For a firm's page, a category with its first institutions: until then
   its bars are whole.

## Decided (owner, 29 December 2026)

- Both pages take this shape, on the test site first.
- The numbers of purchases, suppliers and client institutions are corrected together (DA-010).
