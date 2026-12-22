# Contest page (step 1 of 3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (native, this session). Steps use checkboxes.

**Goal:** `/alegeri/contest/$contestKey` shows its result as words and marks on the first screen, in the approved design.

**Architecture:** The prototype's marks move to `src/features/elections/results/` (a pure model, the marks, the sections), where
the election page (step 2) and the place page (step 3) will use them too. The route, its loader and its head stay. The old
`ElectionResultFigures` stays for the election page until step 2.

**Spec:** `docs/superpowers/specs/2026-12-22-elections-result-pages-design.md`. Prototype: `/development/elections/cursa?v=cursa`.

## Global Constraints

- „a primit cele mai multe voturi"; never „a câștigat", „ales", „președinte" for a vote count.
- „First" only where the result's own `race` is served, not tied, the list of candidates complete, the contest not annulled.
- No computed turnout rate. Missing is said, never 0. Loading, failed (with retry) and „nu e în date" are three states.
- Allocation phases are never summed. `final` where served, else `man_1` and `man_2` apart.
- Every note today's page gives stays: the marker's list, the turnout reasons, the polling interval, the referendum's validity
  and unexplained participants, the 2019 European seat, the edition's final allocation, historical boundaries, zero stations.
- Fixtures name-free. Lingui for every text, ro + en. No arbitrary-value class carrying text.

## Review Focus

- A contest whose event read failed: the page still names the place and the day's key.
- `?loc=` with a place that has no result: the way back to the whole contest stays.
- Two independents, or two lists without a colour, in one race: told apart by name and strength.
- A contest with one candidate (100%), and one with only mandates.
- A phone at 360 px with a four-word commune and a 60-character list name.

---

### Task 1: The model

**Files:** Create `src/features/elections/results/lib/contenders.ts`, `past-days.ts`; tests beside them.

**Interfaces (produces):**
`Paint {fill, swatch, light}` · `Contender {key, name, party?, full?, line, paint, votes, share, seats, awarded, suspect, minority}` ·
`lineFor(competitor): Line` · `contendersOf(result, office): readonly Contender[]` ·
`seatPhasesOf(result): readonly {key: 'final'|'man_1'|'man_2', rows}[]` · `strengths(rows): ReadonlyMap<string, string>` ·
`hundredOf(rows, named): readonly {row: Contender|null, squares}[]` · `firstOf(contest, result): {kind:'first', first, second, gapVotes, gapPoints} | {kind:'tie'} | null` ·
`pastDays(office, siruta): readonly (readonly string[])[]` (one list a year, newest year first, each latest day first)

- [ ] Tests first: order by votes; a candidate with the short party name; an independent by the ballot name; a suspect row; a single seat marks `awarded`; phases with and without `final`; 100 squares always add up; `firstOf` null for a null race, an annulled contest and an incomplete roster, `tie` for a tie; a mayor's 2024 deciding day for SIRUTA 6468 is `2024-06-23`; 2004 asks `06-27, 06-20, 06-13, 06-06`.
- [ ] Implement, run `yarn vitest run src/features/elections/results`. Expected: PASS. Commit `feat(elections): Model a contest's result`.

### Task 2: The marks

**Files:** Create `results/components/result-marks.tsx` (`Swatch`, `Ranking`, `Duel`, `HundredVotes`, `SeatBar`, `SeatDots`, `ResultFigures`), `results/components/result-band.tsx`; test beside.

- [ ] Tests first: a ranking lists name, party, percent and votes, opens to all; a row with a known defect says so; „a primit mandatul" on an awarded row; squares and seats carry a text alternative; the duel gives both sides.
- [ ] Implement from the prototype. Commit `feat(elections): Draw results as bars and squares`.

### Task 3: Another place's result

**Files:** Replace `catalog/region-results-picker.tsx` by `results/components/place-result-search.tsx`; move and extend its test.

- [ ] Tests first: a national contest without places draws nothing; its counties are a list that opens `?loc=county:XX`; „Străinătate" only where served; a locality search links to `?loc=uat:…`; the five paging-gate cases as today; a county contest searches localities only; a locality's own contest draws nothing.
- [ ] Implement, keeping the paging gate's code. Commit `feat(elections): Search another place's result`.

### Task 4: The sections

**Files:** Create `results/components/contest-sections.tsx` (`OtherDays`, `LocalityLeaders`, `OtherEditions`, `SameDay`); test beside.

- [ ] Tests first: other editions show the deciding day once a year and leave out a year not served; the same day offers only offices the day has; other days link the runoff and the replacement; a failed read of one leaves the others.
- [ ] Implement; `OtherEditions`, `SameDay` and `LocalityLeaders` read when near. Commit `feat(elections): Set a contest in its place`.

### Task 5: The page

**Files:** Rewrite `catalog/election-contest-page.tsx` and its test; `lazy` route test unchanged.

- [ ] Tests first: today's cases, re-aimed at the new marks (every note above asserted), plus the sentence, the tie, the annulled contest, the heading of a runoff day.
- [ ] Implement. Commit `feat(elections): Show a contest as its result`.

### Task 6: Words, specs, gates

- [ ] Extract; fill `en` for the new ids only. Commit `chore(i18n): Add the contest page texts`.
- [ ] `tests/integration/elections-contest.spec.ts`: a mayor, a county's Chamber, a president by `?loc=`, a referendum; server HTML holds the sentence; 360 px without sideways scroll; an unknown key is 404.
- [ ] Gates: Vitest, `yarn run check`, CI build, image build stage, the elections specs. Browser check on dev data.
- [ ] `docs/design/elections/pages.md`: the contest page's row. Two Opus high reviews (vote rules; page and reads). Fix, then the owner's word for dev.
