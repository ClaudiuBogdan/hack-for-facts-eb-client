# TEST-001: Integration tests read the live API

**Status:** open (filed 2026-11-25). Browser side: fixes by spec owner (table below), then the API guard (client-entity-analytics),
held back on 2026-11-27 until three specs mock their reads, on dev again since b20d560e2 (2026-11-29; see the guard's section).
Closure criterion 1 is met (2026-11-29); criterion 2 (the server render strict) is open, client-dev-polish's.
Server side: measured; the ssr-api fixture origin is client-dev-polish's. **Priority:** P2: a test that reaches the live dev API depends on its data, its speed and its rate limit,
and sends traffic to it from every CI run. **Related:** `tests/utils/integration-base.ts` (the `mockApi` fixture),
`tests/utils/api-guard.ts` (c440eb3ba; held back in d70dda656, back with its revert), `tests/utils/map-mocks.ts`, `scripts/find-unmocked-graphql-reads.mjs`. Reported by root
(refactor-architecture), after a flaky-spec report on `entity-analytics.spec.ts`.

## What happens

As filed on 2026-11-25; the guard's section says what changed. The integration project is meant to run on mocks
(`E2E_MODE=mock`), but the live API is read from two places.

**The browser.** The `mockApi` fixture answers the GraphQL operations a test registers with `mockGraphQL`. For any other operation
it prints `[mockApi] No mock found for operation: X` and calls `route.fallback()`, so the request goes out to `VITE_API_URL`: on CI,
`https://dev-chronos-api.transparenta.eu`. A test that never calls `mockGraphQL`, and every REST read (the map's grouped-series),
goes out without a warning.

**The server render.** Playwright routes only the browser. In CI's first integration step the app server runs with the dev API's
URL, so every server render reads the live API, whatever the browser mocks. (The statistics step already points the server at an
unreachable address, `127.0.0.1:65534`.)

Nothing fails when either happens: the test passes or fails on whatever the live API answers, its latency or a 429.

## Browser reads

First seen as 127 "No mock found" warnings in CI run 45595066962 (commit 5d93c166a). The API guard (below) then caught every
browser request to the API that no route answered, in a full run of both CI steps on 2026-11-25. That run found 221, in 10 spec
files, including the no-mock tests and the REST map read the warnings never showed.

| Spec | Reads (full run, 2026-11-25) | With | State |
|---|---|---|---|
| `entity-analytics.spec.ts` | AggregatedLineItems 4 (CI run) | client-entity-analytics | fixed, f4a35474d |
| `entity-analytics-comprehensive.spec.ts` | BudgetSectors 1 (CI run) | client-entity-analytics | fixed, 976d2ec14 |
| `entity-details.spec.ts` | GetExecutionLineItemsAnalytics, MapPopulation (CI run); map grouped-series 10 | client-entity-analytics | GraphQL fixed, 64ce7e11; map fixed, e1f142c3 |
| `landing-page.spec.ts` | ElectionEvents, GetEntityMetadata (CI run); map grouped-series 10 | client-entity-analytics | GraphQL fixed, 64ce7e11; map fixed, e1f142c3 |
| `parliament-bills-search.spec.ts`, `parliament-speeches.spec.ts` | ParliamentGroups, ParliamentDataFreshness (CI run) | client-entity-analytics | fixed, 64ce7e11 |
| `statistics-hub.spec.ts`, `statistics-dataset-explorer.spec.ts` | StatisticsDatasetTier0, StatisticsTerritoryHub (CI run) and the reads they lead to | client-entity-analytics | fixed, 64ce7e11 |
| `cookie-consent.spec.ts` | map grouped-series 18 | client-entity-analytics | fixed, e1f142c3 |
| `entity-exploration.spec.ts` | map grouped-series 4, MapPopulation 2 | client-entity-analytics | fixed, e1f142c3 |
| `development-surface.spec.ts` | map grouped-series 1 | client-entity-analytics | fixed, e1f142c3 |
| `companies-profile.spec.ts` | CompanyAnalysisRelease 7, ProcurementCutoff 7, ProcurementDaRelease 7 | client-companies | fixed, 59820e871 (on dev in 9cdd0b55d) |
| `procurement-analytics.spec.ts` | AnalyticsFigures 26, ProcurementDaRelease 16, AnalyticsSeries 13, AnalyticsConcentration 9, AnalyticsRanking 8, AnalyticsRecords 5, ProcurementHomeContracts 2 | procurement-da-client | fixed: on the ssr-api store with its server reads (2026-11-28, below) |
| `public-enterprise-page.spec.ts` | ProcurementBuyerDirectCategories 8, ProcurementDaRelease 4 | procurement-da-client | fixed: on the ssr-api store (2026-11-28, below); two tests still skip on a partial buyer read, see there |
| `national-budget-home.spec.ts` | BudgetApprovedRecords 40, BudgetExecutionObservations 3, BudgetNationalExecutionSeries 3, AggregatedLineItems 2, EntityAnalytics 2, BudgetApprovedTotals 1 | client-dev-polish | open |
| `national-budget-analytics.spec.ts` | BudgetApprovedTotals 5, BudgetApprovedRecords 4, BudgetExecutionObservations 3, BudgetApprovedSeries 1 | client-dev-polish | open |
| `legislation-act.spec.ts` (new on dev after 11-25) | LegalDocumentOutline 5, the act text's REST render read 5 (full run, 2026-11-27) | client-legislation | recorded, a95a702f3 (the outline through ssr-api, the render reads from `tests/fixtures/legislation-act-flow`) |

How the fixtures are made: the ones recorded for TEST-001 are the dev API's own answers (2026-11-25) to the app's own query text,
with the variables the test sends. Where an answer is large it is cut by whole records: a population map to one UAT's cell, a
locality hub to four of its datasets. Two are reused from older fixtures rather than recorded:
- `entity-analytics-comprehensive-flow/budget-sectors.json`, the budget-explorer flow's five sectors;
- `landing-page-flow/entity-metadata.json`, the entity details flow's.

`tests/utils/map-mocks.ts` answers the map's grouped-series read from two recordings (the landing's and the entity page's). It
matches the request's granularity and, series by series, its id and filter, so another year needs a new recording.

## The API guard (browser side)

Held back, so not on dev (see the note at the end of this section). As written in c440eb3ba:

`tests/utils/api-guard.ts`, an auto fixture: `integration-base` builds on it, and the six specs that import Playwright directly import
it instead (`charts-page`, `cookie-consent`, `ins-native-entity`, `ins-native-saved-chart`, `statistics-comparisons`,
`statistics-ins-native-outcomes`).
- It is a browser-context route, registered first. It matches anything to the browser's API origin (`VITE_API_URL`, or
  `API_URL`) and the GraphQL paths `/api/v1/graphql` (the app's own proxy included) and `/graphql` on any origin. Page navigations
  pass. Context routes run after every page route, so it sees only what no mock answered. `INTERNAL_API_URL` is the server's,
  not the browser's, so the guard does not watch it.
- Under `CI` in mock mode it aborts the request and fails the test, naming each request. It checks after closing the test's
  pages, so a read the page starts as the test ends counts too. Locally it prints `[api-guard] no mock: …` with the spec and
  test, and lets the request through.

**A new spec imports `test` and `expect` from `../utils/integration-base`.** Once the guard is back, a spec that must not
have `integration-base`'s stored consent imports them from `../utils/api-guard`. The guard goes in last, after a CI-style
run with zero catches.

**Held back (2026-11-27).** The whole suite was run as CI runs it (both steps, one worker, no retries) on ce20f3126, with dev
54a1bf845 merged. The guard caught 101 browser reads in three specs and failed their 20 tests, and no others:
- `legislation-act.spec.ts` (client-legislation): 4 tests. Its outline and render reads are recorded in a95a702f3; the
  guard comes back for it after that lands.
- `procurement-analytics.spec.ts` (procurement-da-client): 12 tests;
- `public-enterprise-page.spec.ts` (procurement-da-client): 4 tests.

The guard (c440eb3ba) was reverted in d70dda656, so the shared hydration wait (TEST-003) and the server recordings landed
without it (on dev in c07941c31, 2026-11-27). Reverting d70dda656 brings the guard back, once those specs mock their reads
and a CI-style run catches none.

**Back (2026-11-29).** The three specs answer every browser read now: legislation-act from its recordings (a95a702f3), and both
procurement specs from theirs, with PROC-002 and PROC-003 fixed (6b62017ee, live on Chronos dev at 63c70d73c). d70dda656 is
reverted on `test/api-guard-back-20261128`, from dev 5c2a6c5c3. Every integration spec builds on a guarded base
(`integration-base`, `ssr-api/test` or `api-guard`). The whole suite, run as CI runs it, with the guard failing a test under
`CI`, one worker and no retries:
- step 1 (all but the statistics specs, dev API): 357 passed, 12 skipped, none failed;
- step 2 (the statistics specs, unreachable API): 59 passed;
- the guard caught 0 browser requests (no `[api-guard] no mock` line).
Root pushed it with client-dev-polish's harness fix (085d998bb): client dev b20d560e2, 2026-11-29. Dev's CI run on it,
46238068302, passed every job, Deploy Dev included. Its four integration shards printed no `[api-guard]` line, with no retry
and no flaky test (step 1: 360 passed; step 2: 59 passed). Closure criterion 1 is met (2026-11-29).

What the guard does not see (Codex, review of the return): a spec on the ssr-api harness (`tests/utils/ssr-api/test.ts`) answers
every browser GraphQL read with its own page route, which runs before the guard's context route. In CI's mode (passthrough),
a read with no recording is forwarded once to the dev API, and the harness's check then fails the test at teardown ("reads not
answered from a fixture"). Such a test still fails, but that one read reaches the network. Closing that gap is the harness's
change (client-dev-polish): answer a browser miss with the missing-fixture error, as strict mode does. Done in
client-dev-polish's 085d998bb (`tests/utils/ssr-api/source.mjs`; a browser miss is never forwarded), on dev when root pushes it.

## Server reads (measured 2026-11-25)

CI's first integration step was run with the server render's API (`INTERNAL_API_URL`, which the server prefers and the app's
`/api/v1/graphql` proxy also uses) pointed at `127.0.0.1:65534`, the browser's left on the dev API, two workers, no retries.
- 47 tests failed, in 10 specs; 273 passed, 10 were skipped and 11 did not run.
- The failing tests assert what the server rendered, or wait for a page whose server read failed.

| Spec | Failed |
|---|---:|
| `national-budget-analytics.spec.ts` | 11 |
| `national-budget-home.spec.ts` | 7 |
| `companies-profile.spec.ts` | 6 |
| `entity-details.spec.ts` | 6 |
| `justice.spec.ts` | 5 |
| `procurement-analytics.spec.ts` | 3 |
| `procurement-procedure.spec.ts` | 3 |
| `public-enterprise-page.spec.ts` | 3 |
| `entity-exploration.spec.ts` | 2 |
| `buget-routing.spec.ts` | 1 |

### Fix: the ssr-api fixture origin (client-dev-polish)

The one server-side harness for TEST-001 (root, 2026-11-25), designed and built by client-dev-polish:
- `tests/utils/ssr-api/server.mjs`, a local origin started as a second Playwright `webServer`. The app server's `INTERNAL_API_URL`
  points at it, unless the environment sets one (the statistics step keeps `127.0.0.1:65534`).
- It answers recorded operations, keyed by operation and a hash of the variables.
- Anything unrecorded passes through to `VITE_API_URL`, logged `[ssr-api] passthrough <op>`. It is strict (no passthrough) for the
  national budget's specs first, then for each spec as its recordings land.

Once it exists, client-entity-analytics runs it strict over the whole suite and lists every server read by spec, here.

Why a fixture origin, rather than marking the server-render tests as live-dependent:
- The 47 tests are the server-render tests of the pages readers reach first.
- The national budget's shared server cache makes the server's read the main one.
- Marking them would leave the hole exactly where it matters.

Limit: one server serves every test, so a server render's answer cannot vary per test (it cannot today either).

**Built (client-dev-polish, c50ebe292):** the national budget's two specs run on it (`tests/utils/ssr-api/test.ts`). Their reads are
recorded in `tests/fixtures/ssr-api/*.json.gz`; national budget reads never pass through. After each test, a check fails on any read not answered from a recording: every browser read and every national budget read
since the previous test's check ended (a read that lands as a page closes is the next test's), and, with one worker (CI), every
other server read made during the test (from 25 November 2026, when client-entity-analytics moved specs onto it and found their
own server reads passing through unchecked). With more workers the app server's reads can't be told apart by test, so only the
first kind is checked. `SSR_API_MODE=strict`
forwards nothing; `SSR_API_MODE=record` saves. Every read prints `[ssr-api] <fixture|passthrough|missing|recorded|failed>
<operation>-<hash> <server|browser>`, and a missing read also prints its variables.

**A timing-dependent read to watch:** in one replay of the two specs (25 November 2026, before the chained check), the browser of
`national-budget-analytics.spec.ts` › „the controls write the address" › „a change of question keeps the site's own keys" asked
`BudgetExecutionObservations-a2e41d9bed50` with no recording, and the test passed, its check having run before the read landed. It
did not recur in two record runs or two full runs. Its variables weren't logged then (the log line came after); if it recurs, the
check now fails that test or the next one, and the log names the variables, to record it.

2026-11-26, local only: in a full run on e15dcd069 (CI env, one worker), `chart-builder-comprehensive.spec.ts` :81 („1.2 Config dialog
opens automatically") and :581 („10.3 Tablet viewport works correctly") each timed out once at 20 s waiting for the config-ready
marker (:66), then passed on retry in 2 s. CI on the same code (45776216309, 9189c1252) retried neither, nor did 45768571410. If they
retry in CI, they become their own TEST issue (a config-ready marker timeout under load), with both runs' evidence.

**Ownership:** ssr-api (server reads) is client-dev-polish's; the API guard (browser reads) is client-entity-analytics'.

### Server reads by spec, ssr-api strict (2026-11-25)

The whole suite in both CI steps on f172acba5 (dev fa8813c5f merged), one worker, no retries, `SSR_API_MODE=strict`.
Each `[ssr-api]` line is given to the test result printed after it.

- **Server reads with no recording: 288, in 11 specs.** From recordings: 55 server and 24 browser reads, all the national
  budget's. None failed.
- **Step 1:** 26 tests failed, 293 passed, 14 skipped, 11 did not run. **Step 2** (statistics, server API unreachable by design):
  59 passed.

| Spec | Server reads with no recording | Tests failed in strict | With | State |
|---|---|---:|---|---|
| `entity-analytics-comprehensive.spec.ts` | EntityAnalytics 62 | 0 | client-entity-analytics | on dev, 0710bfb58 (in c07941c31) |
| `public-enterprise-page.spec.ts` | ProcurementDaRelease 10; CompanyProfile, ProcurementBuyerCategories, -Figures, -Frameworks, -Identity, -Keys, ProcurementCutoff, PublicEnterpriseProfile 5 each | 3 | procurement-da-client | open |
| `procurement-analytics.spec.ts` | ProcurementDaRelease 13; AnalyticsCpvDivisions, ProcurementCutoff, ProcurementGeographyOptions 11 each; ProcurementHomeCategories, -Contracts, -National 1 each | 2 | procurement-da-client | open |
| `entity-analytics.spec.ts` | EntityAnalytics 42 | 1 | client-entity-analytics | on dev, 0710bfb58 (in c07941c31) |
| `public-institutions.spec.ts` | EntityAnalytics 14, GetExecutionLineItemsAnalytics 14 | 0 | client-entity-analytics | on dev, ca1a1b75c (in c07941c31) |
| `justice.spec.ts` | JusticeAnalysisCaseload 12, JudicialCourtPage 3, JudicialCasePage 2, JudicialCaseExists 1 | 5 | client-entity-analytics | on dev, 39a8f0f25 (in c07941c31) |
| `companies-profile.spec.ts` | CompanyProfile 6, ProcurementDaRelease 6 | 6 | client-companies | recorded, f6e556f6a |
| `entity-details.spec.ts` | GetEntityMetadata 12 | 6 | client-entity-analytics | on dev, 08cc11803 (in c07941c31) |
| `entity-exploration.spec.ts` | GetEntityMetadata 8 | 2 | client-entity-analytics | on dev, 08cc11803 (in c07941c31) |
| `buget-routing.spec.ts` | GetEntityLineItems 4, GetEntityMetadata 2 | 1 | client-entity-analytics | on dev, 050883290 (in c07941c31) |
| `landing-page.spec.ts` | ElectionEvents 1 | 0 | client-entity-analytics | on dev, 9058876f3 (in c07941c31) |

Two cautions on reading this run:
- A spec with no failures here still reads the live API in CI's default (passthrough) mode. Its page fell back to the browser's
  mocked read when the server read failed.
- In strict mode the guard also caught 200 browser requests, but most of them are this fallback (justice, procurement, the
  public enterprise page read again in the browser when their server render failed). The browser list that counts is the one from
  the default mode, above.

Fix per spec: record its server reads (`SSR_API_MODE=record`, a run of that spec) and move it onto `tests/utils/ssr-api/test.ts`,
by the owner in the table (root, 2026-11-25). With one worker, as CI runs, the move makes the spec's server reads strict too
(client-dev-polish, db855b3af). The recorded specs landed with the shared hydration wait (TEST-003), without the guard (held
back, above), on dev in c07941c31 (CI run 46027690433 green). Each was proven with a record run, then a strict run of its
specs: all served, 0 missing.

**Strict again (2026-11-27).** The same run on ce20f3126 (dev 54a1bf845 merged; the guard printing, not failing):
- Server reads with no recording: 115, all in four specs.
- Every recorded spec, and the national budget's two, got every server read from a recording, and none failed.
- Step 1: 17 tests failed, 323 passed, 12 skipped. Step 2: 59 passed.

| Spec | Server reads with no recording | Tests failed in strict | With |
|---|---|---:|---|
| `public-enterprise-page.spec.ts` | ProcurementDaRelease 10; CompanyProfile, ProcurementBuyerCategories, -Figures, -Frameworks, -Identity, -Keys, ProcurementCutoff, PublicEnterpriseProfile 5 each | 5 | procurement-da-client |
| `procurement-analytics.spec.ts` | ProcurementDaRelease 13; AnalyticsCpvDivisions, ProcurementCutoff, ProcurementGeographyOptions 11 each; ProcurementHomeCategories, -Contracts, -National 1 each | 2 | procurement-da-client |
| `companies-profile.spec.ts` | CompanyProfile 6, ProcurementDaRelease 6 | 6 | client-companies: recorded, f6e556f6a |
| `legislation-act.spec.ts` | LegalActDetail 4 | 4 | client-legislation: recorded, a95a702f3 |

**Procurement specs recorded (2026-11-28, procurement-da-client).** `procurement-analytics.spec.ts` and
`public-enterprise-page.spec.ts` run on `tests/utils/ssr-api/test.ts`. Every read, the server render's and the browser's, answers
from `tests/fixtures/ssr-api`: 102 recordings made with `SSR_API_MODE=record` from the dev API in one snapshot (analysis build
1795692846658728), so the browser asks with the build the server read. Their earlier browser fixtures, keyed on a build that
moved, are removed. Strict, one worker, each test twice: 32 passed, 6 skipped, 0 missing (265 server reads, 168 browser reads
from recordings). Notes:
- **Removed first:** the front door's legacy `ProcurementHomeContracts`. The API answers it with the legacy-off error, and the
  store records no error answer (PROC-KB0Z step 4, landed just before).
- **Mocked, not recorded:** the place-search test's 5 reads by supplier geography. The API refuses them (`INVALID_INPUT`,
  `supplierSiruta`), so they answer from the API's recorded refusals through `mockApi`
  (`tests/fixtures/procurement-analytics-flow`). The filter itself goes with PROC-002.
- **Waited for:** the two filter-sheet tests end on a change of question. They now wait until no GraphQL read is in flight;
  `networkidle` returned at once and closed the page before those reads answered.

**Re-recorded (2026-11-28, evening, procurement-da-client).** The dev API began serving the contract grain from the money build at
14:57Z (buyer award stats, the cutoff's `nationalAwardMonths`). That moved the shared `ProcurementCutoff` recording and its build,
which the analytics reads carry, and made the public enterprise page's server render whole. Its buyer (789401) now has direct
purchases in the window, so the browser reads `ProcurementBuyerDirectCategories`. That read is by design: the owner ruled on
23 November that it is never read on the server.
- `public-enterprise-page.spec.ts`: "the browser reads nothing" now allows that one read, at most once, beside the status check.
  Client dev CI 46157269782 saw it twice: a mock miss fell through to the network, failed, and the app retried once.
- Both procurement specs were re-recorded in one snapshot. The public enterprise page's links and AMEPIP tests had skipped on a
  partial render (the buyer's contract figures abstained, `awards.count` null). They now run, with the buyer's award stats served.
- Strict, every spec on the ssr-api store, one worker, before the next step: 167 passed, 5 skipped, 6 failed, all six in
  `procurement-analytics.spec.ts`. They filter the contract tabs by fields the money build refuses for now (buyer place, title
  words, value range, supplier place), and the recorder keeps no error answer, so those reads have no fixture. A read with no
  fixture fails the test in every mode, CI's passthrough included.
- So those tests are `test.fixme` (PROC-003), except the place search. Its five supplier-place refusals answer from the API's
  recorded refusals through `mockApi`, re-pinned to the new build and window. With that: strict and passthrough, both specs, 13
  passed, 6 skipped (5 fixme), 0 missing, 0 passed through. The guard stays off until PROC-003 is fixed.
- The earlier recordings no spec reads any more (44 analytics reads on the old build, 10 buyer reads on the old window) are
  removed. A read on a wrong window then has nothing to answer it and fails.

**PROC-002 and PROC-003 fixed on the branch (2026-11-28, procurement-da-client, `fix/proc-002-003-20261128`).** The
analytics page now sends no field the API refuses, so the five `test.fixme` tests run again, rewritten for what is served:
- Title words are said unread on the contract tabs.
- The headline ✕ and the sheet tests use the direct tab's county and value range.
- The place search asserts that no firm's place is offered on any tab, then searches the buyer's place on the direct tab.
- A switch to Contracte keeps an unused county in the address, and the notes say it.
- The mocked supplier-place refusals (`tests/fixtures/procurement-analytics-flow`) are removed, since no test reads them.

Notes:
- **Fixture keys:** AnalyticsRanking, AnalyticsConcentration and AnalyticsRecords pass every argument as a variable. Before,
  `dimension`, `basis`, `sort` and `page` were inlined in the document, which the store's key (operation + variables) doesn't
  see, so two rankings of one scope shared a recording.
- **Waiting:** the place-search test now waits for the new question's ranking before `graphqlSettled`. Nothing is in flight
  the moment the address changes, so the page closed before the browser read the new question.
- **Results:** both procurement specs re-recorded in one snapshot. Strict and passthrough, one worker, no retries: 18 passed,
  1 skipped, 0 missing.
- **Pruned:** 37 analytics recordings on the old keys, which no spec reads.

## Closure criterion

1. A full integration run as CI does it (both steps, one worker, no retries) with zero browser requests caught by the guard, and
   the guard on `dev`, failing a test under `CI`.
   **Met (2026-11-29):** the CI-style run above (one worker, no retries, 357 + 59 passed, 0 caught) and dev's CI run 46238068302 on
   b20d560e2 (0 caught, no retry used).
2. The integration steps' server render reads only the ssr-api origin, strict for every spec (no passthrough), with a run listing zero
   passthrough reads, on `dev`.

## How to find them

```bash
gh api repos/{owner}/{repo}/actions/jobs/<job id>/logs > shard.log   # one per integration shard
node scripts/find-unmocked-graphql-reads.mjs shard-*.log              # the "No mock found" warnings, by spec
grep '\[api-guard\]' run.log                                          # with the guard: every unanswered request, by spec and test
```
