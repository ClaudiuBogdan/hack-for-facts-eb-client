# Entity page: public enterprises and PNRR views — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Promote the approved `/development/entities/entity-views` prototype to the real `/entities/$cui` (and `/primarie/$cui`) page: two cards after „Instituții subordonate", two new views, menu and „Vezi mai mult" entries.

**Architecture:** A small `connected/` module beside the page component holds the reads (portfolio file, live PNRR), the pure helpers and the cards and views, promoted from the prototype files. The page component (CEAP, `challenge-entity-analysis-page.tsx`) only adds two view values, two menu entries (shown when there is data), two `lazy()` views in its switch, and one deferred cards section after the subordinates. Everything new is a client read after hydration; nothing holds the server render.

**Tech Stack:** TanStack Start/Router, TanStack Query, React 19, Tailwind/shadcn, Lingui, Vitest + Testing Library, Playwright integration (ssr-api harness).

**Spec:** `docs/superpowers/specs/2026-12-03-entity-views-design.md` (owner-approved; the prototype in `src/development/prototypes/entities/entity-views*` and its `RATIONALE.md` are the approved look).

## Global Constraints

- Each source its own card, stacked one after another, full width, right after „Instituții subordonate"; never side by side (owner).
- No data, no card and no menu entry; a card whose read fails is hidden (owner: "If it doesn't have data, don't show"); inside a view a failed read says „nu s-a putut citi acum" with a retry, never a zero.
- A PNRR release that abstains hides the card and the menu entry.
- Counts for enterprises, never money summed across enterprises; one beneficiary's PNRR sums are its own.
- Compact views with links out: „Analiza completă" → `/public-enterprises/authorities/$cui`, „Toate proiectele" → `/pnrr/organizatii/$cui`.
- No new API; no SSR read; the views load only when opened (`lazy()` in CEAP like the existing views); the cards' code loads behind `DeferredSectionGate` with no reserved room (they sit below the fold).
- New style: sentence-case labels, status marks (dot + plain text), plain `text-xs` notes, no mono capitals; Lingui `t`/`<Trans>`, Romanian source, ro and en filled by hand (only this work's ids; restore `admin.po`/`pnrr.po`; no `routeTree.gen.ts` noise).
- The prototype's „nou" tag, picker, `?fail=` and stand-ins are not promoted.
- Repo is public: no valid 13-digit personal code in code or fixtures.

## Review Focus

1. An entity that is not an authority and not a PNRR beneficiary (most of the ~13k entities): no extra read beyond the PNRR presence check, no card, no menu entry, the page unchanged.
2. `?view=pnrr` or `?view=public-enterprises` on an entity that has none (a shared or stale link): the view says there is nothing to show and offers the main view; never a blank page or a crash.
3. The PNRR release status failing or abstaining while the facets would answer: no card, no entry.
4. `/primarie/$cui` (same component): the new views and cards work there too, with that route's search contract (the view value validates; no 307/500).
5. A client navigation from the main view to a new view and back (and browser back/forward): the menu and the active view follow the address.

---

### Task 1: View values, labels, icons

**Files:**
- Modify: `src/features/challenges/schemas/challenge-entity-analysis-route-search-schema.ts:22-28` (add `'public-enterprises'`, `'pnrr'` before `'profile'`)
- Modify: `src/features/challenges/components/analysis/challenge-entity-view-menu.tsx:14-20` (`VIEW_ICONS`: `'public-enterprises': Factory`, `pnrr: FileStack`)
- Modify: `challenge-entity-analysis-page.tsx:339-354` (`CHALLENGE_ENTITY_VIEW_LABELS`: ro „Întreprinderi publice", „PNRR"; en "Public enterprises", "PNRR")
- Modify: `src/features/entities/page-core/route-adapters/entities-entity-route-adapter.ts:32-47` (map both values to themselves) and `src/components/entities/validation.ts:15-18` (describe text)
- Test: the schema's and the adapter's existing tests (find with `rg -l "CHALLENGE_ENTITY_ANALYSIS_VIEW_VALUES|entities-entity-route-adapter" src --glob '*.test.*'`)

**Interfaces:** Produces `ChallengeEntityAnalysisView` including `'public-enterprises' | 'pnrr'`.

- [ ] Step 1: tests: `?view=pnrr` and `?view=public-enterprises` normalise to themselves through the adapter and the schema; an unknown value still falls back to `main-info`. Run them: FAIL.
- [ ] Step 2: add the values, labels, icons, adapter entries, describe text. Run: PASS; `yarn -s vitest run` on the touched tests.
- [ ] Step 3: commit `feat(entities): Views for enterprises and PNRR`.

### Task 2: Reads and helpers (`connected/entity-connected-data.ts`)

**Files:**
- Create: `src/features/challenges/components/analysis/connected/entity-connected-data.ts` (+ `.test.ts`)

**Interfaces:**
- Produces: `type ReadState<T> = { kind: 'loading' } | { kind: 'none' } | { kind: 'error'; retry: () => void } | { kind: 'ready'; data: T }`; `type EnterprisesModel`, `useEntityEnterprises(cui: string): ReadState<EnterprisesModel>`; `type PnrrModel`, `useEntityPnrr(cui: string): ReadState<PnrrModel>`; `largestProjects`, `pnrrTone`, `pnrrStatusLabel`, `orderStatuses`, `sumDecimals` — promoted from `entity-views.data.ts` as they are, with query keys moved out of `['development', …]` (`['entities', cui, 'connected', 'portfolio' | …]`; the PNRR hooks keep their own keys).

- [ ] Step 1: tests (pure): `sumDecimals(['5726071.119999999', '0.01'])` → `'5726071.13'`; `pnrrTone('FINALIZAT')` → `'done'`, `('ÎN IMPLEMENTARE (sub 30%)')` → `'early'`, `('ÎN IMPLEMENTARE')` → `'running'`, `('x')` → `'unknown'`; `pnrrStatusLabel('ÎN IMPLEMENTARE (sub 30%)')` → `'În implementare (sub 30%)'`; `orderStatuses` puts done, running, early, unknown, then by count; `largestProjects` puts rows without a value last. Hook tests with a QueryClient wrapper and mocked API modules: no portfolio (`hasPortfolio` false) → `none` and no fetch; a portfolio with zero enterprises → `none`; a fetch error → `error`; facets `totalCount: 0` → `none`; release `state: 'abstained'` → `none`; status error → `error`. Run: FAIL.
- [ ] Step 2: promote the module. Run: PASS.
- [ ] Step 3: commit `feat(entities): Read enterprises and PNRR by CUI`.

### Task 3: Cards after the subordinates

**Files:**
- Create: `connected/entity-connected-parts.tsx` (`StatusMark`, `TallyBar`, `CardFigures`, `ConnectedCard` from the prototype's `parts.tsx`, minus `FreshTag`, `ViewMenu`, `ViewNavigator`), `connected/entity-enterprises-card.tsx`, `connected/entity-pnrr-card.tsx`, `connected/entity-connected-cards.tsx` (+ `.test.tsx`)
- Modify: CEAP main-info, right after `<ChallengeEntitySubordinatesSection …/>` (~3423-3450): `<DeferredSectionGate fallback={null}><DeferredEntityConnectedCards cui={entityCui} locale={locale} onOpenView={handleViewChange} /></DeferredSectionGate>` with `DeferredEntityConnectedCards = lazy(() => import('./connected/entity-connected-cards')…)`

**Interfaces:** Consumes Task 2's hooks. Produces `EntityConnectedCards({ cui, onOpenView }: { cui: string; onOpenView: (view: 'public-enterprises' | 'pnrr') => void })`.

- [ ] Step 1: tests: with both reads ready the section renders the enterprises card then the PNRR card, in that DOM order, as siblings in one column (no grid classes), each with its „Vezi …" button calling `onOpenView` with its view; `none` or `error` hides that card (and the section renders nothing when both are hidden); `loading` renders nothing for that card; the enterprises card shows counts only (no lei sum across enterprises). Run: FAIL.
- [ ] Step 2: promote the cards (prototype `enterprises.tsx`/`pnrr.tsx` card parts, `family.tsx`'s order). Run: PASS. `src/routes/-route-tree-weight.test.ts` still PASS.
- [ ] Step 3: commit `feat(entities): Enterprise and PNRR cards on the page`.

### Task 4: The two views and the menu entries

**Files:**
- Create: `connected/entity-enterprises-view.tsx`, `connected/entity-pnrr-view.tsx` (+ tests), `connected/use-entity-connected-presence.ts`
- Modify: CEAP: two `lazy()` views (`DeferredEntityEnterprisesView`, `DeferredEntityPnrrView`) and two `case`s in `renderActiveView` (~2916) inside `<Suspense fallback={<EntityViewContentFallback />}>`; `availableViews` (~2602) adds `public-enterprises` when `hasPortfolio(entityCui)` and `pnrr` when the presence hook says the release lists projects for the CUI, both before `profile`.

**Interfaces:** Produces `useEntityConnectedPresence(cui): { readonly enterprises: boolean; readonly pnrr: boolean }` (enterprises: `hasPortfolio`, synchronous; pnrr: release status + facets `totalCount > 0`, false while loading or failed). Views: `EntityEnterprisesView({ cui })`, `EntityPnrrView({ cui })`.

- [ ] Step 1: tests: the enterprises view shows the four counts, the list (name linked to `/public-enterprises/$cui`, status mark, turnover, net result, staff), the snapshot date and „Analiza completă" → `/public-enterprises/authorities/$cui`; the PNRR view shows the totals, projects by status, the largest projects and „Toate proiectele" → `/pnrr/organizatii/$cui`; a failed read inside a view says „nu s-a putut citi acum" and retries; a view opened for an entity with no data says so and offers the main view (Review Focus 2). CEAP test: `availableViews` (via the navigator's links) lists „Întreprinderi publice" only with a portfolio and „PNRR" only with projects (Review Focus 1, 3). Run: FAIL.
- [ ] Step 2: promote the views; wire CEAP. Run: PASS, plus the CEAP and header tests.
- [ ] Step 3: commit `feat(entities): Enterprise and PNRR views`.

### Task 5: Catalogs, integration, gates, browser

**Files:**
- Modify: `src/locales/{ro,en}/messages.po` (this work's ids only, by hand; check every English msgstr)
- Modify/record: entities integration specs' ssr-api fixtures for the new browser reads (PNRR status/facets/projects for the CUIs the specs open), recorded alone (`SSR_API_MODE=record` on one spec), every other rewritten fixture restored, disclosure keys checked against the committed snapshot
- Test: `tests/integration/entities*.spec.ts`, `primarie*.spec.ts`

- [ ] Step 1: catalogs; `yarn run check` under the heavy lock.
- [ ] Step 2: unit suites (`src/features/challenges`, `src/features/entities`, `src/routes`), CI Build step, the entities/primarie integration specs on own ports (3053/3317) under the lock; fix, record a missing read alone.
- [ ] Step 3: browser check on a dev server (chronos-server): Sibiu 4270740, Bucharest 4267117, ASSMB 25502860, Tribunalul Sibiu 4406347, also via `/primarie/4270740`; 390/1280, RO/EN, light/dark; no sideways scroll, no console errors, hydration survivors vs the same page on origin/dev, CLS on the main view; client navigation to each view and back (Review Focus 5). Report the entity route's lazy chunk size before/after.
- [ ] Step 4: delete the prototype? No (memory `keep-prototypes`): keep it. Commit `test(entities): Catalogs and specs for the new views`.

### Task 6: Review and publish

- [ ] Final review: Opus subagent (code-reviewer.md, review package) + Sol (≤2 rounds); one fix pass, TDD per fix.
- [ ] Publish by merge (memory `publish-by-merge`): an integration of this branch, `feat/public-enterprise-pages-20261203` and origin/dev; rerun check + unit + CI Build + the touched integration specs on the merge; CNP scan; pre-push note to root; push the explicit SHA after root's OK; the dev deploy (pin + Argo sync) is root's.
