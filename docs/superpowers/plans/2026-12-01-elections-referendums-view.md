# Referendumuri view — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A sixth analysis view, `tip=referendum`, with Rezultate, Hartă and Prezență for the ten national referendum questions (1991–2019).

**Architecture:** A new key list and fold module (`lib/referendums.ts`) beside the other views' libs; one aliased browser read for the ten questions' national results and wording, one read per chosen question for its counties; validity from the events list the page already reads. The view plugs into the page through the same registries as the other five (search schema, `analytics-views.ts`, the page's switches, notes).

**Tech Stack:** TanStack Router/Query, Lingui, Zod, Vitest, Playwright with ssr-api fixtures.

**Spec:** `docs/superpowers/specs/2026-12-01-elections-referendums-view-design.md`

## Global Constraints

- Missing ≠ zero; no rate where the API serves none (national: never; counties: 2003, 2007 ×2, 2012, 2018 only); counts with the numbered base notes (`countsNotesOf`, `CountsNotes`, `NoteMarks`).
- Validity only as served (`referendumValidity` on the occurrence): „valid, cu efect obligatoriu" / „valid, consultativ" / „nevalid: cvorum neatins"; a status mark with plain text, no tinted pill. Nothing computed from counts.
- Shares are the API's (`share.percent`), never recomputed.
- Every search key returned; `referendum` kept only on `tip=referendum`; the view bar, the front door's `analyticsSearch` and the head's bare-key list write it.
- Lingui for every string, English filled; `po_tool.py` own ids only; admin.po/pnrr.po restored.
- Reads: one request for the ten questions (≤ 50 aliases), one per chosen question's counties; browser only.

## Review Focus

1. A day with two questions (2009, 2019) shows both under one date and one validity mark (Task 2 fold test).
2. 1991: no registered count, no counties → national voted only, no Hartă/Prezență chip, a note says so (Task 2).
3. An invalid day (2007 Nov, 2012, 2018) keeps its yes/no bar with the „nevalid: cvorum neatins" mark beside it (Task 3 page test).
4. A day with county counts but no rates (2009, 2019) draws the counts table, never a rate map (Task 3 page test).
5. Leaving the view drops `referendum` from the address; the bare page stays indexable (Task 1 search test, Task 3 bar test).

---

### Task 1: Keys and the address

**Files:** Modify `src/schemas/elections-search.ts`, `src/routes/alegeri/analize.tsx` (bare keys + `candidat`, `referendum`), `src/features/elections/front-door/lib/front-door.ts`; tests `src/schemas/elections-search.test.ts`, `src/routes/alegeri/-analize.test.tsx`, `front-door.test.ts`.

**Interfaces — produces:** `ELECTIONS_ANALYTICS_VIEWS.referendum = ['rezultate', 'harta', 'prezenta']`; `ELECTIONS_ANALYTICS_VIEW_ORDER` ends `…, 'curse', 'referendum'`; `ELECTIONS_REFERENDUMS = ['r2019a','r2019b','r2018','r2012','r2009a','r2009b','r2007b','r2007a','r2003','r1991'] as const`; `ElectionsReferendumKey`; `ElectionsAnalyticsSearch.referendum: ElectionsReferendumKey | undefined` (only on `tip=referendum`).

- [ ] Failing tests: `parse({tip:'referendum', referendum:'r2018'})` → `referendum:'r2018'`; `parse({tip:'harta', referendum:'r2018'}).referendum` undefined and the key present; `dupa:'harta'` valid on `tip=referendum`; `analyticsSearch()({})` includes `referendum: undefined`; the route head with only `tip=referendum` is noindex, bare is indexed.
- [ ] Implement; run `npx vitest run src/schemas src/routes/alegeri src/features/elections/front-door` → PASS.

### Task 2: The referendums' data

**Files:** Create `src/features/elections/analytics/lib/referendums.ts` (+ test); modify `src/schemas/elections-results.ts` (response schemas), `api/elections-analytics-api.ts` (`fetchReferendums`, `fetchReferendumCounties`), `hooks/use-elections-analytics.ts` (`useReferendums(enabled)`, `useReferendumCounties(key | undefined)`), `src/features/elections/lib/elections-catalog-keys.ts`; test `elections-analytics-api.test.ts`.

**Interfaces — produces:**
- `REFERENDUM_QUESTIONS: Record<ElectionsReferendumKey, { occurrence: string; question: 'q1' | 'q2'; day: string /* ISO */ }>` — occurrences: r1991 `ro:referendum:1991:1991-12-08`, r2003 `ro:referendum:2003:2003-10-18`, r2007a `ro:referendum:2007:2007-05-19`, r2007b `ro:referendum:2007:2007-11-25:2007-11-25`, r2009a/b `ro:referendum:2009:2009-11-22` q1/q2, r2012 `ro:referendum:2012:2012-07-29`, r2018 `ro:referendum:2018:2018-10-06`, r2019a/b `ro:referendum:2019:2019-05-26` q1/q2. Contest key `<occurrence>:referendum:<q>:national`, office `referendum:<q>`.
- `type ReferendumValidity = 'valid_binding' | 'valid_consultative' | 'quorum_not_met'`.
- `type ReferendumQuestion = { key; wording: string | null; yes: number | null; no: number | null /* API percent, 0–100 */; voted: number | null; registered: number | null; notes: readonly CountsNote[]; verified: boolean }`.
- `type ReferendumDay = { occurrence; day; validity: ReferendumValidity | null; questions: readonly ReferendumQuestion[] }`; `referendumDaysOf(raw, validityOf: (occurrence) => ReferendumValidity | null): readonly ReferendumDay[]` newest first, a day's questions in order.
- `type ReferendumCounty = { code; yes: number | null; rate: number | null /* participation percent, served only */; voted: number | null; registered: number | null; verified: boolean }`; `referendumCountiesOf(raw): { counties: readonly ReferendumCounty[]; notes: readonly CountsNote[]; rated: boolean }`.
- `REFERENDUM_MAP_KEYS` = every key but `r1991` (no counties).
- Reads: `ElectionsReferendums` (aliases `<key>c: electionContest(contestKey) { ballotQuestion }`, `<key>n: electionResult(…national…) { tallies { measure value status share { percent } competitor { kind label } } turnout { measure value status includesDiaspora } }`) and `ElectionsReferendumCounties` (`electionResultScopes(scopeType: county, contestKey)` with tallies, turnout, `participation { percent }`), wholeness check as the European read.
- Yes/no by `competitor.kind === 'ballot_option'` label „Da"/„Nu" (normalised), shares from `share.percent`.

- [ ] Failing tests: fold of a 2019-shaped raw (two questions, one day, `valid_consultative`); 1991 (no registered → `registered:null`, no notes beyond what `countsNotesOf` gives); 2018 counties with rates → `rated:true`; 2009 counties without → `rated:false`, counts kept, `domestic-roll` note; the query text names `ballotQuestion` and `scopeKey: "national"`; a county read not whole throws.
- [ ] Implement; vitest on the lib + api tests → PASS; `yarn typecheck`.

### Task 3: The view

**Files:** Create `components/referendum-view.tsx` (`ReferendumSection({ section, referendum, onReferendum })`), `lib/referendum-notes.ts` (+ test); modify `lib/analytics-views.ts` (`namesOf` case, `HEAD` entry: label „Referendumuri", icon, question „Ce au hotărât românii la referendumuri, 1991–2019"), `components/elections-analytics-page.tsx` (bar `grid-cols-6` from `sm`, phone keeps a scrollable/wrapped row — check at 390 px; `SectionBody`; reads gated by view; notes; no Cifre-cheie band for this view; `sourcesOf('referendum')`; bar link writes `referendum`); tests `elections-analytics-page.test.tsx`, `tests/integration/elections-analytics.spec.ts` (+ fixtures).

**Sections:**
- `rezultate`: days newest first; per question the wording, a two-part bar (Da/Nu, API shares, `ro` percent format), voted/registered counts with `NoteMarks`; the day's validity as a status mark (small shape + text). Missing wording → „Întrebarea nu e în date."
- `harta`: chips of `REFERENDUM_MAP_KEYS` (label: date + „întrebarea 1/2" where a day has two), `CountyShapesMap` of the „Da" share (five navy steps, `MapLegend`, `MapTable`), missing county dashed.
- `prezenta`: same chips; national counts with base notes; counties: a rate map (`CountyShapesMap`, steps from served rates) when `rated`, else a counts table (`MapTable`, voted/registered, `CountsNotes`).
- Notes (`referendumNotes`): alerts for unverified figures and missing counties of the chosen question; facts: the validity is as published, no national rate (base note), 1991 national only, local referendums left out.

- [ ] Failing page tests: the bar lists six views; `tip=referendum` shows three sections with their titles; 2018 block shows „nevalid: cvorum neatins" beside „Da 93,4"; the Prezență section on `r2009a` shows a counts table and no rate map; choosing a chip writes `referendum`.
- [ ] Implement; `npx vitest run src/features/elections` → PASS; `yarn typecheck`.
- [ ] Integration (after the 01:30Z memory window): `?tip=referendum` server 200, three sections, the 2018 mark, the Hartă map draws 42 counties for `r2018`; record fixtures (`ElectionsReferendums`, `ElectionsReferendumCounties`), restore any rewritten existing fixture; catalogues; gates under the lock; Sol; owner's word; commits `feat(elections): Add the referendums view`, `chore(i18n): Add the referendums view's texts`; pre-push note.
