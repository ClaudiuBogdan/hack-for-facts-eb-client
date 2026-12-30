# Procurement: where each page is designed

`design.md` is the record of every decision, in the order they were made. This index says
where to read about one page today. A page that gets a new design gets its own file in
`features/`, and its row here.

| Page | Route | Read |
| --- | --- | --- |
| Front door | `/procurement` | `design.md` §12; shorter version, built: [`features/home-page.md`](features/home-page.md) |
| Institution | `/procurement/institutions/$cui` | `design.md` §13, §15; new shape, built: [`features/profile-pages.md`](features/profile-pages.md) |
| Supplier | `/procurement/suppliers/$cui` | `design.md` §14, §15; new shape, built: [`features/profile-pages.md`](features/profile-pages.md) |
| Awarded contract | `/procurement/contract-awards/$id` | new shape, built: [`features/contract-award-page.md`](features/contract-award-page.md) |
| A firm's awarded contracts, for firms whose code the API shows | `/procurement/contract-awards/winners/$cui` | no design file; the rule is at the top of `components/contract-award/procurement-contract-award-winner-page.tsx` |
| Direct purchase | `/procurement/direct-acquisitions/$id` | `design.md` §16, §24, §26 |
| Analysis | `/procurement/analytics` | `design.md` §18 to §21, §25 |
| Procurement on an institution's own page | `/entities/$cui?view=contracts` | no design file; the rule is at the top of `components/entity/entity-procurement-view.tsx` |
| Procedure, older contract page | `/procurement/procedures/$id`, `/procurement/contracts/$id` | `design.md` §17, §22; the API does not serve their data now |

## Rules

- **Two populations.** Direct purchases and contracts are never added together.
- **Counted.** A number of direct purchases, or of their firms, is the number that counts. The
  records also hold offers refused or expired and values not confirmed. The pages do not keep
  this yet: [`issues/DA-010`](issues/DA-010-purchase-count-holds-refused-offers.md).
- **A limit is not a purchase.** A framework agreement's ceiling is shown apart and never
  added to contracts.
- **Unknown is not zero.** An answer the API abstains from leaves its part out, or says it
  cannot be read; it never becomes „niciun".
- **Names as served.** A party is named and linked only as the API's own rules allow.
- **First pages are open, later ones need an account.** A figure over a whole list is said
  only when what was read holds all of it.

## Open issues

`issues/` holds one file per known issue.

## The first plan (June and July 2026)

`ux.md`, `graphql-api-spec.md`, `design.md` §1 to §11 and the files of `features/` not named
above were written before the pages existed. Their routes (`/achizitii/…`) and components
were not all built. They are kept as history: read them for why, not for how.
