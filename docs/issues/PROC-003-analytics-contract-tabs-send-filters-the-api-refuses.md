# PROC-003: Stop the analytics contract tabs sending filters the money build refuses

**Status:** fixed and live (2 January 2027): `takesFilter` decides what each tab sends, from `REFUSED_FILTERS`, the population and the title words. **Type:** defect. **Priority:** P2, before the public switch. **Owner:** procurement-da-client.
**Related:** PROC-002 (the supplier place, the same shape), PROC-KB0Z (scrapper), TEST-001, owner 26 Nov: the analytics contract
and framework tabs are "Decide at launch".

## Problem

Since 14:57Z on 28 November 2026 the dev API answers the contract grain from the money build (procurement-da-api, image e4522ea8,
`PROCUREMENT_CA_ANALYSIS_ENABLED`). For now it refuses these scope fields on contract-grain stats, series and breakdowns, with
`INVALID_INPUT` (field `scope`):
- `buyerRegion`, `buyerCounty`, `buyerSiruta`;
- `q` (title search);
- `valueMin`, `valueMax`;
- `status`, `procedureType`;
- the supplier place fields (PROC-002).

Example, probed on dev: "buyer county is not available for contract awards from the money build yet", and the same for title
search.

On `/procurement/analytics?tip=contracte|acorduri`, picking a buyer place, typing title words or setting a value range sends
those fields, so the page's reads fail and the reader sees errors in place of figures. The direct purchases' tab is unaffected.

Found by TEST-001's strict run of `procurement-analytics.spec.ts` after re-recording, on 28 November 2026. Six tests read refused
contract-grain reads:
- AnalyticsFigures (34);
- AnalyticsSeries (14);
- AnalyticsRanking (1);
- AnalyticsConcentration (1).

The fields involved were `buyerCounty` 20, `q` 28, `supplierSiruta` 5, `valueMin` 3, `buyerRegion` 2 and `buyerSiruta` 2.
The recorder keeps no error answer, so these reads have no fixture.

## Impact

Every reader of the contract and framework tabs who uses one of those filters, on Chronos dev now and in production if launched
as is. The direct purchases' tab is hit too: its tabs' counts read the contract populations with the same filters.

For the tests: the refused reads can't be recorded, and a read with no fixture fails in every mode. So the six affected tests
failed strict and in CI's passthrough alike (run of 28 November 2026). Five are now `test.fixme`. The sixth, the place search,
answers its supplier-place refusals from recorded refusals through `mockApi`. The TEST-001 guard stays off until this is fixed.

## Fix (to agree with root; the tabs are the owner's "decide at launch")

- On the contract grain, while the API refuses a field, the filters sheet doesn't offer it and says why in one line. An address
  that carries one drops it and says so, rather than sending a refused read (as PROC-002 does for the supplier place).
- When procurement-da-api serves a field (slice b and after), it comes back. A served capability flag would let the page follow
  the API, not a client list.
- Tests: each refused field absent on the contract tabs and present on the direct tab, and an old address dropping it. The spec's
  six tests re-recorded, then strict.

Closed when, on Chronos dev, the contract and framework tabs send no field the API refuses, and `procurement-analytics.spec.ts`
passes strict.

## Log

- 2026-11-28 · opened · TEST-001's strict run found six analytics tests reading refused contract-grain fields.
- 2026-11-28 · fixed on branch `fix/proc-002-003-20261128` (with PROC-002) · one client list of the fields each population's API
  refuses (`REFUSED_FILTERS`, `takesFilter`):
  - Direct purchases refuse the firm's place only. Contracts and framework agreements also refuse the buyer's place, the
    procedure, title words and the value range.
  - The filters sheet doesn't offer a refused field and says why once. The home county map and a supplier's counties offer no
    contract-tab link while the buyer place is refused.
  - An address carrying a refused field is repaired: the field is dropped, the unread note names it and says why, and a tab
    whose count would answer a wider question shows a dash with the reason.
  - The five `test.fixme` integration tests run again, rewritten for what is served (see TEST-001).
  - No tab takes title words now: direct purchases' titles are withheld (D6), and the contract tabs' are refused. The title
    field therefore renders nowhere until the API serves `q` on the contract grain; its browser checks come back then.
- 2026-11-28 · review round 1 (Sol) · fixed on the branch:
  - A move to another population keeps, in the address, the filters the new one can't take (`carriedOnSwitch`). The page
    says them unread with the reason, and a move back reads them again.
  - Each tab counts the question a click on it lands on, browser and server render alike (`populationQuestion`). A tab
    whose question would leave one of the address's filters unused shows a dash.
  - No drill on a row whose filter the population refuses (`drillTakes`). A grouping by the firm's place is said unread.
  - AnalyticsRanking, AnalyticsConcentration and AnalyticsRecords pass every argument as a GraphQL variable, so the test
    store tells two rankings, bases or pages of one scope apart (TEST-001).
  - Not changed: share links still write the question the page answered, with no unread keys. The explorer's legacy
    `status` has been left behind since 1 October 2026, by design (analytics-legacy.ts). The `/development` prototype isn't
    shipped.
- 2026-11-28 · review round 2 (Sol, the cap) · fixed on the branch, self-read after the cap:
  - A ready question about a filter its population can't take isn't offered. "Cine atribuie contracte prin negociere fără
    anunț?" would otherwise rank every contract with the procedure silently dropped. It returns once the procedure is served.
  - Only a population control (the tab bar, the sheet's toggle) carries filters. A ready question or a cleared sheet is a
    question of its own, and a party's code is never carried (D6).
  - A reversed value range (`valoare=2000..1000`) is unread on every tab: the API refuses `valueMin > valueMax`.
- 2027-01-02 · fixed · on main and live in production: `takesFilter` is the one rule for what a tab sends.
