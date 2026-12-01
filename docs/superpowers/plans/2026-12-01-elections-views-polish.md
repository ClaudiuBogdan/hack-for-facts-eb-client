# Hartă, Referendumuri, Curse polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the six owner-approved polish fixes on `/alegeri/analize` (Hartă, Referendumuri, Curse).

**Architecture:** Text and display changes only:
- Copy fixes go into the existing notes and section specs.
- Reader casing is one elections helper, applied where served names enter the analytics lib: the races adapter, `candidateLabel`, the Chamber places and the outline names.
- The referendum picker moves from the two sections to one band the page renders before Hartă.

**Tech Stack:** React 19, TanStack Start/Router, Lingui, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-01-elections-views-polish-design.md` (owner-approved 1 December 2026)

## Global Constraints

- Display only: nothing changes in the data, what is read or sent, or the address keys (`referendum=<key>` stays).
- An independent's label in Curse stays „independent" and is never kept (`races.ts` `sideOf`).
- Diacritics stay as served and none are added. Names are Romanian in both locales (`formatEntityDisplayName(value, 'ro')`).
- Every user-facing string goes through Lingui. Run `yarn i18n:extract`, then po_tool. Never bulk-fill `ro`.
- `src/schemas/elections-search.ts` stays untouched.
- No new dependencies.

## Review Focus

1. A served name with a hyphen or a `+` (`PNL-PD`, `PSD+PNL`): both acronyms keep their capitals (Task 3 test).
2. A place named like an acronym word (e.g. „Aurel Vlaicu"): places never go through the acronym list (Task 3 test).
3. Referendumuri opened straight on `dupa=prezenta`: the picker band still sits above the Hartă section, and the Prezență section still names its question in the map caption (Task 5 page test).
4. Curse 2016 on the prototype (`src/development/prototypes/elections`), which calls `CurseSection` without chips: the panels render with no empty paragraph (Task 1 test, `SectionPending` without children).
5. The front door's candidate names: recased through the shared `candidateLabel`, and its tests updated, not skipped (Task 3).

---

### Task 1: Curse 2016/2020 note said once, with no ticket

**Files:**
- Modify: `src/features/elections/analytics/lib/curse-notes.ts` (`unrankedText`)
- Modify: `src/features/elections/analytics/components/analytics-charts.tsx` (`SectionPending`: `children` optional, and no second `<p>` without children)
- Modify: `src/features/elections/analytics/components/curse-view.tsx` (`CurseSection`'s unranked branch passes no children)
- Test: `lib/curse-notes.test.ts`, `components/elections-analytics-page.test.tsx`

**Interfaces:** Produces `SectionPending({ state, children? })`.

- [ ] Step 1: Write the failing tests:
  - `unrankedText(2016)` equals „Sursa nu clasifică încă toate cursele din 2016, așa că nu arătăm primul, diferența și numărul de candidați din niciuna." and does not contain `S11`.
  - Page with `tip=curse&an=2016`: `getAllByText(/Sursa nu clasifică/)` has length 1, and `getAllByText('Încă nu e în date')` has length 4.
- [ ] Step 2: Run `yarn vitest run src/features/elections/analytics`. Expected: those tests FAIL.
- [ ] Step 3: Implement. `curseNotes` keeps the sentence in its alerts: the notes marker is the caveats' one place, behind a click, not a visible repeat.
- [ ] Step 4: Run the same command. Expected: PASS.

### Task 2: The places plural and 2012's Cluj USL list

**Files:**
- Modify: `components/curse-view.tsx:316`, using `plural(whole, { one: '# localitate', few: '# localități', other: '# de localități' })` with `format.n` dropped, as in `annulledText`.
- Modify: `lib/lines.ts` `LIST_LINES`, adding `'UNIUNEA SOCIAL LIBERALA CLUJ PSD PNL': 'usl'` next to `'UNIUNEA SOCIAL LIBERALA'`, with a comment („the only county-named USL list, 2012 mayor races, probe 1 December 2026").
- Test: `lib/lines.test.ts`, `components/elections-analytics-page.test.tsx` (or the Curse fixture test that draws Cel mai votat)

- [ ] Step 1: Write the failing tests:
  - `lineOfCompetitor({ kind: 'list', actorKey: null, label: 'UNIUNEA SOCIAL-LIBERALĂ CLUJ PSD+PNL' })` is `'usl'`.
  - A Cel mai votat row with one place reads „1 localitate", not „1 localități".
- [ ] Step 2: Run and watch them FAIL. Step 3: Implement. Step 4: Run and get PASS.

### Task 3: Reader casing for served names

**Files:**
- Create: `src/features/elections/analytics/lib/display-name.ts`
- Test: `src/features/elections/analytics/lib/display-name.test.ts`
- Modify:
  - `lib/races.ts`: `place: placeName(item.jurisdiction.name)`, and in `sideOf` the kept `label` goes through `ballotName`.
  - `lib/president.ts`: `candidateLabel` returns `ballotName(competitor.label)` where it returned `competitor.label`.
  - `lib/party-map.ts`: `placeLinesOf`'s `name` and `countyOutlines`' `name` go through `placeName`.
- Update the tests that asserted capitals: races, president, party-map, front-door, the page and integration specs.

**Interfaces:** Produces `ballotName(label: string): string` and `placeName(name: string): string`.
- `placeName` is `formatEntityDisplayName(name, 'ro')`.
- `ballotName` is the same, then every letter-run whose lower case is in `PARTY_ACRONYMS` is written in capitals. The list:
  `psd pnl pd pdl udmr rmdsz usl unpr pc prm pntcd pnțcd cd pur ppdd alde pmp usr aur per psm pdsr cdr fsn fdsn punr pdar apr usd acl acd ard pro`

- [ ] Step 1: Write the failing tests (`display-name.test.ts`):
  - `ballotName('CĂLIN GEORGESCU')` → `'Călin Georgescu'`
  - `ballotName('ALIANȚA CREȘTIN-LIBERALĂ PARTIDUL NAȚIONAL LIBERAL-PARTIDUL DEMOCRAT LIBERAL')` → `'Alianța Creștin-Liberală Partidul Național Liberal-Partidul Democrat Liberal'`
  - `ballotName('ALIANȚA DREPTATE ȘI ADEVĂR PNL-PD')` → `'Alianța Dreptate și Adevăr PNL-PD'`
  - `ballotName('UNIUNEA SOCIAL-LIBERALĂ CLUJ PSD+PNL')` → `'Uniunea Social-Liberală Cluj PSD+PNL'`
  - `ballotName('ALIANȚA PENTRU ARGEȘ ȘI MUSCEL')` → `'Alianța pentru Argeș și Muscel'`
  - `placeName('MUNICIPIUL CLUJ-NAPOCA')` → `'Municipiul Cluj-Napoca'`
  - `placeName('AUREL VLAICU')` → `'Aurel Vlaicu'`
  - `placeName('Baciu')` → `'Baciu'` (already cased: unchanged)
  - Plus `races.test.ts`: a list side outside the named lines is recased, and an independent's label stays `null`.
- [ ] Step 2: Run and watch them FAIL. Step 3: Implement and update the capital-letter expectations. Step 4: Run `yarn vitest run src/features/elections src/development/prototypes/elections`. Expected: PASS.

### Task 4: Hartă Putere title and caption follow the election

**Files:**
- Modify: `lib/analytics-views.ts`:
  - `viewSpec(view, county?, ballot?: ElectionsMapBallotKey)`;
  - for `harta`/`putere`, the title and note come from `putereText(ballot)`.
- Modify: `components/elections-analytics-page.tsx`, which passes `harta ? mapBallot : undefined` (the `spec` line moves after `mapBallot`).
- Test: `lib/analytics-views.test.ts` (create if absent), and the page test.

**Interfaces:** Produces `putereText(ballot = 'c2024'): { title: string; note: string }`. The copy, exactly:
- **President:** title „Unde e puternic un candidat"; note `Partea candidatului din voturile valabile ale fiecărui județ, la ${mapBallotLabel(ballot)}.`
- **`c2024`:** title „Unde e puternic un partid"; note „Partea partidului din voturile valabile ale fiecărui județ, la Camera 2024; cu un județ ales, a fiecărei localități."
- **Other party ballots:** title „Unde e puternic un partid"; note `Partea partidului din voturile valabile ale fiecărui județ, la ${mapBallotLabel(ballot)}.`

- [ ] Step 1: Write the failing tests:
  - `putereText('p2014b')` is `{ title: 'Unde e puternic un candidat', note: 'Partea candidatului din voturile valabile ale fiecărui județ, la Președinte 2014, turul 2.' }`.
  - `putereText('cj2004').note` ends with „la Consilii județene 2004." and has no „Camera 2024".
  - `putereText('c2024').note` contains „a fiecărei localități".
  - Page with `alegere=p2014b`: the heading „Unde e puternic un candidat" is shown.
- [ ] Step 2: Run and watch them FAIL. Step 3: Implement. Step 4: Run and get PASS.

### Task 5: One referendum picker

**Files:**
- Modify: `components/referendum-view.tsx`:
  - export `ReferendumPicker({ referendum, onReferendum })`, which resolves the question as `ReferendumSection` does and renders `QuestionChips`;
  - `YesMap` and `Turnout` lose `onQuestion` and their chips.
- Modify: `components/elections-analytics-page.tsx`. For `view === 'referendum'`, before the `harta` section, it renders `<section className="border-b bg-muted/20" aria-label={t`Referendumul`}><RuledFrame className="py-6">…</RuledFrame></section>`.
- Test: the page test and `tests/integration/elections-analytics.spec.ts` (which counted two pickers).

- [ ] Step 1: Write the failing tests for the page with `tip=referendum`:
  - exactly one `radiogroup` named „Referendumul";
  - it comes before the Hartă section's heading in document order;
  - clicking „2003" calls `onSearchChange` with `referendum: 'r2003'`;
  - with `dupa=prezenta` the picker still renders once.
- [ ] Step 2: Run and watch them FAIL. Step 3: Implement. Step 4: Run and get PASS.

### Task 6: Catalogues, gates, docs

- [ ] Run `yarn i18n:extract` and restore `admin.po`/`pnrr.po`. Then run `BASE=HEAD python3 scratchpad/po_tool.py report`, write `en` (English for each new id), then write `ro -`.
- [ ] Run the gates under the heavy lock, teeing to `gates-polish.out`: `yarn check`, vitest for the whole suite, and the elections integration specs.
- [ ] Sol review (read-only, web search off, the standard brief), then fix within the approval.
- [ ] Owner's word, commits with explicit paths (feat, then the i18n chore), the pre-push note to root.
