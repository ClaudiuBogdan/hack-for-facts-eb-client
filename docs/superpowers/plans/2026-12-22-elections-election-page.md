# Election page (step 2 of 3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (native, this session). Steps use checkboxes.

**Goal:** `/alegeri/$electionKey` opens on who came first and a picture of it, then the other years, the full result, the
counties, the turnout, and today's contest list closed at the end.

**Architecture:** The prototype's direction A moves to `src/features/elections/results/`, on the model and marks step 1 put
there. A pure module says which results an election has and which one leads; hooks read them; the sections draw them. The
route keeps its address, its parser, its head and its headers; its loader reads the leading result instead of the contest list,
unless the address asks for the list. The old `NationalOfficeResults` and `ElectionResultFigures` go once nothing uses them.

**Spec:** `docs/superpowers/specs/2026-12-22-elections-result-pages-design.md`. Prototype: `/development/elections/alegere?v=rezultat`.

## Global Constraints

- „a primit cele mai multe voturi"; never „a câștigat", „ales", „președinte" for a vote count. „A câștigat" only for mayoralties.
- „First" of a contest only through step 1's `firstOf`. **An office total has no race** (probed on 22 December 2026: the Chamber in
  1996, 2016, 2020 and 2024, county councils and mayors in 2024 all answer `race: null`), so `leaderOfTotal` holds the same
  conditions on the rows themselves: at least two rows, the first strictly ahead, no partial count, neither of the first two suspect,
  no bucket of independents, the day not annulled. An incomplete list (`INCOMPLETE_BALLOT_ROSTER`: Parliament 1992–2008, 2014 and
  2016, mayors 2000) hides the first only if the valid votes left unlisted could reach the second: measured on 22 December 2026, they
  are 0 in every one. Otherwise the page gives the first row's share without calling it first, and says why behind the marker.
- **An alliance keeps its printed name.** Every row, whatever its read, is named by step 1's `listName` (`isJoinedList`), never by
  `lineLabel` alone: in the strip, the map's legend and labels, the county panel, the picture. „Alianța USR PLUS" is not USR. A read
  that returns a line and no label gets its label from the read that has it, or the line is not drawn under a name.
- No computed turnout rate. Missing is said, never 0. Loading, failed (with retry) and „nu e în date" are three states.
- Allocations are never summed. A chamber's `final` seats only. Mayoralties are counted from the votes, with the note saying why.
- Every note today's page gives stays: the marker's list, the validity, the annulment, „în București, aceste rezultate privesc
  sectoarele", national-only offices, the list's „necalculat" and its marks per row.
- The full strip on every local page (owner, 22 December 2026); the page's own year is read first.
- Pages after the first of the contest list stay for signed-in readers. A server render is anonymous.
- Lingui for every text, ro + en. Fixtures name-free. No arbitrary-value class carrying text. 360 px and up.

## Addresses (each one a test)

| Address | On the new page |
|---|---|
| no search | the leading result; the list closed |
| `?data=` alone | the list's day, the list **closed**, its line naming the day; the head still leads with the leading result. A day the election has not: the list opens and says so |
| `?functie` `?arie` `?judet` `?pagina` | the list open, filtered, on that page |
| `?total=chamber\|senate` | that chamber leads the head's picture, the result and the map |
| `?total=` a local office | that office's result first in „Consiliile"; `mayor` is the mayoralties |
| `?zona=CJ` | the county chosen on the map; with an office that has no county totals, today's sentence |
| `#rezultate-nationale` | the full result |
| `#scrutine` | the list, opened |

**Ruling on `?data=`:** the hub's „Ultimele alegeri" links always carry it, so opening the list on it would show most visitors
the list and cost the server its read. The spec opens the list for the filters only.

## Review Focus

- A leader of an office total that is tied, partial, suspect or from an incomplete list.
- „Alianța USR PLUS" in 2020 (Chamber, Senate, county councils): strip, legend, county panel, picture.

- An election with nothing national (by-elections, 2000 and 2008 local): the contests as cards, never an empty head.
- A runoff read that fails while round 1 succeeds: the head must not fall back to round 1 as the result.
- Two chambers with different first lists, and one chamber missing.
- A strip whose reads fail: the years stay as links, nothing says „no result".
- Back and forward between two elections of one kind: no figure, county or chamber carries over.

---

### Task 1: Which results an election has

**Files:** Create `results/lib/election-views.ts`; test beside it.

**Interfaces (produces):** `ViewTarget {key, office, day, target, kind: 'contest'|'office'}` · `viewTargetsOf(event): readonly ViewTarget[]` ·
`leadingTarget(event, search): ViewTarget | null` · `mayorYearOf(event): MayoraltyYear | null` · `View {key, office, day, rows, measure, result, ballot?, place?, question?}` ·
`viewOf(target, result): View` · `leaderOfTotal(view): First | null` (office totals; `firstOf` for contests) · `mayorRowsOf(edition): {rows, places, missing}`

- [ ] Tests first, on built events: 1996 leads with round 2; 2024 leads with the annulled round 1 and has no first; 2025 has both rounds; parliament 2024 leads with the Chamber, with `total=senate` the Senate; 1990 is seats only; European 2024; local 2024 leads with the mayoralties; local 2025 partial and local 2008 have no target; a referendum's questions come from its contests, a local one with its place; mayor rows are nine lines and the rest, and add up to the places counted (PSD first in 2024). `leaderOfTotal`: a tie, a partial count, a suspect first or second row, an incomplete list, a bucket, an annulled day and a single row each give no first. A 2020 Chamber row keeps „Alianța USR PLUS".
- [ ] Implement. Commit `feat(elections): Say which result leads an election`.

### Task 2: The marks

**Files:** Create `results/components/election-marks.tsx` (`Hemicycle`, `MayorSquares`, `BetweenRounds`), `results/components/leaders-map.tsx`; tests beside. Uses step 1's `Swatch`, `Ranking`, `Duel`, `HundredVotes`, `SeatPhases`.

- [ ] Tests first: a chamber's dots equal its seats (331, 134, 33) and carry a text alternative; small lists and minorities are grouped by name; mayoralty squares follow the counts and a list under five still has its legend row; the rounds draw nothing when a finalist's first-round votes are missing or larger; the map gives every county a name with its figure, a tie, „nu e în date", a list for the keyboard and a table closed under it.
- [ ] Implement from the prototype. Commit `feat(elections): Draw seats, mayoralties and leaders`.

### Task 3: The reads

**Files:** Create `results/hooks/use-election-views.ts`, `use-view-counties.ts`, `use-editions.ts`; modify `analytics/api/elections-analytics-api.ts`, its schemas and `src/lib/sentry-graphql-operations.ts` (`ElectionsDecidingRounds`); tests beside.

**Interfaces (produces):** `useElectionViews(event, search, seed): {views, leading, status, retry}` · `useViewCounties(view): {byCode, status, retry}` · `useEditions(event, enabled): readonly Edition[]` with `Edition {eventKey, year, day, annulled, leader: Contender|null, part: number|null, status}`

- [ ] Tests first: a failed deciding round is `error`, never round 1; the deciding rounds are one request with one alias an election; an annulled year has no leader; a failed strip read leaves every year as a link; a local page asks for its own year before the other four; two referendums of a year are told apart by month; the counties of a president match a person by the national votes; the 2020 Chamber names „Alianța USR PLUS" in the strip and in every county.
- [ ] Implement. Commit `feat(elections): Read an election's results by kind`.

### Task 4: The sections

**Files:** Create `results/components/election-head.tsx` (sentence, notes, figures, picture), `edition-strip.tsx`, `election-results.tsx` (rounds, chambers, councils), `county-story.tsx` (map, county panel, best counties, ways into contests), `turnout-section.tsx`, `contest-list.tsx` (today's list, filters, days and pager, moved whole), `contest-cards.tsx`; tests beside.

- [ ] Tests first: one sentence per kind, the annulled and the tied ones included; the picture per kind; a county from the map or the address changes the panel and offers only contests its day has (București: the general mayor and the General Council); the strip opens on the current year and stays readable by keyboard; the list's own tests move with it unchanged, plus closed by default and open for each list address and `#scrutine`.
- [ ] Implement. Commit `feat(elections): Tell an election from its result down`.

### Task 5: The page, its route and its server reads

**Files:** Rewrite `catalog/election-edition-page.tsx` and its test; modify `routes/alegeri/$electionKey.tsx`, `.lazy.tsx`, `api/elections-catalog-ssr.ts` and their tests; delete `national-office-results.tsx`, `election-result-figures.tsx` when unused.

- [ ] Tests first: the server reads the event, then the leading result, inside one deadline; it reads the contests only when the address opens the list or the election leads with none; a referendum reads its questions; a local page's server read keeps the counted rows, never the table; a seed never crosses to another election, chamber or publication; 404s, headers, canonical and title as today.
- [ ] **Measured on prod, 22 December 2026** (from this machine, through Cloudflare): the 2024 table reads in 0.37–0.57 s, 0.68 s on
  the first call; 418 KB, 31 KB in brotli. The year is in the event's key, so the server reads the table **beside** the event, inside
  the one deadline, counts the rows and sends only those (under 1 KB). A read that is late is the browser's. 2004 is slower (0.7–1.2 s)
  and will often be. Tests: the seed holds the counted rows and never the table; a late table leaves the event standing.
- [ ] The strip's five tables weigh 215 KB in brotli, which browsers ask for (465 KB in gzip, the figure given to the owner).
- [ ] Implement. Commit `feat(elections): Lead the election page with its result`.

### Task 6: Words, specs, gates

- [ ] Extract; fill `en` for the new ids only; assign them to the elections part. Commit `chore(i18n): Add the election page texts`.
- [ ] `tests/integration/elections-edition.spec.ts`: 1996, 2024 annulled, parliament 2024, local 2024, a by-election, a referendum; the server's HTML holds the sentence; each address above; 360 px with nothing cut; the picture in the first 900 px. Update the front-door and landing specs that open this page.
- [ ] Gates: Vitest, `yarn run check`, CI build, image build stage, the elections specs. Browser check on dev data, all twelve prototype cases, desktop and phone, with the data weight of each.
- [ ] `docs/design/elections/pages.md`: the election page's row. Two Opus high reviews (vote rules; page and reads). Fix, one second round at most, then the owner's word for dev.
