# Entity Header Prototypes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Three header prototypes for `/entities/$cui` at `/development/entities/entity-header` (size, clamp, calm), sharing a
lazily read "Ultimul raport: octombrie 2026" line, word-cased names and a one-line compact bar. Plus the live reports card's
wrong "Publicat" date, fixed.

**Architecture:** The freshness line is real feature code: a hook over the existing `useReportsConnection` (one report,
newest first) and a line component, tested and in the Lingui catalogue. The prototypes promote it unchanged. The variants,
the name formatter, a copy of the live header's scroll mechanics and the fixtures live in `src/development/prototypes/entities/`
until the owner picks a variant. The reports card fix is a separate commit on the live page, so it can be pushed alone.

**Tech Stack:** TanStack Start (SSR), TanStack Query, Lingui, Tailwind v4, shadcn, Vitest + Testing Library, Playwright
(scratchpad checks).

**Spec:** `docs/design/entities/features/entity-header.md`.

## Global Constraints

- Freshness wording: ro `Ultimul raport: {month}`, en `Latest report: {month}`. `{month}` is the newest report's month and
  year as `Intl.DateTimeFormat(<ro-RO|en-US>, { month: 'long', year: 'numeric', timeZone: 'UTC' })` gives it
  ("octombrie 2026", "October 2026").
- Freshness source: `useReportsConnection` with `limit: 1, offset: 0`, the page's `entity_cui`, `report_type` and
  `main_creditor_cui`, and no date range. The API returns newest first (server `report_date desc nulls last`).
- Freshness look: a plain `<p>` in `text-sm text-muted-foreground`, no icon and no badge. Its height is reserved
  (`min-h-5`), so the page never moves when it arrives or stays empty.
- Compact bar: one line, `text-sm font-semibold tracking-tight truncate`, about 48 px tall. It keeps the year chip, and
  the full name is its accessible name and `title`.
- Scroll mechanics, unchanged from `challenge-entity-analysis-header.tsx`:
  - the bar shows when scrollY > 320 and the last delta was > 0, and hides on any upward scroll;
  - tapping the name scrolls to the top, smooth unless `prefers-reduced-motion`;
  - the bar's `left` and `width` follow the hero frame and re-sync on resize.
- Hero type: `font-extrabold leading-[0.96] tracking-[-0.04em]`; never `font-black`.
- Name casing: `formatEntityDisplayName` (`src/features/entities/lib/entity-display-name.ts`). After it:
  - small words stay lower case after the first word: `si, și, de, a, al, ale, pentru, din, cu, la, in, în, privind, pe`;
  - acronyms go upper case: `sri, sie, sts, spp, anaf, anpc, cnsas, anrp, aaas, ancom, rnp`;
  - no diacritics are added.
- Prototype rules (`docs/design/prototyping.md`):
  - variant keys are `size`, `clamp`, `calm`;
  - no arbitrary-value utility carrying text or a URL;
  - nothing outside `src/development/` imports from it;
  - prototype strings are `t` with Romanian source, not extracted.
- Client only; no server or API change; the live header is not touched.
- Commits:
  - `git commit --only <paths>`, with new files `git add`-ed first;
  - never amend, rebase or reset; no AI-attribution trailers;
  - the pre-commit hook runs `yarn check`, so commit under `flock -x /home/sysadmin/projects/agent-sessions/client-heavy.lock systemd-run --user --wait --pipe -q -p MemoryMax=8G -p MemorySwapMax=0 --working-directory=<worktree> bash <script>`.
- Catalogues: `yarn i18n:extract`, then `git restore` `src/locales/{en,ro}/{admin,pnrr}.po`. Keep only the new entries
  in `messages.po`, and fill both the `ro` and `en` msgstr.
- Time labels come from `date -u` in the command that writes them.

## Review Focus

1. **A name with no spaces** (one 48-character hyphenated token): no horizontal scroll at 320/360 px; the h1 breaks; the
   compact bar stays on one line. This is the `word` fixture, checked in Task 5.
2. **`reportDate` null, empty or unparsable:** the line stays empty, never "Invalid Date" (Task 1 test).
3. **Report type or main creditor changes:** the line goes back to its skeleton and never shows the previous type's month
   (`isPlaceholderData` counts as pending; Task 1 test).
4. **English UI over a Romanian name:** the small words still lower-case and the month is English (Task 3 and Task 1
   tests).
5. **Server render:** the line renders its skeleton on the server and on the first client render, with no request on
   the server, so hydration keeps the server's nodes (Task 1 SSR test, Task 5 node count).

---

### Task 1: The latest-report line (feature code)

**Files:**
- Create: `src/features/challenges/components/analysis/challenge-entity-latest-report.tsx`
- Test: `src/features/challenges/components/analysis/challenge-entity-latest-report.test.tsx`
- Modify: `src/locales/ro/messages.po`, `src/locales/en/messages.po` (one entry)

**Interfaces:**
- Produces:
  - `reportMonthLabel(reportDate: string | null | undefined, locale: ChallengeLocale): string | null`. It reads an ISO
    `yyyy-mm-dd` (as UTC) or a numeric timestamp string, and returns `null` for anything else.
  - `useLatestEntityReport(params: { readonly entityCui: string; readonly reportType?: GqlReportType; readonly mainCreditorCui?: string }): { readonly status: 'pending' | 'ready' | 'none' | 'error'; readonly reportDate: string | null }`
  - `ChallengeEntityLatestReportLine(props: { readonly entityCui: string; readonly reportType?: GqlReportType; readonly mainCreditorCui?: string; readonly locale: ChallengeLocale; readonly className?: string })`

- [ ] **Step 1: Write the failing tests.** Mock `@/lib/hooks/useEntityDetails`'s `useReportsConnection`, as `challenge-entity-reports-section.test.tsx` does.
  - `reportMonthLabel('2026-10-31', 'ro')` → `'octombrie 2026'`; `('2026-10-31', 'en')` → `'October 2026'`.
  - A numeric string for 2025-12-31T00:00:00Z gives `'decembrie 2025'`.
  - `null`, `''` and `'not-a-date'` give `null`.
  - The hook is called with `{ filter: { entity_cui: '4267117', report_type: 'PRINCIPAL_AGGREGATED', main_creditor_cui: undefined }, limit: 1, offset: 0, enabled: true }`.
  - Ready with `nodes[0].report_date = '2026-10-31'`: the line's text is `Ultimul raport: octombrie 2026`, `data-state="ready"`.
  - `isPlaceholderData: true`: `data-state="pending"` with a skeleton and no month text (Review Focus 3).
  - `nodes: []` → `data-state="none"`, empty; `isError` → `data-state="error"`, empty. Both keep the `min-h-5` element.
  - `report_date: null` → `data-state="none"`, empty (Review Focus 2).
  - SSR: `renderToString` inside a `QueryClientProvider`, with the real hook and `fetch` spied, gives `data-state="pending"` and makes no call (Review Focus 5).

- [ ] **Step 2: Run them and see them fail.** `npx vitest run src/features/challenges/components/analysis/challenge-entity-latest-report.test.tsx` → FAIL (module not found).

- [ ] **Step 3: Implement the three exports.**
  - Status mapping: pending while `isPending || isPlaceholderData`; `error` on `isError`; `none` when there is no node or `reportMonthLabel` gives `null`.
  - The line: `<p data-state={status} className={cn('min-h-5 text-sm text-muted-foreground', className)}>`. Inside, a `Skeleton` (`h-4 w-40`) while pending, else `` t`Ultimul raport: ${month}` ``.
  - `enabled: entityCui.length > 0`.

- [ ] **Step 4: Run the tests and see them pass.** Same command → PASS.

- [ ] **Step 5: Catalogue.** Run `yarn i18n:extract`, then restore admin/pnrr. Keep only the msgid `Ultimul raport: {month}`: ro msgstr `Ultimul raport: {month}`, en msgstr `Latest report: {month}`.

- [ ] **Step 6: Commit.** Commit the two source files and both `messages.po` under the lock: `feat(entities): A line with the month of the entity's newest report`.

### Task 2: The reports card's dates (live page)

**Files:**
- Modify: `src/features/challenges/components/analysis/challenge-entity-reports-section.tsx:40-66` (copy), `:84-108` (formatters), `:160-176` (row)
- Test: `src/features/challenges/components/analysis/challenge-entity-reports-section.test.tsx:371-390`

**Interfaces:**
- Consumes: `reportMonthLabel` from Task 1.

- [ ] **Step 1: Update the tests to the new rule.**
  - The download links are named `Descarcă PDF pentru octombrie 2025`, `Descarcă XLSX pentru octombrie 2025` and `Descarcă XML pentru octombrie 2025`.
  - A new test, "shows the reporting month only, never a publication date": `queryByText(/Publicat/)` is `null`, and the row reads `Octombrie 2025`.

- [ ] **Step 2: Run them and see them fail.** `npx vitest run src/features/challenges/components/analysis/challenge-entity-reports-section.test.tsx` → FAIL.

- [ ] **Step 3: Implement.**
  - Drop the row's second line and `publishedOn` (ro and en).
  - `downloadAriaLabel(fileType, month)`: ro `` `Descarcă ${fileType} pentru ${month}` ``, en `` `Download ${fileType} for ${month}` ``, with `month = reportMonthLabel(report.report_date, locale) ?? formattedMonthYear`.
  - Remove `formatReportDate` if nothing else uses it. The file's copy object stays its pattern; no Lingui migration here.

- [ ] **Step 4: Run them and see them pass.** Same command → PASS.

- [ ] **Step 5: Commit alone.** Commit only `challenge-entity-reports-section.tsx` and its test: `fix(entities): The reports list shows each report's month, not a made-up publication date`.

### Task 3: Prototype scaffolding

**Files (all in `src/development/prototypes/entities/`):**
- Create: `entity-header.fixtures.ts`, `entity-header.name.ts`, `entity-header.name.test.ts`, `entity-header.scroll.ts`, `entity-header.parts.tsx`, `entity-header.prototype.tsx`

**Interfaces:**
- Produces:
  - `type HeaderFixtureKey = 'short' | 'medium' | 'long' | 'xlong' | 'word'`, and `HEADER_FIXTURES: Record<HeaderFixtureKey, { readonly cui: string; readonly label: string; readonly nameOverride?: string }>`:
    - short = 4267117 (Municipiul București), medium = 4288080 (Spitalul Clinic Judetean de Urgenta Cluj);
    - long = 4284134 (Grigore Alexandrescu), xlong = 15318810 (DGASPC Sector 1);
    - word = 4267117 with `nameOverride: 'MUNICIPIUL-CONSTANTINOPOLITANIZATORUL-NOSTRU-DE-TEST'`.
  - `useHeaderFixture(): HeaderFixtureKey` reads `useSearch({ strict: false }).entity`, default `xlong`.
  - `entityHeadingName(name: string, locale: ChallengeLocale | undefined): string`.
  - `useCompactHeader(heroRef: RefObject<HTMLElement | null>): { readonly hasRendered: boolean; readonly isVisible: boolean; readonly frame: { readonly left: number; readonly width: number } | null; readonly scrollToTop: (event: MouseEvent<HTMLButtonElement>) => void }`
  - `useHeaderEntity(): { readonly status: 'pending' | 'ready' | 'error'; readonly cui: string; readonly name: string; readonly countyName: string | null; readonly entity: Pick<EntityDetailsData, 'name' | 'cui' | 'is_uat' | 'is_territorial_executive' | 'uat' | 'annualPopulation'> | null; readonly reportType?: GqlReportType }`
  - In `entity-header.parts.tsx`:
    - `CompactBar(props: { readonly name: string; readonly yearLabel: string; readonly frame: { left: number; width: number } | null; readonly isVisible: boolean; readonly onNameClick: (event: MouseEvent<HTMLButtonElement>) => void })`;
    - `HeroControls(props: { readonly yearLabel: string })`;
    - `FixtureSwitcher()`;
    - `PageFiller()`;
    - `HeaderStates(props: { readonly status: 'pending' | 'error'; readonly cui: string })`.

- [ ] **Step 1: Write `entity-header.name.test.ts`.**
  - `entityHeadingName('DIRECTIA GENERALA DE ASISTENTA SOCIALA SI PROTECTIA COPILULUI SECTOR 1', 'ro')` → `'Directia Generala de Asistenta Sociala si Protectia Copilului Sector 1'`.
  - The same name with `'en'` gives the same result (Review Focus 4).
  - `'DE LA MUNICIPIUL X'` keeps the first `De` capitalised.
  - `'AUTORITATEA ANAF PENTRU X'` → `'Autoritatea ANAF pentru X'`.
  - A hyphenated name keeps each part word-cased: `'CLUJ-NAPOCA'` → `'Cluj-Napoca'`.

- [ ] **Step 2: Run it and see it fail.** `npx vitest run src/development/prototypes/entities/entity-header.name.test.ts` → FAIL.

- [ ] **Step 3: Implement `entityHeadingName`.** Run `formatEntityDisplayName` first, then a word pass with the small-word and acronym sets from Global Constraints, splitting on `(\s+|-)` as `authorityName` does.

- [ ] **Step 4: Run it and see it pass.** Same command → PASS.

- [ ] **Step 5: Implement the rest.**
  - `useCompactHeader`: a verbatim lift of the live header's frame, scroll, enter and cleanup effects and its name-click handler (`challenge-entity-analysis-header.tsx:100-260`), with the threshold 320.
  - `useHeaderEntity`: `useEntityDetails({ cui, reportPeriod: { type: 'YEAR', selection: { interval: { start: '2025', end: '2025' } } }, normalization: 'total', currency: 'RON', inflation_adjusted: false })`. It applies `nameOverride` and takes `reportType = toExecutionReportType(data.default_report_type)` (`@/schemas/reporting`), as the page's `toChallengeEntityReportType` does.
  - `CompactBar`:
    - fixed `top-0 z-40` at `frame`, with the live header's enter/leave transition classes;
    - inner row `flex h-12 items-center gap-3 px-4`;
    - a name button `min-w-0 flex-1 truncate text-left text-sm font-semibold tracking-tight` with `title` and `aria-label` = name;
    - the year chip, as the live compact chip.
  - `HeroControls`: static replicas of the view and year chips (the live classes), with no popovers.
  - `PageFiller`: six `bg-muted` blocks of `h-64`, so the page scrolls past 320.
  - `FixtureSwitcher`: links that set `?entity=` and keep `v`.
  - `HeaderStates`: a skeleton hero frame while pending; a one-line "Nu am putut încărca entitatea {cui}." on error.
  - `entity-header.prototype.tsx`: `{ title: 'Antetul paginii entității', spec: 'docs/design/entities/features/entity-header.md', variants: { size, clamp, calm }, compare: ['size', 'clamp', 'calm'] }`, wired to Task 4's components. Until Task 4 lands, three placeholders that render `HeaderStates`.

- [ ] **Step 6: Check it renders.** Restart the dev server (`systemctl --user restart client-entity-analytics-proto`; new prototype files need it for their utilities). Then `curl -s 'http://127.0.0.1:3005/development/entities/entity-header?v=size' | /usr/bin/grep -ac 'Antetul paginii entității'` → ≥ 1.

### Task 4: The three variants

**Files:**
- Create: `src/development/prototypes/entities/entity-header.size.tsx`, `entity-header.clamp.tsx`, `entity-header.calm.tsx`
- Modify: `entity-header.prototype.tsx` (wire them)

**Interfaces:**
- Consumes: everything Task 3 produces; `ChallengeEntityLatestReportLine` from Task 1; `EntityPopulationBadge`; `CHALLENGE_ENTITY_HERO_FRAME_CLASS_NAME` / `_CONTENT_` / `_CONTROLS_` from `challenge-entity-analysis-frames.ts`.
- Produces: `EntityHeaderSize`, `EntityHeaderClamp`, `EntityHeaderCalm`. Each is zero-prop and renders `FixtureSwitcher`, the hero (in the live frame classes), `CompactBar` and `PageFiller`.

- [ ] **Step 1: `size`.**
  - h1: `text-balance break-words hyphens-auto` plus the hero type, sized by the display name's length.
  - Phone: ≤ 24 characters `text-[2.75rem]`, ≤ 45 `text-[2.25rem]`, else `text-[1.875rem]`.
  - `lg:` ≤ 36 `lg:text-5xl`, ≤ 76 `lg:text-[2.5rem]`, else `lg:text-[2.125rem]`.
  - Under it: the latest-report line, then the county and population badges, then `HeroControls`.

- [ ] **Step 2: `clamp`.**
  - h1: `text-[2.25rem] lg:text-5xl` with `line-clamp-3` while collapsed.
  - After mount, if `scrollHeight > clientHeight`, a text button below it: "Arată numele întreg" / "Arată mai puțin", with `aria-expanded`.
  - The server render has no button. The full name stays in the h1.
  - The rest as `size`.

- [ ] **Step 3: `calm`.**
  - h1: `text-balance break-words text-[1.625rem] font-bold leading-tight tracking-tight sm:text-3xl lg:text-4xl`.
  - Beneath it, one facts row (`text-sm text-muted-foreground`, items joined by "·"): county, population (the `EntityPopulationBadge` text, unbadged), and the latest-report line inline (`className="min-h-0"`).
  - Then `HeroControls`.

- [ ] **Step 4: SSR check per variant.** For each `v` in size, clamp, calm and each `entity` in short, xlong, word: `curl -s 'http://127.0.0.1:3005/development/entities/entity-header?v=<v>&entity=<e>'`. It contains the expected h1 text (from `entityHeadingName`) and `data-state="pending"`.

- [ ] **Step 5: Commit the prototype.** All `src/development/prototypes/entities/entity-header.*` files, plus the plan and the design doc: `feat(development): Prototype the entity header in three versions, with the newest report's month`.

### Task 5: Checks before the owner looks

**Files:**
- Create (scratchpad, not the repo): `header-prototype-check.mjs`

- [ ] **Step 1: Write the check.** For each variant × fixture × width (360, 768, 1440) on `http://127.0.0.1:3005`, record:
  - the h1's font size, line count and height;
  - `scrollWidth > clientWidth` (must be false);
  - page errors (must be 0);
  - the freshness line's `data-state` after 6 s (`ready` for every live fixture);
  - server nodes kept after hydration (tagged at `readystatechange` → `interactive`).
  - Then scroll down past 320 in 150 px wheel steps: the compact bar is visible, ≤ 56 px tall, and its name's `scrollHeight` ≤ its line height + 2.
  - Scroll up once: the bar hides.

- [ ] **Step 2: Run it.** Every row passes. The `word` fixture shows no horizontal scroll at 360 (Review Focus 1). The xlong h1 is ≤ 4 lines in `size`, ≤ 3 visible in `clamp`, and ≤ 4 in `calm`.

- [ ] **Step 3: Gates.** Under the lock: `yarn run check` exit 0; `npx vitest run src/features/challenges src/development/prototypes/entities` all pass.

- [ ] **Step 4: Screenshots for the owner.** Each variant at 360 for xlong and short, hero and compact bar. Send them with the single-variant links: `/development/entities/entity-header?v=size&entity=xlong` and the other two, on the tailnet host.

---

## Promotion (added after the owner's pick)

The owner picked version B **without** the three-line cap and toggle: the large title (`text-[2.25rem]`, `lg:text-5xl`,
the hero type) always shows the full name; the compact bar shows it on one line. Owner's word to push after review
and gates. client-seo-ssr agreed the casing rule goes into `formatEntityDisplayName` and reviews that diff first.

### Task 6: The name casing, in the shared formatter

**Files:** Modify `src/features/entities/lib/entity-display-name.ts`; Test `src/features/entities/lib/entity-display-name.test.ts`
(create if absent); then the moved assertions in `entity-share-seo.test.ts`, the markdown tests, `entity-webmcp-tools.test.ts`.

- [ ] **Step 1: Failing tests on real names.** `formatEntityDisplayName(x, 'ro')` and `(x, 'en')` give the same result:
  - `DIRECTIA GENERALA DE ASISTENTA SOCIALA SI PROTECTIA COPILULUI SECTOR 1` → `Directia Generala de Asistenta Sociala si Protectia Copilului Sector 1`;
  - `COLEGIUL NATIONAL "MIHAI EMINESCU" BOTOSANI` → `Colegiul National "Mihai Eminescu" Botosani`;
  - `LICEUL TEORETIC „ION CREANGA"` → `Liceul Teoretic „Ion Creanga"`;
  - `SCOALA GIMNAZIALA NR. 1 (FOSTA NR. 3)` → `Scoala Gimnaziala Nr. 1 (Fosta Nr. 3)`;
  - `COMPANIA NATIONALA DE ADMINISTRARE A INFRASTRUCTURII RUTIERE SA` → `Compania Nationala de Administrare a Infrastructurii Rutiere SA`;
  - `MUNICIPIUL BUCURESTI` → `Municipiul Bucuresti`; `CLUJ-NAPOCA` → `Cluj-Napoca`; a name opening with `DE` keeps `De`.
- [ ] **Step 2: Run, see them fail.**
- [ ] **Step 3: Implement.** Word-case each word's first letter after any leading punctuation; small words (the prototype's
  list) lower case after the first word; acronyms upper case: the prototype's list plus `sa, srl, ra, snc, scs` and others
  found in the data. The prototype's `entityHeadingName` then calls the shared formatter only.
- [ ] **Step 4: Run them, plus the dependants' tests; update their name strings.** Send client-seo-ssr the diff before the commit.
- [ ] **Step 5: Commit** `fix(entities): Write entity names as a reader does: small words, acronyms, words after quotes`.

### Task 7: The chosen header, live

**Files:** Modify `challenge-entity-analysis-header.tsx` (+ test), `challenge-entity-analysis-page.tsx` (pass `reportType`,
`mainCreditorCui` as the reports card gets them).

- [ ] **Step 1: Failing tests** in `challenge-entity-analysis-header.test.tsx`:
  - the h1 has `font-extrabold` and `text-[2.25rem]`, not `font-black`, and holds the whole name;
  - the latest-report line renders under it with the header's `reportType` / `mainCreditorCui`;
  - the compact bar's name button has `truncate` and `title` = the name, and no county or population badges.
- [ ] **Step 2: Run, see them fail.** **Step 3: Implement** (scroll mechanics untouched). **Step 4: Pass.**
- [ ] **Step 5: Commit** `feat(entities): The entity header shows the whole name, the newest report's month, and a one-line bar (promoted from prototype entities/entity-header, variant clamp without the cap)`.

### Task 8: Integration, review, gates, notes

- [ ] Mock the limit-1 `budgetReports` read for `/entities/$cui` and `/primarie/$cui` in the integration fixtures; run
  entity-details, entity-exploration and public-institutions specs with CI's env on own ports: 0 api-guard lines.
- [ ] One Codex round (gpt-6.2-sol xhigh, `-s read-only`, web search off), rollout checked for no web search.
- [ ] Merge current dev; full gates under the lock; browser check at 360/768/1440 (scroll mechanics, node count).
- [ ] Pre-push note to root with the owner's word.
