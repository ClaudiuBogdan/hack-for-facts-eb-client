# Procurement: where to read about each page

Start here. Read [`money-and-counts.md`](money-and-counts.md) and [`periods.md`](periods.md) before
you change a number, a comparison or a sentence. Then read the page's own file.

| Page | Route | Read | Code (`src/features/procurement/`) |
| --- | --- | --- | --- |
| Front page | `/procurement` | [`features/home-page.md`](features/home-page.md) | `components/home/` |
| Institution | `/procurement/institutions/$cui` | [`features/profile-pages.md`](features/profile-pages.md) | `components/buyer/`, `components/profile/` |
| Supplier | `/procurement/suppliers/$cui` | [`features/profile-pages.md`](features/profile-pages.md) | `components/supplier/`, `components/profile/` |
| Awarded contract | `/procurement/contract-awards/$id` | [`features/contract-award-page.md`](features/contract-award-page.md) | `components/contract-award/`, `components/awards/` |
| A firm's awards | `/procurement/contract-awards/winners/$cui` | [`features/winner-list.md`](features/winner-list.md) | `components/contract-award/procurement-contract-award-winner-page.tsx` |
| Direct purchase | `/procurement/direct-acquisitions/$id` | [`features/direct-purchase.md`](features/direct-purchase.md) | `components/direct-purchase/` |
| Analysis | `/procurement/analytics` | [`features/analytics.md`](features/analytics.md) | `components/analytics/`, `lib/analytics-model.ts` |
| Procurement on an institution's own page | `/entities/$cui?view=contracts` | [`features/entity-contracts.md`](features/entity-contracts.md) | `components/entity/` |
| Procedure, older contract page | `/procurement/procedures/$id`, `/procurement/contracts/$id` | hidden: they answer 404 (`lib/legacy-pages.ts`, [`PROC-001`](../../issues/PROC-001-legacy-procurement-reads.md)) | `components/procedure/`, `components/contract/` |

`/procurement/search` and `/procurement/categories/$code` only lead to the analysis.

## Rules

- **Two kinds of record.** Direct purchases and contracts are never added together on these pages.
- **A limit is not a purchase.** A framework agreement's ceiling is shown apart and never added to
  contracts.
- **Unknown is not zero.** An answer the API abstains from leaves its part out, or says it cannot
  be read; it must never become „niciun". The known places that still do so are in `money-and-counts.md`.
- **Names as served.** A party is named and linked only as the API's own rules allow.
- **First pages are open, later ones need an account.** What is worked out from the rows of a list is said of the
  whole list only when what was read holds all of it, or with its limit.
- **Kept answers.** How long an answer about direct purchases may be kept is in `design.md` §24.4 to §24.5a.

## Open issues

`issues/` holds one file per known issue of the data and its display; the repository's own
procurement issues are `docs/issues/PROC-*`.

## The record of decisions

`design.md` is the dated record of every decision, in the order they were made. Its first page says
which section still holds and where its subject is described today. `ux.md`,
`graphql-api-spec.md` and the files of `features/` not named above were written before the pages
existed; a few of them record work that was built later. Read them for why, not for how.
