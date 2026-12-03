# Public Enterprise Pages Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/public-enterprises/$cui` and `/public-enterprises/authorities/$cui` take the company page's design. The enterprise page gains its full years chart and the company money band, and runs from the big picture down to the detail.

**Architecture:** reuse the company profile's parts as they are (`CompanySectionBar`, `CompanySentence`, `CompanyBusinessBand`, `CompanyMoneyBand`, `HubFiguresBand plain arrow`). Restyle the enterprise and authority bands in place. The only new read is the existing `useProcurementSupplierSlice` hook, after hydration. Loaders, SSR reads, heads and cache headers don't change.

**Tech Stack:** TanStack Start (SSR) + Router file routes, React 19, TanStack Query, Lingui 6, Tailwind/shadcn, Vitest + Testing Library, Playwright integration (mock mode).

**Spec:** `docs/superpowers/specs/2026-12-03-public-enterprise-pages-design.md` (approved by the owner, 3 Dec 2026). Earlier decisions: `docs/design/public-companies/design.md` §12.4–12.9.

## Global Constraints

- Enterprise band order (owner, 3 Dec): Afacerea → Bani publici → Conducere → Control → Surse. Section ids: `afacerea`, `bani`, `conducere`, `control`, `surse`.
- Authority bar: Întreprinderile → Surse → Ce fac. A section the page doesn't show has no icon.
- No numbered „01 / …" band captions: pass no `index`.
- Figures use `HubFiguresBand … plain arrow`. Labels are in sentence case. Statuses are a small coloured mark plus plain text, never a tinted pill.
- No change to: route loaders, `api/public-enterprise-ssr.ts`, `api/authority-portfolio-server.ts`, heads (`lib/enterprise-head.ts`, `lib/authority-portfolio-head.ts`), cache headers, the route search schemas, or `portfolio-snapshot.json`.
- The company page and the NGO page don't change in look or behaviour. Their tests stay green and unedited.
- No new `import()`. Chart and money code ride the lazy route component (`deferred-chunk-on-preload-path`).
- No `window`/`document` during render. Whether a part shows is decided from server-rendered data.
- Never sum money across enterprises. A lane down is „not read", never „none". Write „<1 %", not „0 %".
- Lingui `t`/`<Trans>`, Romanian source. Fill ro and en for every new id. Keep only this work's ids in `messages.po`, restore `admin.po`/`pnrr.po`, add no new duplicate msgids, and leave no `routeTree.gen.ts` diff.
- Commits: conventional subject ≤50 chars, message in a file with `git commit -F`, no AI trailers. Local only, never push.
- Heavy steps (full vitest, build, integration) run under `flock -x /home/sysadmin/projects/agent-sessions/client-heavy.lock`, one lock per step. Check `free -g` first and wait while under 4 GB.
- `node_modules` is hard-linked: never `yarn install`/`yarn add`.

## Review Focus

1. An enterprise with no company record (`company` ready, value `null`) or an unread one: no Afacerea or money band from a missing model. The page says once that there's no company record, and the bar has no icon for an absent band.
2. An enterprise with no authority (`controlGroups` empty): no Control band, no Control icon, and the head says why once.
3. English (`?lang=en`) and 390 px: the bar with 5 icons fits or scrolls inside itself, with no sideways page scroll.
4. A supplier-slice read that fails or stays pending: only the band's names part shows the pending or failed state, and the sums from the profile still show.
5. A lane down at read time (AMEPIP or ANAF list): the restyled bands still say „not read", as today's tests do.

---

### Task 1: Enterprise page frame: bar, order, figures, no numbered captions

**Files:**
- Modify: `src/features/public-enterprises/components/enterprise/public-enterprise-page.tsx`
- Create: `src/features/public-enterprises/components/enterprise/enterprise-sections.ts`
- Modify: `src/features/public-enterprises/components/enterprise/enterprise-bands.tsx` (drop `index` props)
- Test: `src/features/public-enterprises/components/enterprise/public-enterprise-page.test.tsx`

**Interfaces:**
- Produces: `type EnterpriseSectionId = 'afacerea' | 'bani' | 'conducere' | 'control' | 'surse'` and `ENTERPRISE_SECTIONS: readonly { id: EnterpriseSectionId; label: () => string; icon: LucideIcon }[]`, in the spec's order. The labels are `Afacerea`, `Bani publici`, `Conducere`, `Control`, `Surse`. Pick icons from lucide in the spirit of `company-profile-sections.ts`.
- Produces: `enterpriseSections({ hasCompany, hasControl }): readonly EnterpriseSectionId[]` (pure). It drops `afacerea` when `!hasCompany` and `control` when `!hasControl`.

- [ ] **Step 1: Write the failing tests:**
  - `it('lists the bands in the owner's order')`: the bar's links are `#afacerea`, `#bani`, `#conducere`, `#control`, `#surse`, in that order, for the full fixture.
  - `it('drops the control icon with no authority')`
  - `it('drops Afacerea with no company record')`
  - `it('numbers no band')`: `queryByText(/0\d \//)` is null.
  - `it('sets the figures as plain text')`: the label „Cifra de afaceri, …" is in the DOM in sentence case. Assert the element's text, and assert it has no `uppercase` class.
- [ ] **Step 2: Run** `yarn vitest run src/features/public-enterprises/components/enterprise/public-enterprise-page.test.tsx`. Expected: the new cases FAIL.
- [ ] **Step 3: Implement.**
  - Replace `HomeSectionNav` with `CompanySectionBar` (`src/features/private-companies/components/company-section-bar.tsx`), resolving labels at render.
  - Render the bands in the new order (Afacerea and Bani are filled in Tasks 3–4; until then the existing `MoneyBand` sits at `bani`).
  - Pass `plain arrow` to `HubFiguresBand`.
  - Remove the `index()` helper.
- [ ] **Step 4: Run** the same test file. Expected: PASS, with the existing cases updated only where they asserted the old order or captions.
- [ ] **Step 5: Commit** `feat(enterprises): Company page bar and band order`.

### Task 2: Enterprise head in the company head's style

**Files:**
- Modify: `src/features/public-enterprises/components/enterprise/enterprise-hero.tsx`, and `enterprise-parts.tsx` (`StatusChips`)
- Test: `public-enterprise-page.test.tsx`

**Interfaces:**
- Consumes: `CompanySentence({ model })` and `CopyCui({ cui })` from `src/features/private-companies/components/profile/company-profile-head.tsx`.
- Keeps: `EnterpriseHero`'s props, except the five-year chart's inputs, which go.

- [ ] **Step 1: Write the failing tests:**
  - `it('opens on the company sentence then who controls it')`: with the full fixture, the head contains the company sentence text, then the authority's name as a link. The link goes to the portfolio when `hasPortfolio(authorityCui)`, else to the budget page.
  - `it('shows no chart in the head')`: no `svg[role="img"]` inside `header`.
  - `it('marks statuses with a shape and plain text')`: each source status renders an `aria-hidden` mark plus its text, and no element with the old tinted chip classes.
- [ ] **Step 2: Run** the test file. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Lay out the head as `CompanyProfileHead` does (way back, title, sentence, status marks, CUI with copy, „Pagina firmei").
  - Use `CompanySentence` when a company model exists; else today's sentence.
  - Keep today's control clause and links.
  - The source line becomes plain `text-xs text-muted-foreground`, not monospace.
  - Drop the five-year chart and its imports.
- [ ] **Step 4: Run** the test file. Expected: PASS.
- [ ] **Step 5: Commit** `feat(enterprises): Head in the company page style`.

### Task 3: Afacerea band: every year

**Files:**
- Modify: `public-enterprise-page.tsx`
- Test: `public-enterprise-page.test.tsx`

**Interfaces:**
- Consumes: `CompanyBusinessBand({ model })` from `src/features/private-companies/components/profile/company-business-band.tsx`. It renders `id="afacerea"` itself; check it, and wrap it only if it doesn't.

- [ ] **Step 1: Write the failing tests:**
  - `it('shows every statement year under Afacerea')`: the fixture's profile has years from 2008 to 2025. Assert the chart's data table („Vezi datele graficului") lists the first and last year.
  - `it('says once that there is no company record')`: with `company: { status: 'ready', value: null }`, there is no `#afacerea`, and the existing „Fără fișă de firmă…" text appears once on the page.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Render `CompanyBusinessBand` right after the figures when the model exists. The figures' turnover, net result and staff link to `#afacerea` (as `companyFigures(model, { business: 'afacerea', money: 'bani' })` already does). Remove the link to `/companies/$cui#afacerea` from the figures.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(enterprises): Every year of the statements`.

### Task 4: Bani publici: what it receives, then what it buys

**Files:**
- Modify: `public-enterprise-page.tsx` and `enterprise-bands.tsx` (`MoneyBand`)
- Test: `public-enterprise-page.test.tsx`

**Interfaces:**
- Consumes: `CompanyMoneyBand({ model, procurement, onGrain })` and `type ProcurementState` from `company-money-band.tsx`; `useProcurementSupplierSlice(cui)`; `toCompanyProcurementRead`, `paymentGrainsOf` and `effectiveGrain` from `src/features/private-companies/lib/company-procurement-read.ts`.
- The grain is `useState<CompanyPaymentGrain | undefined>`, local, with no address change.

- [ ] **Step 1: Write the failing tests** (mock `useProcurementSupplierSlice`):
  - `it('shows what it receives from the profile before the SEAP names arrive')`: slice pending. The band title „Contracte, achiziții și PNRR" and the per-year sums are present, along with the band's pending block.
  - `it('keeps the sums when the SEAP names fail')`: slice error. The sums show, and the band's own failed text and retry appear.
  - `it('switches the grain without touching the address')`: click the second grain tab. The tab is selected and `router.state.location.search` is unchanged.
  - `it('keeps what it buys after what it receives')`: the buyer part's „Ce cumpără direct" comes after the money band in DOM order.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Under `id="bani"`, render `CompanyMoneyBand` (when the model exists), then today's buyer part (categories, suppliers, link).
  - Build `ProcurementState` as `company-profile-page.tsx:144–155` does, with the grain from local state.
  - Remove today's one-line „Vinde instituțiilor" row, which the money band replaces.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(enterprises): Public money it receives and spends`.

### Task 5: Conducere, Control and Surse in the new look

**Files:**
- Modify: `enterprise-bands.tsx` (`AmepipBand` → section id `conducere`, title „Conducere"; keep its content), `ControlBand`, `StatusBand` (id `surse`), and `enterprise-parts.tsx` (labels)
- Test: `public-enterprise-page.test.tsx`

- [ ] **Step 1: Write the failing tests:**
  - `it('opens Conducere on the board's answers')`: under `#conducere`, the first rows are the newest form's FTE staff, board meetings, independent members, women members, pay package and dividend rate. „Toate valorile AMEPIP, pe ani" opens both tables.
  - `it('labels in sentence case')`: no element in the three bands carries the `MonoLabel` uppercase class.
  - `it('leads on to the company page')`: after Surse, a row of three links to `/companies/$cui` with hashes `activitati`, `litigii` and `registru` („Activități", „Litigii", „Registru"). It shows only when a company record exists.
  - Keep the existing lane-down tests („nu s-au putut citi") passing unchanged.
- [ ] **Step 2: Run.** Expected: FAIL on the new cases.
- [ ] **Step 3: Implement.**
  - Set captions and small labels as `text-xs text-muted-foreground` in sentence case instead of `MonoLabel`.
  - Keep the dates as plain text.
  - Keep every rule in §12.6–12.7 (fraction rule, form trap, facts said once).
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(enterprises): Board, control and sources restyled`.

### Task 6: Enterprise pending and not-found screens match

**Files:**
- Modify: `enterprise-pending.tsx`, `enterprise-states.tsx`
- Test: `src/routes/public-enterprises/-cui.lazy.test.tsx`

- [ ] **Step 1: Write the failing test** `it('pends with the new bar')`: the pending screen renders `CompanySectionBarPending` with the same five labels, the head's frame and the four figure placeholders. No five-year chart placeholder.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** The not-found screen gets the same head typography: sentence-case way back, no monospace kicker.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(enterprises): Pending screen in the new look`.

### Task 7: Authority page in the new look, CAEN names

**Files:**
- Modify: `src/features/public-enterprises/components/authority/{authority-portfolio-page,authority-hero,authority-bands,authority-parts,authority-pending,authority-states}.tsx`
- Create: `src/features/public-enterprises/lib/caen-division-name.ts`
- Test: `src/features/public-enterprises/lib/caen-division-name.test.ts`, `authority-portfolio-page.test.tsx`

**Interfaces:**
- Produces: `caenDivisionName(code: string): { readonly name: string | null; readonly differs: boolean }`, from `src/features/private-companies/lib/caen-divisions.ts` (Rev. 2) and `caen-rev3-divisions.ts` (Rev. 3), at the two-digit division. It returns `name` when both revisions give the same name; `{ name: null, differs: true }` when they differ; `{ name: null, differs: false }` when neither has the code.
- Authority section ids: `intreprinderi`, `surse`, `ce-fac`. `surse` only with disagreements, `ce-fac` only from five enterprises on, as today.

- [ ] **Step 1: Write the failing tests:**
  - `caenDivisionName`: one division whose name is identical in both tables, one whose name differs, and an unknown `'00'`. The implementer picks the real codes from the two tables and names them in the test.
  - Authority page:
    - `it('lists the bands in the bar')`, for both the full fixture and the small one (no `surse`, no `ce-fac`).
    - `it('numbers no band')`.
    - `it('names a CAEN division where both revisions agree')`: the activity band shows „61 · <name>" for an agreeing code. For a differing code it shows the code with „denumiri diferite".
    - `it('marks the list's word with a shape and plain text')`.
- [ ] **Step 2: Run** both files. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Use `CompanySectionBar` with icons.
  - Figures get `plain arrow`.
  - Table headers and labels go to sentence case, with no `MonoLabel`.
  - The source panel stays, restyled.
  - The pending screen matches.
  - The table's order and filter stay in the address exactly as in §12.9.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(enterprises): Authority page in the new look`.

### Task 8: Catalogs, integration, gates, browser

**Files:**
- Modify: `src/locales/{ro,en}/messages.po` (extract), `tests/integration/public-enterprise-page.spec.ts`, `tests/integration/public-enterprise-authority.spec.ts`

- [ ] **Step 1: Run** `yarn i18n:extract`.
  - Fill ro and en for each new id (the extract prefills en with Romanian).
  - Run `git restore src/locales/*/admin.po src/locales/*/pnrr.po`.
  - Check that the duplicate-msgid count is unchanged from origin/dev.
- [ ] **Step 2: Update the integration specs:**
  - The new bar order.
  - The years band is present.
  - The money band's sums are present with the supplier slice mocked.
  - No sideways scroll at 390.
  - Record only a missing mock read (`SSR_API_MODE=record`), then `git checkout` every other rewritten fixture.
- [ ] **Step 3: Run each gate under the lock** (`flock -x /home/sysadmin/projects/agent-sessions/client-heavy.lock …`):
  - `yarn run check`.
  - vitest for `src/features/public-enterprises`, `src/routes/public-enterprises`, `src/features/private-companies`, `src/features/ngos`.
  - The CI Build step: `yarn build && yarn build:validate && node scripts/check-built-cookie-render.mjs && node scripts/check-built-page-cache-headers.mjs`, with `CI=true NODE_OPTIONS='--max-http-header-size=64384 --max-old-space-size=3072' VITE_API_URL=https://dev-chronos-api.transparenta.eu VITE_APP_VERSION=local VITE_APP_NAME=Transparenta VITE_APP_ENVIRONMENT=ci`.
  - The integration specs for public enterprises, companies and NGOs, with `CI=true E2E_MODE=mock PLAYWRIGHT_APP_PORT=3051 PLAYWRIGHT_SSR_API_PORT=3316` plus the same `VITE_*` env (`VITE_APP_VERSION=1.0.0-ci`).
  - Expected: all green. Report the lazy route chunk sizes for both routes before (origin/dev build) and after.
- [ ] **Step 4: Run the CNP scan:** `python3 -I /tmp/claude-1000/-home-sysadmin-projects-devostack-hack-for-facts-eb-client/328c89b6-c0b4-422c-a6c4-5ebbfa74c05c/scratchpad/cnp-scan.py origin/dev HEAD`. Expected: clean.
- [ ] **Step 5: Do the browser check** on a production build or the dev server.
  - Pages: Hidroelectrica 13267213, 11054529, 16054368, plus a small local, an inactive and a held-value enterprise; authorities 4267117, 13633330 and one small authority.
  - Conditions: 390, 360, 320, 844×390 and 1280; RO/EN; light/dark.
  - Check for console errors, sideways scroll and layout shift. Run the hydration survivor-count detector against origin/dev.
  - Save before/after screenshots to `.tmp/public-enterprise-shots/`.
- [ ] **Step 6: Commit** `test(enterprises): Specs and catalogs for the redesign`.
- [ ] **Step 7: Start the owner's dev server.** Run the worktree's dev server in tmux `public-enterprises` on 127.0.0.1:3008 (`yarn dev --mode chronos-server --host 127.0.0.1 --port 3008 --strictPort`), served at https://zeus-agents-01.basa-discus.ts.net:3008. Check that it answers 200 and leave it running.
