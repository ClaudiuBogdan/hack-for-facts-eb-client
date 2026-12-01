# Company profile SEO, SSR and agent readiness: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** bring `/companies/$cui` up to the reference model (contract C1–C14) as the owner approved it on 2026-11-30.

**Architecture:** reuse the `/entities` pilot's blocks: `buildRouteHead`, the markdown registry in `src/server/agent/`, `useWebMcpTools`, the SSR deadline, and `createInFlightCap`. The route file stays light, because it is in every route's entry chunk. The loader (server path only) computes a small SEO snapshot through dynamic imports, and the head reads only that snapshot. One switch, `isCompanyProfileOpen(profile)`, decides indexing, JSON-LD, markdown and tools.

**Tech stack:** TanStack Start (SSR, file routes), TanStack Query, Zod 4, Lingui, Vitest, Playwright (integration with recorded SSR API).

**Spec:** `docs/seo-agent-readiness/companies-profile-plan.md` (c04a787c4), together with `docs/seo-agent-readiness.md`.

## Global Constraints

- The switch is open only when `registry.registry.state === 'published'` and `registry.profile?.legalPersonEligibility === 'ELIGIBLE'`. Everything else is closed, including a missing field, a null profile, and an API that refuses the field.
- Closed means `noindex,follow`, no canonical, `og:url` or hreflang, no route `og:*`/`twitter:*`, no JSON-LD, no markdown (`covers()` false), and no WebMCP tools. The HTML body is unchanged.
- The closed title is `Profil firmă — CUI <cui> — Transparenta.eu` (en: `Company profile — CUI <cui> — Transparenta.eu`). The closed description is `Profilul firmei în registrul ONRC și datele fiscale publice ANAF.` (en: `The company's profile in the ONRC registry and ANAF's public fiscal data.`).
- The open title is `<h1 name> — CUI <cui> — Transparenta.eu`, built with the same name function the profile's h1 uses (`company-profile-head.tsx`), so the title reads `OMV Petrom SA`, not the registry's `OMV PETROM SA`.
- Descriptions are at most 160 characters (`clampDescription`) and in the request's language through `translatorFor(locale)`. Lingui ids are this branch's own. Tell root before `yarn i18n:extract`. Write ro and en by hand.
- A CUI is 1–10 digits after removing `RO`/`ro`, surrounding spaces and leading zeros. Anything else is a 404 before any read, and no head, title or log carries the raw value.
- The page stays `private, no-store` (the layout's headers, `DA_ROUTE_CACHE`). A timed-out SSR read answers **503** with `Cache-Control: no-store` and `Retry-After: 5`.
- Public money: PNRR commitments are never summed with payments.
- **Withheld direct purchases** (procurement-da-client's `CompanyDirectPart.withheld`): the profile and the markdown say nothing about the firm's direct purchases. No "none", no count, no breakdown.
- The markdown payer read runs only for markdown requests:
  - its own in-flight cap of `perPodInFlight(env.VITE_APP_ENVIRONMENT)`, held in one constant so it can switch to the award probe's shared slots if procurement-da-api says so;
  - a deadline of 1,500 ms (to be revised by procurement-da-api's answer);
  - no retries;
  - on busy, timeout or failure the section says "nu a putut fi citită acum" (en: "could not be read just now").
- No street address, no representatives, no CNP, no `foundingDate`, and no field the page doesn't print in any head, JSON-LD, markdown or tool output.
- Heavy runs (`yarn run check`, full vitest, build, integration, commit) run under `flock -x /home/sysadmin/projects/agent-sessions/client-heavy.lock`. Use `yarn run check`, never `yarn check`.
- Commits use conventional subjects of 50 characters or fewer, with no AI trailers. Merge, never rebase.

## Review Focus

1. **A closed profile reached by client-side navigation.** The head is `{}` (no loader profile), but the page and its tools must still stay closed. The tools read the switch from the profile the page shows, not from loader data. Test: Task 7, "registers no tools for a closed profile shown after client navigation".
2. **An API that refuses `legalPersonEligibility`** (server `main`). The profile must still load and read as closed, never error. Test: Task 3, "retries without the eligibility field and reads closed".
3. **A 13-digit code** (`/companies/1234567890123`, `/companies/RO1234567890123`). It answers 404 with no code in the title or in the not-found tab title. Tests: Task 1, "rejects more than 10 digits", and Task 4, "not-found title carries no long code".
4. **A withheld supplier code in markdown**: no "none" or zero for direct purchases. Test: Task 6, "says nothing about direct purchases when withheld".
5. **The registry withdrawn while the page is open.** The tools answer with nothing once the page hides the company. Test: Task 7, "answers nothing once the page shows no company".

---

### Task 1: CUI spelling: 301, 404, no echo

**Files:**
- Modify: `src/features/private-companies/lib/normalize-company-cui.ts`
- Modify: `src/routes/companies.$cui.tsx` (add `beforeLoad`), `src/routes/companies.$cui.lazy.tsx:20-28`
- Test: `src/features/private-companies/lib/normalize-company-cui.test.ts`, `src/routes/-companies.$cui.test.ts`

**Interfaces:**
- Produces: `canonicalCompanyCui(raw: string): { readonly kind: 'canonical'; readonly cui: string } | { readonly kind: 'redirect'; readonly cui: string } | { readonly kind: 'invalid' }`. `normalizeCompanyCui(value): string | null` stays, built on it (`canonical` and `redirect` both give `cui`).

- [ ] **Step 1: Write the failing tests**
  - `canonicalCompanyCui('1590082')` → `{ kind: 'canonical', cui: '1590082' }`.
  - `'RO1590082'`, `'ro1590082'`, `' 1590082'`, `'01590082'` → `{ kind: 'redirect', cui: '1590082' }`.
  - `'abc'`, `'0'`, `''`, `'12345678901'` (11 digits), `'1234567890123'`, `'RO1234567890123'` → `{ kind: 'invalid' }`. Name: "rejects more than 10 digits".
  - Route test: `beforeLoad` with `params.cui = 'RO1590082'` and `?plati=contracte` throws a redirect with `statusCode: 301` to `/companies/1590082?plati=contracte`. With `'1234567890123'` it throws `notFound()`.
- [ ] **Step 2:** Run `npx vitest run src/features/private-companies/lib/normalize-company-cui.test.ts src/routes/-companies.\$cui.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `canonicalCompanyCui`, and a `beforeLoad` that 301s on `redirect` and throws `notFound()` on `invalid`, following `canonicalEntityCui`'s route use in `src/routes/entities.$cui.tsx`. In the lazy not-found, the tab title is `buildPrivateCompanyNeutralTitle(companyCui)` only when `companyCui` is non-null. Otherwise it is the generic not-found title (`t\`Firmă negăsită\``) and never the raw param.
- [ ] **Step 4:** Rerun. Expected: PASS.
- [ ] **Step 5: Commit** `fix(companies): Redirect CUI spellings, refuse long codes`.

### Task 2: Search schema without `masura`; the variant rule

**Files:**
- Modify: `src/schemas/private-company-profile-search.ts`, `src/schemas/private-company.ts:493` (the re-export)
- Create: `src/features/private-companies/seo/company-profile-variants.ts`
- Test: `src/schemas/private-company-profile-search.test.ts`, `src/features/private-companies/seo/company-profile-variants.test.ts`

**Interfaces:**
- Produces:
  - `privateCompanySearchSchema` becomes `lazySchema(() => z.object({ plati }), { dropUnreadableKeys: true })`;
  - `COMPANY_FINANCIAL_MEASURES` / `CompanyFinancialMeasure` are removed;
  - `isCompanyProfileStateVariant(search: PrivateCompanySearchState): boolean`, true when `plati` is set.

- [ ] **Step 1: Write the failing tests**
  - `parsePrivateCompanySearch({ masura: 'profit' })` has no `masura` key.
  - `{ plati: 'achizitii-directe' }` is kept.
  - `{ plati: 10 }` → `plati: undefined`.
  - `isCompanyProfileStateVariant({ plati: 'contracte' })` is true; `({})` is false.
  - Route test: `beforeLoad` with raw `?plati=x` redirects to the address without `plati` (`droppedSearchKeys`).
- [ ] **Step 2:** Run the two test files. Expected: FAIL.
- [ ] **Step 3: Implement.** Delete the measure constants. `grep -rn COMPANY_FINANCIAL_MEASURES src` must return nothing. Add the `droppedSearchKeys` redirect in the same `beforeLoad` as Task 1 (as `src/routes/primarie/$cui/index.tsx:111-120`).
- [ ] **Step 4:** Rerun. Expected: PASS.
- [ ] **Step 5: Commit** `refactor(companies): Drop the unused measure key`.

### Task 3: `legalPersonEligibility` in the profile, and the switch

**Files:**
- Modify: `src/features/private-companies/api/graphql/company-registry-graphql.ts:49-57`, `src/features/private-companies/api/graphql/company-queries.ts:75-196`, `src/features/private-companies/api/private-company-api.live.ts:117-160`, `src/schemas/private-company-registry.ts:81-89`
- Create: `src/features/private-companies/seo/company-profile-access.ts`
- Test: `src/features/private-companies/api/private-company-api.live.test.ts`, `src/features/private-companies/seo/company-profile-access.test.ts`

**Interfaces:**
- Produces:
  - `companyRegistryCuiProfileSchema.legalPersonEligibility: z.enum(['ELIGIBLE','EXCLUDED','UNRESOLVED']).nullish()`;
  - `registryEvidenceFields(eligibility: boolean): string`, which replaces the constant;
  - `companyProfileQuery(shape, main, eligibility = true)`;
  - `isPreEligibilityApiError(error: unknown): boolean`;
  - `isCompanyProfileOpen(profile: Pick<PrivateCompanyProfile, 'registry'> | null | undefined): boolean`.

- [ ] **Step 1: Write the failing tests**
  - `isCompanyProfileOpen` is true only for `state: 'published'` + `ELIGIBLE`. It is false for `EXCLUDED`, `UNRESOLVED`, a missing field, `profile: null`, `state: 'withdrawn'`, and `null`/`undefined`.
  - Live fetch: when the first `ask` rejects with a GraphQL error `Cannot query field "legalPersonEligibility" on type "CompanyRegistryCuiProfile"`, the next `ask` sends a document without that field, and the mapped profile reads closed. Name: "retries without the eligibility field and reads closed".
  - The current document contains `legalPersonEligibility`.
- [ ] **Step 2:** Run both test files. Expected: FAIL.
- [ ] **Step 3: Implement.** The refusal retry wraps the existing five-document chain once: try with eligibility, and on `isPreEligibilityApiError` rerun the same chain with `eligibility: false`. Keep the field `nullish`, because recorded fixtures predate it. Edit no other session's fixture or mock.
- [ ] **Step 4:** Rerun, then `npx vitest run src/features/private-companies src/features/procurement src/features/public-enterprises`. Expected: PASS (other pages' mocks still parse).
- [ ] **Step 5: Commit** `feat(companies): Read the legal-person eligibility`.

### Task 4: SSR deadline, request origin and the head

**Files:**
- Create: `src/lib/ssr/degraded-response.ts`, which moves `markEntityPageResponseDegraded` and `createEntityPageDegradedHeaders` here as `markResponseDegraded` / `createDegradedHeaders`, plus `readRequestOrigin` (from `readEntityPageRequestOrigin`). The entity module re-exports the old names.
- Create: `src/features/private-companies/seo/company-seo-snapshot.ts`
- Modify: `src/lib/page-head.ts` (option `social?: boolean`, default true), `src/features/private-companies/seo/private-company-seo.ts`, `src/routes/companies.$cui.tsx`, `src/features/private-companies/components/profile/company-profile-page.tsx:91` (the title call only)
- Test: `src/features/private-companies/seo/private-company-seo.test.ts`, `src/lib/page-head.test.ts`, `src/routes/-companies.$cui.test.ts`

**Interfaces:**
- Consumes: `isCompanyProfileOpen` (Task 3), `isCompanyProfileStateVariant` (Task 2).
- Produces:
  - `CompanySeoSnapshot = { cui; name; open; sentence: string | null; latest: { year; turnover: number | null; employees: number | null } | null; county: string | null; onrcNumber: string | null }`;
  - `buildCompanySeoSnapshot(profile: PrivateCompanyProfile, translator): CompanySeoSnapshot`;
  - `buildPrivateCompanyRouteHead({ seo, locale, siteUrl, search }): ReturnType<typeof buildRouteHead>`;
  - `buildPrivateCompanyDocumentTitle({ cui, name, open }, translator): string`;
  - loader data gains `siteUrl?: string`, `seo?: CompanySeoSnapshot`, `ssrStatus?: 'complete' | 'timed-out'`.

- [ ] **Step 1: Write the failing tests**
  - Open Petrom-like snapshot, `ro`: the title is `OMV Petrom SA — CUI 1590082 — Transparenta.eu`, the description is at most 160 characters, and there is one canonical `…/companies/1590082`, hreflang ro/en/x-default, `og:locale` `ro_RO`, robots `index,follow`, a `markdownAlternate` link, and JSON-LD `WebPage` + `Organization` with `taxID: '1590082'` and `address.addressRegion` but no `streetAddress` and no `foundingDate`.
  - `en`: the description is in English.
  - Variant `{ plati: 'contracte' }`: `noindex,follow`, no canonical, no `og:url`, no hreflang.
  - Closed snapshot: the title is `Profil firmă — CUI 33741620 — Transparenta.eu`, the description is the generic sentence with no name, robots `noindex,follow`, no `og:title`/`og:description`/`twitter:*`, no JSON-LD, and no markdown link.
  - Description overflow: with a long sentence the place is dropped first, then the figures, and a figure is never cut.
  - `buildRouteHead({ …, social: false })` emits no `og:*`/`twitter:*`.
  - Route: `head` with no loader data returns `{}` (name: "not-found title carries no long code" also checks `/companies/1234567890123` → `{}`). A loader past the deadline returns `ssrStatus: 'timed-out'`, and `headers` give `no-store` + `Retry-After: 5`.
- [ ] **Step 2:** Run the three test files. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - The loader wraps the release seed and the profile read in `settleWithinDeadline(createEntityPageSsrDeadline())`. On `timed-out` it calls `markResponseDegraded()` and returns `{ cui, ssrStatus: 'timed-out' }`. Only the API's `null` is `notFound()`.
  - The snapshot module is imported dynamically in the loader. The head imports only `buildPrivateCompanyRouteHead` and `buildRouteHead`.
  - The description's figures are the latest **filed** year's turnover and employees, formatted as the page's KPI cards format them. No public-money figure in the description.
- [ ] **Step 4:** Rerun the tests. Then run `yarn build` (locked) and compare the entry chunk with the baseline (829,549 B raw / 252,668 B gzip). Expected: PASS, and the entry chunk grows by no more than the head builder's text.
- [ ] **Step 5: Commit** `feat(companies): Profile head, deadline and JSON-LD`.

### Task 5: Body without JavaScript

**Files:**
- Create: `src/features/private-companies/components/profile/company-money-table.tsx`
- Modify: `src/features/private-companies/components/profile/company-money-band.tsx:175-280`, `src/features/private-companies/components/profile/company-years-band.tsx:270`
- Test: `src/features/private-companies/components/profile/company-money-table.test.tsx`, `company-years-band.test.tsx`

**Interfaces:**
- Consumes: `CompanyProfileModel['money']` (`byYear`, `openYear`).
- Produces: `CompanyMoneyTable({ money }: { readonly money: CompanyProfileModel['money'] })`.

- [ ] **Step 1: Write the failing tests**
  - The table renders inside a closed `<details>`, with a `<caption>`, one row per `byYear` entry, columns year / contracts / direct purchases / other receipts (lei), and the `openYear` row labelled `(parțial)`.
  - The SEAP frame's accessible text names what loads ("Plătitorii din SEAP se încarcă în pagină…").
  - Each statement-year button's accessible name contains its visible text, for example `2025 ANAF` (CSEO-027).
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3: Implement** the table after the chart in `MoneyChart`'s figure (the `EntityFinancialTrendsTable` pattern, collapsed). The years-band `aria-label` keeps the visible year and publisher first, for example `t\`${year} ${publisher}: bilanțul pe ${year}\``.
- [ ] **Step 4:** Rerun. Expected: PASS.
- [ ] **Step 5: Commit** `feat(companies): Public-money table in the HTML`.

### Task 6: Markdown renderer, payer extras, discovery

**Files:**
- Create: `src/features/private-companies/agent/company-markdown.ts`, `src/features/private-companies/agent/company-markdown-extras.ts`, `src/routes/ai/companies-parameters[.]json.ts`
- Modify: `src/server/agent/markdown-response.ts:46` (registry entry), `src/server/agent/representation.ts:59` (`/^\/companies\/[^/.]+$/u`), `public/llms.txt:28`
- Test: `src/features/private-companies/agent/company-markdown.test.ts`, `company-markdown-extras.test.ts`, `src/server/agent/markdown-response.test.ts`, `src/routes/ai/-companies-parameters.test.ts`

**Interfaces:**
- Consumes: loader data from Task 4 (`profile`, `seo`, `siteUrl`), `isCompanyProfileOpen`, `fetchCompanyProcurement`, and `CompanyDirectPart.withheld` (procurement-da-client's commit, merged before Step 3 of the extras).
- Produces:
  - `hasCompanyMarkdown(loaderData): boolean`, which is `seo?.open === true && profile` present;
  - `loadCompanyMarkdownExtras({ loaderData }): Promise<CompanyMarkdownExtras>`, where `CompanyMarkdownExtras = { payers: { status: 'ok'; read: CompanyProcurementRead } | { status: 'withheld' } | { status: 'unreadable' } }`;
  - `renderCompanyMarkdown(input): string`.

- [ ] **Step 1: Write the failing tests**
  - Front matter has `title`, `description`, `url`, `canonical`, `language`, `cui`, `currency: RON`, `retrieved`.
  - Every filed year appears in one table with turnover / net result / employees and the publisher, with gaps kept as `—`.
  - The public-money table has PNRR commitments in their own column, and no total adds them to payments.
  - The full CAEN list is present.
  - `|` and `]` in a name are escaped (`mdText`).
  - The output holds no street, no representative and no `organizationId`.
  - A closed profile: `hasCompanyMarkdown` is false. `markdown-response` gives the negotiated request HTML and `.md` the markdown 404, and the HTML has no markdown `Link` header.
  - Extras: a busy cap → `unreadable`. A deadline past 1,500 ms → `unreadable`. A withheld direct part → `withheld`, and the render says nothing about direct purchases. Name: "says nothing about direct purchases when withheld".
  - The parameters JSON contains `plati` and not `masura`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3: Implement** after `renderEntityMarkdown`'s structure. The extras use `createInFlightCap('company markdown payers', perPodInFlight(env.VITE_APP_ENVIRONMENT))` held in one exported constant, plus an `AbortSignal.timeout(1500)` and no retry. The llms.txt line adds: "a company page answers in markdown (`/companies/{cui}.md`) and has read-only WebMCP tools; parameters: `/ai/companies-parameters.json`".
- [ ] **Step 4:** Rerun. Expected: PASS.
- [ ] **Step 5: Commit** `feat(companies): Profile markdown for agents`.

### Task 7: WebMCP tools, and withheld direct purchases on the page

**Files:**
- Create: `src/features/private-companies/agent/company-webmcp-tools.ts`
- Modify: `src/features/private-companies/components/profile/company-profile-page.tsx` (one `useWebMcpTools(...)` call), `company-money-band.tsx` (the withheld state)
- Test: `src/features/private-companies/agent/company-webmcp-tools.test.ts`, `company-money-band.test.tsx`

**Interfaces:**
- Consumes: `isCompanyProfileOpen`, `buildCompanyProfileModel`, `ProcurementState` (page), `WebMcpTool`, `useWebMcpTools`.
- Produces: `buildCompanyWebMcpTools(context: { readonly shown: PrivateCompanyProfile | null; readonly procurement: ProcurementState; readonly search: PrivateCompanySearchState; readonly choose: (patch) => void; readonly locale }): readonly WebMcpTool[]`. Its tools are `get_company_summary`, `get_company_financials`, `get_company_public_money` and `show_company_payments`, with `readOnlyHint` on the three readers and `untrustedContentHint` where names appear.

- [ ] **Step 1: Write the failing tests**
  - An open profile gives four tools with valid names of at most 30 characters and descriptions of at most 500.
  - A closed profile gives `[]` (name: "registers no tools for a closed profile shown after client navigation", where `shown` came from the browser query).
  - `shown: null` makes every reader answer `{ status: 'unavailable' }` with no figures (name: "answers nothing once the page shows no company").
  - `get_company_public_money` answers `status: 'loading'` while procurement is pending, and gives no direct-purchase fields when withheld.
  - `show_company_payments({ plati: 'achizitii-directe' })` calls `choose` with that patch.
  - Money band: a withheld direct part renders no "none", count or rows for direct purchases.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3: Implement** after `buildEntityWebMcpTools` (inputs as zod → `z.toJSONSchema`, validated again in `execute`).
- [ ] **Step 4:** Rerun, then `npx vitest run src/features/private-companies`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(companies): Read-only WebMCP tools`.

### Task 8: Integration contract

**Files:**
- Modify: `tests/integration/companies-profile.spec.ts` (new describe "Company profile - SEO, SSR and agents (contract)")
- Create: new recordings `tests/fixtures/ssr-api/CompanyProfile-<hash>.json.gz` for one **open** CUI that no other spec uses, recorded with `SSR_API_MODE=record`

- [ ] **Step 1: Write the describe:**
  - head (title, one canonical, hreflang, JSON-LD, robots) on the open CUI and on `?plati=contracte`;
  - the HTML without JS has the money table;
  - `Accept: text/markdown` → 200 `text/markdown`, `Vary: Accept`, `Content-Signal`;
  - `.md` 200;
  - `RO<cui>` → 301;
  - `/companies/999999991` → 404 with no `CUI` in the title;
  - `/companies/1234567890123` → 404;
  - an existing recording (field absent) → closed: `noindex,follow`, no JSON-LD, `.md` 404;
  - axe has no serious or critical violation in `<main>`;
  - the tools register under a `document.modelContext` stub.
- [ ] **Step 2:** Record (own ports, CI's env; see the integration-tests-own-port memory). Open every new recording and confirm it holds no person's name the page doesn't print.
- [ ] **Step 3:** Run strict ×2. Expected: all pass.
- [ ] **Step 4: Commit** `test(companies): Profile SEO and agent contract`.

### Task 9: Catalogues, docs, gates, review, acceptance

- [ ] **Step 1:** Tell root, then `yarn i18n:extract`. Fill ro and en by hand for this branch's ids only, and commit only this branch's catalogue hunks (scratchpad `po-add-own*.py` pattern).
- [ ] **Step 2:** Update `docs/seo-agent-readiness.md` with the company profile as the second worked example: its switch, its carve-outs (CSEO-029, CSEO-030), and the deferred CSEO-014 file provenance. Add the withheld rule to `companies-profile-plan.md`.
- [ ] **Step 3:** Full gates under the lock: `yarn run check`, full vitest, `yarn build`, then the integration suite on its own ports. Expected: all green.
- [ ] **Step 4:** Opus 5.5 xhigh and Codex Sol 6.2 xhigh (web search off; check the rollout) over `git diff origin/dev...HEAD`. Send client-companies (head, document and mapper, money table, year buttons), personal-data (switch and closed head) and procurement-da-client (withheld rendering, extras) their parts. Tell the procurement and public-enterprises sessions about the document field.
- [ ] **Step 5:** Build base and candidate, then measure C14 back to back: TTFB within +10%, HTML within +15%, no new browser read. Codex re-verifies the CSEO findings on the fresh build.
- [ ] **Step 6:** Merge `origin/dev` (and client-companies' and procurement-da-client's commits if they landed). Get the owner's word, then send the pre-push note to root quoting the 15:16Z approval.
