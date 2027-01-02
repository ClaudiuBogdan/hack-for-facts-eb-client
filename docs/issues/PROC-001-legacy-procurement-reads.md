# PROC-001: Move the remaining legacy procurement reads to v3 before the public switch

**Status:** partly fixed (2026-11-29): the legacy pages are hidden for the launch (owner's choice); their move to v3
is open. **Priority:** P1, gate: before the public switch (root). **Owner:** procurement-da-client (root,
25 November 2026). **Related:** TEL-001; the server's `legacy-retired.ts` (SEC-GRANTS-PROC-2211, owner-approved 2026-11-22).

## Problem

With `PROCUREMENT_LEGACY_ENABLED=false`, the API on Chronos dev answers every legacy procurement record read with
`SERVICE_UNAVAILABLE` ("legacy procurement data is not served by this API; use the direct-acquisition release (procurementDa*) or
procurementTotals", reason `legacy_retired`). The legacy direct-acquisition list is retired too
(`PROCUREMENT_LEGACY_DA_LIST_ENABLED=false`). Analysis reads (`procurementStats`, `procurementSeries`, `procurementBreakdown`, …) still
answer the `direct_acquisition` grain from procurement v3. Their `contract` and `procedure` grains abstain: the block comes back with
`answerability: abstained` and no figures, and no error.

Checked on 2026-11-25 against the open dev API, with read-only calls:
- `procurementContracts`, `procurementContract`, `procurementProcedure` and `procurementDirectAcquisition` were refused as above;
- `procurementSupplierRecords` was refused (root);
- a supplier-scoped analysis read answered `direct_acquisition` and abstained on `contract`.

On that day the client still sent these reads, every one marked `legacy: true` at its `graphqlQuery` call. The two tables
below are the state of 25 November 2026; the Log says what changed since.

### In hand (25 November 2026, on root's word)

| | Page | Operation | Now | Change |
|---|---|---|---|---|
| a | `/procurement/direct-acquisitions/$id`, legacy id with no release match | `ProcurementDirectAcquisitionDetail`, `…Record` (`procurementDirectAcquisition`); `resolveLegacyLink` | refused: the page fails | the page's not-found state |
| b | the same page | `ProcurementDirectPurchaseAround` (`procurementDirectAcquisitions`) | refused, handled: no neighbours | read dropped |
| c | `/procurement/suppliers/$cui` | `ProcurementSupplierDirectNames` (`procurementDirectAcquisitions`) | refused, handled: no fallback names | moved to `procurementDaPurchases` |
| j | `/companies/$cui`, "Bani publici" | `ProcurementSupplierRecords` | refused: the band's detail fails ("Cifrele nu s-au încărcat") | DA from the v3 analysis grain and `procurementDaPurchases`; contracts from the contract-award winner reads |

### To move (this issue)

| | Page | Operation (root) | Now, from the code |
|---|---|---|---|
| d | `/procurement/suppliers/$cui` | `ProcurementSupplierRows`, `ProcurementSupplierPartners` (`procurementContracts`); the awards analysis fields (`contract` grain) | **refused, and not handled.** `readSupplierRows` throws. Its result is awaited in the profile's `Promise.all`, so the **whole supplier profile fails**, its direct purchases included. The awards analysis abstains. |
| e | `/procurement/contracts/$id` (also `/achizitii/contracte/$id`) | `ProcurementContractNotice`, `ProcurementContractPage` (`procurementContract`), `ProcurementContractAround` (`procurementContracts`) | refused. The server read fails (`{ id }`), the browser reads again, and the page shows its error state. Ids are legacy internal ids (e.g. `2311757`); v3 has no lookup from them to a contract-award record. |
| f | `/procurement/procedures/$id` | `ProcurementProcedurePage` (`procurementProcedure`) | refused: the same error state. v3 has no procedure read. |
| g | `/procurement` home: the big contracts and recent contracts lists; the buyer profile's contracts list | `fetchGroupedContracts` (`procurementContracts`) | home: refused, not handled (that list's query fails). Buyer profile: handled (`isLegacyOffAnswer`), no contracts listed. |
| h | the buyer profile's framework agreements | `ProcurementBuyerFrameworks` (analysis, legacy grain) | refused, handled: no figure |
| i | the entity page's Contracts view (`ContractsView` → `ProcurementAuthoritySlice`) | `ProcurementContracts` through `fetchAuthorityProcurementSliceLive` (recent contracts); `ProcurementAggregates` | refused. The slice's `Promise.all` fails, so the whole view shows its error state. The aggregates' `contract` blocks abstain. |
| — | `/procurement/analytics` (and `/procurement/categories/$code`, which redirects there) | analysis reads and `procurementRecords`, `contract` and `procedure` grains | abstaining. How the page shows it was not checked on screen. |

Not reachable on dev: the `src/development` prototypes (`yarn dev` only). The record search's reads in
`procurement-api.live.ts` are gone since 2 January 2027.

## Impact

The public Chronos build runs this API configuration, so every page above fails or loses its contract figures for every reader. The
supplier page (d) is the worst case: a refused contract read takes the whole page down, the direct purchases with it.

## Fix

One plan per page goes to root first. Each page either moves to the contract-award v3 reads (per buyer, per winner, per record), is
redirected, or is removed, and some of these need the owner's call. The closure criterion: no client request marked `legacy: true` is
reachable from a served route; every page above shows only v3 figures or its own not-found or none state; tests cover each. Deployed to
Chronos dev.

### Also blocking closure (root, 25 November 2026)

Deferred from the reviews of commit 2 (gpt-6.2-sol xhigh, round 2). Each goes into d, the commit after commit 2, and d lands before
the public switch:

1. **The supplier page infers absence from missing figures.** Three cases:
   - a period with direct purchases (count > 0) but no named buyer or county rows: the clients and counties bands say there were
     none;
   - a year with purchases but no published value: the year selector labels it as empty;
   - a contract-only supplier whose contracts cannot be read gets `noindex`, as if it had nothing.

   Fix: empty texts per ranking, the selector by the purchase count, and indexing that needs a known contract history before it
   infers absence.
2. **The company band is one query.** A stalled winner read keeps the direct-purchase tab pending, and the other way round. Fix: one
   query per tab, each with its own pending, failed and retry state.
3. **The shared cutoff needs the contract block's own `buildId`** (`procurement-cutoff.ts`). On Chronos dev the abstaining contract
   block carries the same buildId as the direct block (checked on 25 November 2026), so nothing fails today. Fix: take the contract
   block's own buildId when it has one, and let a direct-only reader's cutoff succeed without it.

### Must land before the release-2 publish (root, 25 November 2026)

The owner decided on 25 November 2026 (main aa9d21c0a) that the 2018–2020 contract awards load before the public launch, in release
2. That supersedes "launch from 2021". The contract-award pages already on dev (d32fb35b) hard-code a 2021 floor:
- `CA_FLOOR_YEAR` and `CA_FLOOR_DAY` in `src/features/procurement/lib/contract-award-model.ts`: `caWindowOf` clips the buyer band's
  window to 2021;
- `PROCUREMENT_CONTRACT_AWARD_FIRST_YEAR` in `src/schemas/procurement-contract-award-winner.ts`: the winner page's `?year=` and its
  year list start at 2021;
- page and doc text that says "din 2021".

Fix, as its own commit after d: take the floor from the served `summary.window.floor`, clip to it, and build the year list and the
`?year=` range from it. No 2021 is left in code or page text. Tests use a served floor of 2018 as well as 2021, so a constant
coming back fails them. The fix depends on procurement-da-api serving the floor from the data; until then `window.floor` is
`2021-01-01`, and nothing visible changes.

## Log
- 2026-11-25 · opened · from the companies band failure (root); listed every reachable legacy read on client `dev` 5d93c166; dev API probes
  confirmed the refusals
- 2026-11-25 · b and c done (commit 1, local): the legacy around read dropped; the supplier names fallback on `procurementDaPurchases`
- 2026-11-25 · a, j and the d guard done (commit 2, local):
  - a: a legacy direct-purchase id now shows the not-found state. The legacy record that held its portal code is refused, and its
    internal id is not the release's `nativeId`, so no legacy link leads to a release purchase any more. Whether old links should
    redirect needs a server lookup; that is an owner call, with e and f.
  - j: the companies band reads the v3 direct-acquisition grain and the release's newest purchases, plus the contract awards by
    winner, each part on its own.
  - d guard: a refused contract-rows read leaves the supplier page on its direct purchases, with the contracts said unreadable,
    never zero.
- 2026-11-25 · commit 2 reviewed (two Sol rounds; 5 P1 fixed in round 1, 4 P2 fixed after round 2). Three items deferred to d and
  recorded above as blocking closure (root)
- 2026-11-25 · the contract-award 2021 floor added as an item that must land before the release-2 publish (owner decision
  aa9d21c0a, root)
- 2026-11-29 · audit (root's ask, read-only, live on Chronos dev): broken were the contract and procedure pages (legacy
  only; an empty shell, then the error state), search's contract and procedure results, and the institution slice (its
  read ran the legacy contracts search with no catch, so the whole slice failed). Already safe: direct-purchase pages
  (release ids read v3; old numeric ids 404), the buyer page's contracts list and frameworks figure, /procurement/search
  (301 to analytics).
- 2026-11-29 · decided · owner (question tool, via root): "Hide pages, telemetry off" for today's go-live; the move to v3
  waits.
- 2026-11-29 · hidden, on branch `fix/proc-001-hide-legacy-pages-20261129` · `LEGACY_RECORD_PAGES_HIDDEN`
  (`src/features/procurement/lib/legacy-pages.ts`): the contract and procedure pages answer 404 without reading, on the
  server and in the browser, and their 404 names no record; record cards, the analytics records list and the buyer's and
  supplier's record rows show those rows unlinked; search leaves out the `procurement_contract` and
  `procurement_procedure` kinds; the institution slice reads no legacy search and lists no records (its v3 figures stand).
  Closure criterion unchanged: the pages read v3, and the switch goes back to false.
  Before that, also: rows are joined by a full name or a code only (`lib/firm-merge.ts`, with its tests).
- 2026-11-30 · the contract-award floor read from the API, on branch `fix/ca-floor-from-api-20261130` (root: "go"):
  `CA_FLOOR_YEAR`, `CA_FLOOR_DAY` and `PROCUREMENT_CONTRACT_AWARD_FIRST_YEAR` are gone. The buyer band asks its period as it is
  and tells "before the floor" and "cut by it" from the answer's `floor` (the totals apply their own, `caAwardDayFrom`);
  the winner page's years, lede and `?year=` read `window.floor` (the address takes any year from 2007, and a year
  before the floor is said not published, never "none"); the award page says the floor its refusal names
  (`extensions.floor`, procurement-da-api), else "before the published period". Tests use floors of 2018 and 2021.
  Left: analytics' `comparableFrom: 2021` for contracts and frameworks and its caveat, until the analysis metas carry
  `meta.caAwardDayFrom` (procurement-da-api, after NPT7; the decision of 29 November keeps release 2's floor at
  2021-01-01, so nothing visible changes today).
- 2026-11-30 · analytics too, on the same branch: the shared cutoff read asks the contract series' `meta.caAwardDayFrom`
  (live on dev, server 18724f46) and reads once more without it from an API that does not know it. Contracts' and
  frameworks' first comparable year, their years band and the caveat ("înainte de …") come from that floor; 2021 only
  while the API names none. Residual: the buyer page's "no records" check for a year before the floor (an older gap).
- 2027-01-02 · the record search, the supplier record list and the institution slice (i) left the client, with their
  legacy operations (`ProcurementProcedures`, `ProcurementContracts`, `ProcurementDirectAcquisitions`,
  `ProcurementModifications`, `ProcurementSupplierRecords`): no page called them any more.
