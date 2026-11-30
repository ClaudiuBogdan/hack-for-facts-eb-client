# Hartă: older elections on the Putere switch — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Putere maps every election the API serves by county (22 entries, 2000–2025), picked by kind then year, with presidential candidates as a picker of their own.

**Architecture:** One key list (`ELECTIONS_MAP_BALLOTS`) in the light search module drives the URL, the chips and the reads. Party elections keep `MapCounties` (lines); presidential rounds get a `PresidentMap` (candidates by in-memory identity, ordered by votes over the counties). `fetchMapCounties` branches by kind: Chamber and county councils by aliased county contests, European and local councils by county scopes, presidential by county scopes in the national contest.

**Tech Stack:** TanStack Router search params, TanStack Query, Lingui, Zod, Radix ToggleGroup (`src/components/ui/toggle-group.tsx`), Vitest, Playwright with ssr-api fixtures.

**Spec:** `docs/superpowers/specs/2026-11-30-elections-harta-history-design.md`

## Global Constraints

- Missing ≠ zero: a county the read does not serve is dashed „nu e în date"; served without the party's list is „fără listă".
- Presidential names: party's candidate by `lineLabel(line)`, independent by ballot label, browser read only; no name in a URL, in the server HTML, or in a fixture (recorder keeps `~independent`).
- Annulled round `p2024a`: chip and map title say „tur anulat".
- Every search key returned (root `.passthrough()` merge trap): `candidat` is `undefined` outside Hartă.
- `src/schemas/elections-search.ts` stays light (route-tree weight test); `party-map.ts` imports the key list from it.
- All UI text through Lingui; English filled in both catalogues (extract with `po_tool.py BASE=HEAD`, restore `admin.po`/`pnrr.po`).
- API: one request per election, never fanned out; ≤ 50 aliases per request (42 is fine).

## Review Focus

1. A shared `?alegere=p2025a&candidat=7` link when the round has fewer candidates → the most voted is drawn, and a note says the address's place was not found (test in Task 4).
2. Two independents in one round (2025 t1 has four) → each its own picker entry and map, never merged into one „independent" line (test in Task 2).
3. Switching election keeps `partid` but drops `candidat` (a place in one round is another person in the next) (test in Task 3).
4. A county-council year with counties not served (2004: CT, IS) → dashed, listed „nu e în date", and the notes count them (test in Task 2 via `hartaNotes`).
5. Bucharest on the county-council maps reads the General Council (`uat:179132`) under `B` (test in Task 2).

---

### Task 1: Keys, kinds and the address

**Files:**
- Modify: `src/schemas/elections-search.ts` (map keys, `candidat`)
- Modify: `src/features/elections/analytics/lib/party-map.ts` (occurrences, labels, kinds; drop the duplicate `MAP_BALLOTS`)
- Modify: `src/features/elections/analytics/lib/lines.ts` (ballot names)
- Test: `src/schemas/elections-search.test.ts`, `src/features/elections/analytics/lib/party-map.test.ts`, `src/features/elections/analytics/lib/lines.test.ts`

**Interfaces:**
- Produces: `ELECTIONS_MAP_BALLOTS = ['c2024','c2020','c2012','eu2024','eu2019','eu2014','eu2009','eu2007','cj2024','cj2020','cj2016','cj2012','cj2004','lc2024','p2025b','p2025a','p2024a','p2019b','p2019a','p2014b','p2014a','p2000b']`; `ElectionsAnalyticsSearch.candidat: number | undefined` (integer 1–40, Hartă only); `type MapKind = 'c' | 'eu' | 'cj' | 'lc' | 'p'`; `MAP_KINDS: readonly MapKind[]` in that order; `mapKindOf(ballot): MapKind`; `ballotsOfKind(kind): readonly MapBallot[]` (newest first); `isPresidentBallot(ballot): ballot is PresidentBallot`; `isCountyCouncilBallot(ballot): ballot is CountyCouncilBallot`; `mapKindLabel(kind): string`; `mapBallotChip(ballot): string` (year, presidential „2025 · t2", „2024 · t1 · tur anulat"); `mapBallotLabel` extended („Consilii județene 2016", „Președinte 2025, turul 2", „Președinte 2024, turul 1 (anulat)"). `MapBallot` = the list's members (`c2020` included now, so `MapBallot` = `ElectionsMapBallotKey`).
- Occurrences: `cj2004 ro:local:2004:2004-06-06`, `cj2012 ro:local:2012:2012-06-10`, `cj2016 ro:local:2016:2016-06-05`, `cj2020 ro:local:2020:2020-09-27`, `cj2024 ro:local:2024:2024-06-09`, `p2000b ro:presidential:2000:2000-12-10`, `p2014a …2014:2014-11-02`, `p2014b …2014:2014-11-16`, `p2019a …2019:2019-11-10`, `p2019b …2019:2019-11-24`, `p2024a …2024:2024-11-24`, `p2025a …2025:2025-05-04`, `p2025b …2025:2025-05-18`.

- [ ] **Step 1: Failing tests**
  - `parseElectionsAnalyticsSearch({tip:'harta', alegere:'cj2016', candidat:'3'})` → `{alegere:'cj2016', candidat:3}`; `candidat:'0'|'x'|'41'|'2.5'` → `undefined`; `tip:'partide', candidat:'3'` → `candidat: undefined`; every result has the `candidat` key.
  - `ballotsOfKind('cj')` → `['cj2024','cj2020','cj2016','cj2012','cj2004']`; `mapKindOf('p2000b')` → `'p'`; every `ELECTIONS_MAP_BALLOTS` key has an occurrence and one kind.
  - `lineOfCompetitor({kind:'list', label:'PARTIDUL PRO ROMÂNIA'})` → `'pro'`; `'ALIANȚA PENTRU UNIREA ROMÂNILOR'` → `'aur'`; `'PARTIDUL ALIANȚA LIBERALILOR ȘI DEMOCRAȚILOR - ALDE'` → `'alde'`; `'PARTIDUL UMANIST DIN ROMANIA (SOCIAL LIBERAL)'` → `'pur'`; `'ALIANTA ELECTORALA PSD+ALDE DOLJ'` → `'other'`.
- [ ] **Step 2:** `npx vitest run src/schemas/elections-search.test.ts src/features/elections/analytics/lib` → FAIL.
- [ ] **Step 3:** Implement. New line `pur` in `FAMILIES` (empty keys), `ELECTIONS_MAP_PARTIES`, `lineLabel` („PUR"), style (pick an unused swatch from `lineStyle`'s palette). Party colours unchanged for others.
- [ ] **Step 4:** Same command → PASS; `yarn typecheck` passes (Hartă still compiles: `c2020` now in the list). `lines.ts` is shared: also run the Partide, place and front-door unit tests (`npx vitest run src/features/elections`).

### Task 2: Reads — county councils and presidential rounds

**Files:**
- Modify: `src/features/elections/analytics/api/elections-analytics-api.ts` (`fetchMapCounties`, new `countyCouncilCountiesQuery`, `PRESIDENT_COUNTIES_QUERY`)
- Modify: `src/features/elections/analytics/lib/party-map.ts` (`PresidentMap`, `presidentMapOf`, `countyCouncilCountiesOf`)
- Modify: `src/schemas/elections-results.ts` (response schemas for the two reads; reuse `MAP_TALLY` fields)
- Modify: `src/features/elections/analytics/lib/harta-notes.ts` (optional `president?: PresidentMap` figure; facts for county councils and presidential)
- Test: `src/features/elections/analytics/api/elections-analytics-api.test.ts`, `src/features/elections/analytics/lib/party-map.test.ts`, `src/features/elections/analytics/lib/harta-notes.test.ts`

**Interfaces:**
- Consumes: Task 1 keys and kinds.
- Produces:
  - `type PresidentCandidate = { readonly label: string; readonly line: Line; readonly votes: number }` (votes summed over the counties read).
  - `type PresidentMap = { readonly kind: 'president'; readonly ballot: PresidentBallot; readonly candidates: readonly PresidentCandidate[] /* by national votes, then label */; readonly counties: readonly { readonly code: string; readonly votes: readonly (number | null)[] /* aligned to candidates; null = no row */; readonly whole: number; readonly verified: boolean }[] }`.
  - Party path untouched: `fetchMapCounties(ballot: PartyBallot)` / `useMapCounties` keep returning `MapCounties` (county councils added there). Presidential is its own read: `fetchPresidentMap(ballot: PresidentBallot, signal): Promise<PresidentMap>`, `usePresidentMap(ballot | undefined)`; `type PartyBallot = Exclude<MapBallot, PresidentBallot>`.
  - `presidentShare(county, index): number | null`.
  - Candidate identity inside `presidentMapOf` only: `${kind}|${actorKey ?? ''}|${label}`. Order: **national votes** (owner: „national place"; 2025 t1 places 2–3 differ by county sum because of votes abroad), read in the same request as alias `n` (`electionResult(scopeKey:"national", contestKey:"<occ>:president:national")`); a candidate missing nationally goes after, by county sum. Label: export `candidateLabel(competitor)` from `lib/president.ts` (the front door's rule: independent or `other`/`ind` line → ballot label, else `lineLabel`), so „Alianța Creștin-Liberală…" 2014 and „România, Înainte!" 2025 keep their ballot names.
  - Shares stay computed (votes / Σ vote rows): probe 30 Nov found them equal to the API's `share.percent` in every county (county councils 2004–2024, presidential 2000/2014/2025).
  - County councils: aliases `c_<code>` for the 41 counties (`office:"county_council"`, contest `<occ>:county_council:county:<code>`) plus `c_B` (`office:"general_council"`, scope `uat:179132`, contest `<occ>:general_council:uat:179132`); operation `ElectionsCountyCouncilCounties`. Presidential: `electionResultScopes(office:"president", scopeType: county, contestKey: "<occ>:president:national")`, operation `ElectionsPresidentCounties`, same wholeness check as the European read.

- [ ] **Step 1: Failing tests**
  - `fetchMapCounties('cj2016')` with a mocked response: 42 aliases asked (query text contains `c_B: electionResult(` with `general_council` and `uat:179132`); returns `MapCounties` with `ballot:'cj2016'`, a county with no vote rows left out; a missing alias throws `/left out a county/`.
  - `presidentMapOf` with two independents (labels „A", „B") and one party row: three candidates, the two independents separate, ordered by summed votes; a county with no row for a candidate has `null` at its index.
  - `fetchMapCounties('p2025a')` asks operation `ElectionsPresidentCounties` with `contestKey 'ro:presidential:2025:2025-05-04:president:national'`.
  - `presidentMapOf` orders by the national alias even when the county sums disagree (fixture: county sums B > C, national C > B → C second).
  - `hartaNotes({maps:[{ballot:'cj2004', counties: 40 counties}]})` alerts „Consilii județene 2004: 2 județe nu sunt în date; pe hartă sunt punctate."
- [ ] **Step 2:** vitest on those files → FAIL.
- [ ] **Step 3:** Implement. Facts to add in `hartaNotes`: county councils („Consiliile județene: listele legate de partide după numele de pe buletin; o alianță județeană (de pildă „PSD+ALDE Dolj") rămâne la „Alte partide", iar partidul ei apare „fără listă" în acel județ. Bucureștiul: Consiliul General."); presidential („Președinte: candidatul unui partid apare cu numele scurt al partidului, un independent cu numele de pe buletin; ordinea, după voturile din județe. Pe județe sunt doar turul 2 din 2000 și turele din 2014–2025.").
- [ ] **Step 4:** PASS; `yarn typecheck`.

### Task 3: The kind-then-year picker

**Files:**
- Create: `src/features/elections/analytics/components/harta-ballot-picker.tsx`
- Modify: `src/features/elections/analytics/components/harta-view.tsx` (Putere uses it), `src/features/elections/analytics/components/elections-analytics-page.tsx` (`MapChoice.candidat`, `onChoice`)
- Test: `src/features/elections/analytics/components/harta-ballot-picker.test.tsx`

**Interfaces:**
- Consumes: Task 1 `MAP_KINDS`, `ballotsOfKind`, `mapKindOf`, `mapKindLabel`, `mapBallotChip`.
- Produces: `HartaBallotPicker({ ballot: MapBallot, onBallot: (ballot: MapBallot) => void })`: two single-choice `ToggleGroup`s labelled „Alegerea" and „Anul"; a kind opens `ballotsOfKind(kind)[0]`; an empty value (Radix deselect) is ignored. `MapChoice = { alegere, partid, candidat }`; choosing a ballot sends `{ alegere, partid, candidat: undefined }`.

- [ ] **Step 1: Failing tests** (Testing Library): clicking „Consilii județene" calls `onBallot('cj2024')`; with `ballot='p2024a'` the year group shows „2024 · t1 · tur anulat" pressed; clicking the pressed chip again does not call `onBallot`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement; Putere drops the `<select>` for the election, keeps the party `Picker`. **Step 4:** PASS.

### Task 4: Presidential Putere

**Files:**
- Modify: `src/features/elections/analytics/components/harta-view.tsx` (a `PresidentPutere` branch inside `Putere`)
- Modify: `src/features/elections/analytics/components/elections-analytics-page.tsx` (pass `candidat`; `hartaNotes` gets `president?: PresidentMap` from `usePresidentMap`, for its unverified/missing-county alerts)
- Test: `src/features/elections/analytics/lib/party-map.test.ts` (`candidateOf`)

**Interfaces:**
- Consumes: Task 2 `PresidentMap`, `presidentShare`; Task 3 `MapChoice.candidat`.
- Produces: `candidateOf(map: PresidentMap, candidat: number | undefined): { readonly index: number; readonly swapped: boolean }` (index 0 when `candidat` is undefined or beyond the list; `swapped` true only when the address named a place not in the round).

- [ ] **Step 1: Failing test**: `candidateOf(map3, 7)` → `{ index: 0, swapped: true }`; `candidateOf(map3, 2)` → `{ index: 1, swapped: false }`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement: picker „Candidatul" (labels from `candidates`, value = place 1-based → `candidat`); same `CountyShapesMap`, `MapLegend`, `MapTable` as parties, share = `presidentShare`, „fără candidat" never needed (every candidate runs nationwide) but a null row reads „nu e în date"; swapped → note „Locul {n} nu există în acest tur; harta arată primul la voturi."; `p2024a` title adds „(tur anulat)"; with a county chosen, the localities note as today. **Step 4:** PASS.

### Task 5: Integration, docs, catalogues

**Files:**
- Modify: `tests/integration/elections-analytics.spec.ts`; new fixtures under `tests/fixtures/ssr-api/` (`ElectionsCountyCouncilCounties-*`, `ElectionsPresidentCounties-*`)
- Modify: `docs/design/elections/pages.md` (Hartă scope row: the 22 elections, kind-then-year, presidential naming, my calls), `src/locales/{en,ro}/messages.po`

- [ ] **Step 1:** Spec cases: `?tip=harta&alegere=cj2016` draws 42 county paths and `CJ` title matches `/^Cluj: PSD \d+,\d\s%$/`; `?tip=harta&alegere=p2025b` draws 42 paths, the „Candidatul" picker has 2 options, and the server HTML (`page.request.get`) matches no `NAMES` regex and no `~independent`; clicking kind „Președinte" lands on `alegere=p2025b` with no `candidat`; `page.request.get('?tip=harta&alegere=p2025a&candidat=2', {maxRedirects:0})` answers 200 (no 307 re-encoding). Keep the presidential case on `p2025b` (replay redacts every independent to one label).
- [ ] **Step 1b:** Pre-push note names Hartă as a second browser-only surface naming independent candidates (owner-approved 30 Nov), for root's `privacy.md`.
- [ ] **Step 2:** Record fixtures (`MODE=record` integration script on the spec, under the heavy lock); `git status tests/fixtures` shows only the two new operations' files (restore any re-recorded existing fixture from HEAD); scratchpad `check-fixtures.py` finds no names.
- [ ] **Step 3:** Extract catalogues (`po_tool.py BASE=HEAD`), fill English for each new id, restore `admin.po`/`pnrr.po`.
- [ ] **Step 4:** Gates under `flock -x /home/sysadmin/projects/agent-sessions/client-heavy.lock`: `yarn run check`; `npx vitest run src/features/elections src/schemas src/routes`; integration `elections-analytics`, `elections-front-door`, `elections-place`.
- [ ] **Step 5:** Sol review (gpt-6.2-sol, xhigh, read-only, no web), fix, owner's word, commits (`feat(elections): Add older years to the Hartă map`, `chore(i18n): Add the Hartă history texts`), pre-push note to root.
