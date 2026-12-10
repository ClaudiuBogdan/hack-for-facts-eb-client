# Legislation analytics redesign: promotion plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:test-driven-development. Work the tasks in order;
> one commit per task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** `/legislation/analytics` becomes the page prototyped at `/development/legal/analytics2`.

**Architecture:** The prototype's model moves into the production question model (`lib/analytics-question.ts`)
and its components into `src/features/legal/components/analytics/`. The route, its loader, the SEO head and the
hub keep the same address keys; only new values of `vedere` are added. The prototype files stay as they are.

**Tech stack:** TanStack Start (SSR), TanStack Query, Lingui (`t`, Romanian source strings), Vitest, shadcn.

**Spec:** `docs/superpowers/specs/2026-12-08-legislation-analytics-redesign-design.md`. Reference code:
`src/development/prototypes/legal/analytics2.{model,controls,answer,page}.tsx|ts` and its test.

**Owner's decisions (question dialog, 8 December 2026):** "Yes, promote it"; and all four changes accepted:
no section tabs on this page, Temă and Domeniu not shown, the acts list as a tab, Flux/Stoc in the filters.

## Global constraints

- Counts come from the API; shares are computed on the page over the denominator the SAME answer carries
  (`total`, `population`), never over the head's totals. No total, layer id or date written in the code.
- The rules figure keeps its qualifier: „stabilesc reguli (încadrate ferm)" (it counts firm placements only).
- No issue id (LEG-…) in any visible text; ids may stay in code comments.
- No status figure. Temă and Domeniu are not rendered anywhere on this page.
- The views that name acts (`acts`, `links`) show only what was read since the view mounted; the acts list's
  later pages need a signed-in visitor (`usePagingGate`, `SignInToSeeMore`, `AUTH_SCOPED_META`). No CSV of acts.
- Every visible string goes through `t` (or `<Trans>`) AT RENDER, never at module scope. Source strings are
  Romanian, as the feature's are. Value labels (`GROUP_LABEL`, `TYPE_LABEL`, …) stay as they are.
- SSR-safe: nothing touches `window`/`document` during render; the CSV download and the clipboard only in handlers.
- Functional components, named exports, `readonly` props, no `any`, Tailwind utilities only, 44 px targets on a phone.
- Git: `git add` new files, then `git commit --only <paths> -F <message file>`; subject at most 50 characters,
  conventional style; NO AI-attribution trailers; never amend, rebase, reset or stash; do not push.
- Do NOT edit: `src/locales/**`, `package.json`, `yarn.lock`, `src/routeTree.gen.ts`, `public/**`, shared
  components outside `src/features/legal/` (report anything you would need there instead).
- Heavy runs are serialised on this host. Run single test files freely with `yarn vitest run <files>`. Run
  `yarn check` and the feature's whole unit suite only as:
  `flock -x /home/sysadmin/projects/agent-sessions/client-heavy.lock systemd-run --user --wait --pipe -q -p MemoryMax=8G -p MemorySwapMax=0 --working-directory="$PWD" /usr/bin/yarn -s <script…>`.
  The pre-commit hook runs `yarn check` (about 80 s): run `git commit` under the same `flock … systemd-run …` wrapper.

## Review focus

Inputs the tests below do not all pin; each gets a test in the task that owns the code:

1. An address the old page wrote (`?vedere=emitent`, `?vedere=tema`, `?forma=grila&cu=emitent`, `?ordine=citari#acte`)
   still reads to a sensible view: issuers at issuer level; the default tab; a cross; the acts tab reachable.
2. An empty selection: no share printed as 0,0%, figures show a dash, the years band still draws its axis.
3. A period that leaves undated acts aside: the marker turns amber and says how many.
4. A selection in the stock population: no uncertain/unplaced line under the rules figure.
5. A next page refused for a signed-out visitor: the rows stay and the sign-in control shows; a refused cursor
   (400, field `cursor`) restarts the list.

---

### Task 1: The question model

**Files:**
- Modify: `src/features/legal/lib/analytics-question.ts`, `src/features/legal/lib/analytics-question.test.ts`
- Modify: `src/features/legal/lib/analytics-view.ts` (the `useQuestion` hook keeps its name and shape)
- Create: `src/features/legal/lib/analytics-sentence.ts`, `src/features/legal/lib/analytics-sentence.test.ts`
- Create: `src/features/legal/lib/analytics-years-band.ts`, `…-years-band.test.ts`; `src/features/legal/lib/analytics-csv.ts`, `…-csv.test.ts`

**Interfaces (produces):** fold the prototype's `analytics2.model.ts` into production, with the production names:

- `analytics-question.ts`:
  - `LENSES = ['felul','emitent','tip','dinamica','legaturi','acte'] as const` (type `Lens`); `DATA_LENSES`
    unchanged; remove `SOON_LENSES` and the `tema`/`domeniu` labels.
  - `Question` gains `readonly familii: boolean`; `DEFAULT_QUESTION.familii = false`.
  - `readQuestion(search)`: `vedere=familie` → `{ vedere: 'emitent', familii: true }`; any other unknown value
    (including `tema`, `domeniu`) → `'felul'`. `searchOfQuestion(q)` writes `vedere: 'familie'` for the families
    level. Every other key reads and writes exactly as today.
  - `filterArgs(q)` unchanged; add `filterArgsEveryYear(q)` (the same without the period).
  - `lensOf(q, tab?)`, `crossOf(q)`, `chartRead(q)` with the prototype's `chartRead2` behaviour (families level
    → `lens: 'family'`; a cross by issuers → `by: 'family'`; issuers → `limit: 50`); `yearsRead(q)` returning
    `['series', { ...filterArgsEveryYear(q), lens: 'felul' }]`.
  - `pick(q, key)`, `pickedKey(q)`, `isFiltered(q)` (now also true for `populatie: 'stoc'`), `filterCount(q)`.
  - `READY_QUESTIONS` as a function `readyQuestions(): readonly { group; text; to: Question }[]` using `t`.
- `analytics-sentence.ts`: `phrasesOf(q)`, `withoutPhrase(q, field)`, `subjectOf(q)`, `axisWords(q)`,
  `sentenceOf(q)`, every fragment through `t` at call time (functions, not module constants). The fragments are
  the prototype's; the composition (subject, phrases with their separators, axis words) is the prototype's.
- `analytics-years-band.ts`: `BAND_FIRST_YEAR`, `yearBars`, `actsOutside`, `fullestYear`, `bandWindow({ served,
  period, every, lastYear }) → { from, to }` (the prototype's window rule in `YearsBand`), `periodPresets(lastYear)`,
  `periodText(an)`.
- `analytics-csv.ts`: `rankedCsv({ rows, rest, total, layerId, rowName })` → string, built with the shared
  formula guard if one exists in `src/lib` on your base (search for it: `rg -n "formula" src/lib`); otherwise
  the prototype's `csvOf`. The rest row is included when `rest > 0`.

- [ ] **Step 1:** Port `analytics2.model.test.ts` into the four production test files, adapted to the production
  names, plus these new cases: `?vedere=tema` and `?vedere=domeniu` read as `'felul'`; `readQuestion` of
  `searchOfQuestion(q)` round-trips for a question at the families level, at the acts tab, and with every filter
  set; `isFiltered` is true for the stock; `yearsRead` drops the period and keeps the other filters;
  `bandWindow` for (a) no period, first act 1926 → 1990..lastYear, (b) period 1950–1960, first act 1926 →
  1950..lastYear, (c) period 1950, first act 2007 → 1990..lastYear, (d) `every` → min(first, 1990)..lastYear;
  `rankedCsv` with and without a rest row, and a formula-like label neutralised.
- [ ] **Step 2:** Run them; expected: FAIL (missing exports).
- [ ] **Step 3:** Implement. Keep `analytics-question.test.ts`'s existing cases green; change one only where this
  plan changes the behaviour it pins (list each such change in your report).
- [ ] **Step 4:** Run `yarn vitest run src/features/legal/lib`; expected: PASS.
- [ ] **Step 5:** Commit: `feat(legal): Analysis question, new tabs and words`.

### Task 2: Callers of the model

**Files:**
- Modify: `src/routes/legislation/analytics.tsx` (loader): seed `head`, `summary`, `chartRead(q)` and
  `yearsRead(q)`; the `seeded` / `analyticsUnavailable` behaviour unchanged. Update its doc comment.
- Modify: `src/features/legal/components/hub/legislation-hub-lib.ts` (+ test): `analysisSearch` accepts the new
  question fields.
- Modify the hub's links that send the reader to the acts list: `legislation-hub-head.tsx:162` and
  `legislation-hub.tsx:281` (`ordine: …` with `hash="acte"`) become `vedere: 'acte'` with the same order and no hash.
- Check: `src/features/legal/seo/legislation-section-seo.ts` (+ test) lists the analytics keys from
  `searchOfQuestion(DEFAULT_QUESTION)`: confirm the new values need no change there; add a test that
  `?vedere=familie` and `?vedere=acte` are kept by the section head as the other values are.
- Check: `src/routes/legislation/-headers.test.ts`, `src/routes/-root-language.test.tsx`,
  `src/components/theme/language-toggle.test.tsx`, `src/server/agent/sitemap.test.ts` still pass untouched.

- [ ] **Step 1:** Write or extend the tests first (loader seeds the years read; hub links' search; SEO keeps the
  new values). See them fail.
- [ ] **Step 2:** Implement. **Step 3:** run the touched test files; PASS. **Step 4:** Commit:
  `feat(legal): Seed the analysis page's new reads`.

### Task 3: The page

**Files (all under `src/features/legal/components/analytics/` unless said):**
- Create: `analysis-head.tsx` (head, `Freshness`, the controls row), `analysis-controls.tsx` (`PeriodMenu`,
  `AddFilter`, `FiltersButton`, `QuestionsMenu`, `CopyLink`, `NotesMarker`), `analysis-filter-sheet.tsx`,
  `analysis-mode-bar.tsx`, `analysis-answer.tsx` (tabs with Radix `Tabs` as
  `src/features/private-companies/components/analytics/analytics-answer.tsx` does, `activationMode="manual"`;
  level toggle; ranked / in time / crossed), `analysis-acts.tsx`, `analysis-years-band.tsx`, `analysis-source.tsx`.
- Modify: `legislation-analysis.tsx` becomes the composition (as the prototype's `AnalysisPage2`), keeping its
  export name and its `unavailable` prop; `LinksView`/`LinkCounts` stay exported. Delete from it what the new
  files replace (old `Headline`, `ActsBand`, `FilterSheet`, the lens toggles, `AnalyticsCaveats` use).
- Modify: `analysis-figures.tsx` only if you reuse it; otherwise the four bare figures live in the composition.
- Modify: `src/features/legal/components/legislation-analytics-page.tsx`: no `LegislationShell` (the page has its
  own head); it passes `measuredAt` from `useLegislationFrontier('corpus')`. `LegislationShell` itself is unchanged
  (search and changes keep it, and its pinned row still links to the analysis page).
- Keep `analytics-notes.tsx`'s `AnalyticsProblem`; `AnalyticsCaveats` may be removed if nothing else uses it
  (check the hub).
- **Every address key the page reads goes through `readQuestion` / `searchOfQuestion`** (the SEO head's
  `OWN_KEYS.analytics` is `Object.keys(searchOfQuestion(DEFAULT_QUESTION))`; a key outside it would make an
  indexable copy of the page; SEO session, 8 December). The acts tab's paging stays in component state, not in
  the address. Add one test that walks every key the page's components read from the search and finds it in
  `Object.keys(searchOfQuestion(DEFAULT_QUESTION))`.
- An element with `id="acte"` stays on the tabs row, so an old `#acte` link lands on the tabs.

**Behaviour:** exactly the prototype's, with these production deltas:
- strings through `t` at render; no module-scope label tables with visible words (make them functions);
- the document title follows the headline (see how the companies page does it, `useClientDocumentTitle`), only
  if that hook is SSR-safe; the route's `head` stays as it is;
- the tabs are Radix `Tabs`; the bars of the years band are buttons with `aria-pressed` and a text label;
- the disclosed limits (the prototype's `DISCLOSED_LIMITS`, already without ids) follow `analyticsNotes(head, populatie)`
  behind the marker and in „Cum am citit cifrele".

**Tests (write first, see them fail):**
- Rework `analytics-requests.test.tsx`, `analytics-unavailable.test.tsx` and
  `../legislation-analytics-page.test.tsx` for the new composition: which reads a question makes (head, summary,
  chart read, years read; the acts read only on the acts tab; the links read only on the links tab), the 503
  panel, and that no section tabs render.
- New `analysis-page.test.tsx` (or split by file) covering the five Review-focus cases, plus: a row click writes
  the drill-down address; the ✕ of a headline phrase removes that filter; a year bar click sets `an`; a ready
  question sets its whole address; on the acts tab only the ordering column and the name are visible columns at
  phone width classes (assert the `hidden sm:table-cell` classes), and the other figures are in the row's
  phone line.
- Keep `analytics-charts.test.tsx` green untouched.

- [ ] Steps: tests → fail → implement → `yarn vitest run src/features/legal` under the lock wrapper → PASS →
  commit(s): `feat(legal): Analysis page in the analytics shape` (split into two or three commits by file group
  if it helps review; each must leave `yarn check` green).

### Task 4: Report

Do NOT run `yarn i18n:extract` and do not touch the catalogues: list instead every new or changed message
(Romanian source, with a proposed English text), every removed message, anything you needed outside
`src/features/legal/` and `src/routes/legislation/analytics.tsx`, every test you changed and why, and any place
where you deviated from this plan and why.
