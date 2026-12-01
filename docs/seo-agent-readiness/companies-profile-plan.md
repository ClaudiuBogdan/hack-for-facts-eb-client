# SEO, SSR and agent readiness: the company profile `/companies/$cui`

Plan, 2026-11-30 (session `client-seo-ssr`, branch `feat/seo-companies-profile-20261130`, from client
dev a1d1a886b). It brings the company profile up to the reference model in
[`../seo-agent-readiness.md`](../seo-agent-readiness.md): the contract C1–C14, its building blocks,
and the owner's decisions already in force (AI policy, D1 variants, D2 extras in markdown only,
D3 own renderer, D4 title format).

**Why:** a company profile exists for every company in the registry, so it is the domain's most
numerous page and the one people and agents reach from search ("<name> CUI"). Search engines,
retrieval agents (HTTP, no JavaScript), browser agents and tool agents should all read the same
true figures the page shows.

**Scope (owner, 2026-11-30: "Profile first"):** `/companies/$cui` only. The hub `/companies`
and `/companies/analytics` come in a later, smaller round; `/companies/search` only redirects.

**Reviewers:** client-companies (owns the page; reviews the diff, as agreed on 28 Nov),
personal-data (the privacy switch, §4), Opus 5.5 xhigh and Codex Sol 6.2 xhigh before the commit.

## 1. Baseline (Codex audit, 2026-11-30, production build of a1d1a886b)

Tracker: `~/projects/devostack/qa-trackers/companies-seo/ISSUES.md` (prefix CSEO): 1 pass,
8 partial, 5 fail; 32 findings (1 S1, 16 S2, 15 S3). The run reached only the local build and
read-only Chronos dev, with web search off (rollouts checked).

| # | Today | Findings |
|---|---|---|
| C1 status | 200 + `no-store` for a company, 404 for a missing or malformed CUI. `RO…`, `ro…` and a leading space answer 200 under their own address; zero-padded answers 404. The SSR read has no deadline. | 001, 002 |
| C2–C4 head | Title `OMV PETROM SA (CUI 1590082)` (source casing, no site name). A fixed English description of up to 226 characters in both languages. No canonical, hreflang, own og/twitter tags or `og:locale`. Variants (`masura`, `plati`) are not `noindex`. A missing company's 404 still gets the title `CUI 999999991`. | 003–009, 032 |
| C5 JSON-LD | Only the site-wide `WebSite` and `Organization`. | 010 |
| C6 body | Name, registry facts, the business chart's table and the recent statement columns are in the HTML and match the API. The public-money chart has no table; the SEAP breakdown is a loading frame forever without JS; older statement years and most CAEN groups appear only after a click. | 011–015 |
| C7 semantics | Pass. | — |
| C8 markdown | None: a negotiated request gets HTML (D3 fallback works), `.md` gets the markdown 404. | 016 |
| C9 discovery | `describedby` and the llms.txt company line are there; no markdown alternate. | 017 |
| C10 URL state | `plati` round-trips. `masura` is accepted but nothing reads it and there is no control. No parameters file. Several local view choices are not in the URL. | 018–025 |
| C11 WebMCP | No tools. | 026 |
| C12 a11y | axe 4.14.1: serious `label-content-name-mismatch` on the six statement-year buttons. Arrow keys in the payments toggle drop focus. | 027, 028 |
| C13 privacy | No street, representative or CNP in the sampled payloads. Hydration carries internal ids (`organizationId`, `matchConfidence`, `scopeKey`, `sourceSnapshotId`, `cacheKey`, `sourceHash`). | 029 |
| C14 cost | See budgets below. The browser re-reads `CompanyProfile` and `ProcurementDaRelease` after hydration, by design (D6 publication check and the registry pin). | 030 |

**C14 baseline (median of 5, local production build behind the pass-through proxy):**

| Page | TTFB | HTML | Browser GraphQL reads |
|---|---|---|---|
| Petrom `1590082` | 226 ms | 255,542 B | 11 |
| Petrom `?masura=profit` | 213 ms | 255,560 B | 11 |
| Small company `51338422` | 211 ms | 123,032 B | 10 |

**Budgets:**
- TTFB within +10% and HTML within +15%, measured **back to back** against a build of the base
  commit on the same setup. A 23 ms margin cannot be judged against a figure taken hours earlier.
- No new browser read after hydration.
- The entry chunk (the route file is in every route's entry) does not grow by more than the
  head builder's own text. Baseline: `index-*.js` is 829,549 B raw and 252,668 B gzip; the
  current head builder sits in it.

## 2. What changes, by contract item

All through the shared blocks: `buildRouteHead` (`src/lib/page-head.ts`), the markdown registry
(`src/server/agent/`), `useWebMcpTools`, `droppedSearchKeys` / `lazySchema`. The route file stays
light: it is in every route's entry chunk, so the head builder's heavy imports load with the
loader, as the profile reads already do.

- **C1 status (CSEO-001, 002).**
  - `normalizeCompanyCui` gains the entity rule: `RO`/`ro`, surrounding spaces and leading zeros
    are equivalent spellings and **301** to `/companies/<digits>` (search kept). An impossible
    value, now including more than 10 digits (§4), stays a 404 before any read. Its only callers
    are the route and its lazy file.
    Zero-padded addresses answer 404 today and would now redirect (builder's call, matching
    `/entities`).
  - The server reads (profile and the D6 publication seed) run under an SSR deadline, as the
    entity page does (`settleWithinDeadline`): a timeout is a **503**, a failed read stays an
    error, and only the API's `null` is a 404. `isNotFound` is rethrown from any catch-all.
- **C2–C4 head (CSEO-003–009, 032).** `buildPrivateCompanyRouteHead` moves onto `buildRouteHead`:
  - **Title (D4):** `OMV Petrom SA — CUI 1590082 — Transparenta.eu`, the h1's casing. The CUI is
    the context because people search for it. The browser-side title (`useClientDocumentTitle`)
    uses the same function, so the two cannot drift.
  - **Description:** Lingui, request language, at most 160 characters, built from what the page
    prints: the head sentence (form, place) and the latest **filed** year's turnover and
    employees (a whole year, reported amounts). Too long: drop the place, then the figures; never
    cut a figure. No public-money figure in the head until CSEO-011's label is settled.
  - **Canonical, hreflang ro/en/x-default, og/twitter with `og:locale`** from `buildRouteHead`,
    with `siteUrl` from the request origin in loader data (never `getSiteUrl()` alone).
  - **D1:** `plati` makes a variant: `noindex,follow`, no canonical, no `og:url`, no hreflang.
    `lang` and `utm_*` do not.
  - **No loader data** (client navigation or a 404): the route head returns `{}`. The page keeps
    naming the tab itself.
- **C5 JSON-LD (CSEO-010).** Indexed pages only, through `serializeForInlineScript`:
  `WebPage` (with `about` and a breadcrumb Acasă › Firme › name) plus `Organization` with `name`,
  `legalName`, `taxID` and `identifier` (CUI; the ONRC number when the page shows it), `address`
  as `addressRegion` (county) + `addressCountry` only, and `url`. No `foundingDate` (ONRC dates
  are recorded dates, not founding), no people, no street.
- **C6 body (CSEO-012–015).**
  - The public-money chart gets its data as a table in the server's HTML, collapsed under the
    chart like the entity page's (`EntityFinancialTrendsTable` pattern): year and the chart's own
    series (contracts, direct purchases, other receipts), unit, the current year marked partial.
    The data is already in the profile, so there is no new read.
  - The SEAP breakdown is a browser read. Its frame says what will load there ("Plătitorii din
    SEAP se încarcă în pagină…") instead of a bare status, and the breakdown reaches agents
    through the markdown (§3, Q1).
  - Older statement years and the full CAEN list stay behind their buttons in the HTML and go
    to the markdown in full (D2: extras in markdown only).
- **C8 markdown (CSEO-016).** A renderer in `MARKDOWN_RENDERERS` for `/companies/$cui`, its path
  in `MARKDOWN_PAGE_PATHS`, written from the loader data:
  - front matter: `title`, `description`, `url`, `canonical` (when indexed), `language`, `cui`,
    `currency`, `retrieved`;
  - the head sentence and registry facts the page prints (form, county, status, main activity
    with its source);
  - every filed year the profile carries, as a table: turnover, net result and employees, the
    chart's gaps kept, plus the rows the page's statement table shows. Each year names its
    publisher (ANAF or the Ministry of Finance). The statement **files** stay out: they come from
    the `CompanyStatementFiles` read, which by the owner's 28 Nov rule runs only in the browser
    when a Ministry year opens. CSEO-014's file-provenance part is therefore deferred, as the
    pilot deferred its partial items;
  - public money by year and by the API's instruments (contracts, direct purchases, PNRR
    payments and subcontracts, budget execution), with PNRR commitments in their own column and
    never summed with payments (they are obligations), the current year marked partial;
  - the full CAEN list (D2), sources, links, and the page's JSON-LD as a fenced `json` block;
  - extras per Q1. `covers()` is false for the natural-person state (§4): a negotiated request
    then gets HTML, and `.md` the markdown 404.
- **C9 discovery (CSEO-017).** `markdownAlternate: true` on indexed pages; the llms.txt company
  line says the profile has markdown and tools.
- **C10 URL state (CSEO-018, 019).** `/ai/companies-parameters.json` generated from the route's
  schema. `masura` is read by nothing and no measure switch is coming back (client-companies,
  2026-11-30): it leaves the schema with `COMPANY_FINANCIAL_MEASURES`, and an address that
  carries it redirects to the same address without it (`droppedSearchKeys` in `beforeLoad`,
  as `/primarie/$cui` does). CSEO-020–025 are client-companies' (§5).
- **C11 WebMCP (CSEO-026).** Read-only tools from the page's own data and URL state (Q2), off in
  the natural-person state.
- **C12 (CSEO-027).** Each statement-year button's accessible name includes its visible text
  ("2025 ANAF"). CSEO-028 is in the shared `IndicatorToggle` (§5).
- **C13.** Head, JSON-LD, markdown and tool outputs carry only what the page prints; tests in each
  renderer. CSEO-029's internal ids hold no personal data and other sessions' fixtures build
  them (payload trim, 27 Nov): proposed as a carve-out, like SEO-030.
- **C14.** The two post-hydration re-reads are the D6 publication check and the registry pin,
  both deliberate: proposed as a documented carve-out. Nothing new is read in the browser; the
  markdown extras are read only for markdown requests.

## 3. Owner decisions (asked separately, recommendation first)

**Answered 2026-11-30 ~15:16Z, all as recommended:** Q1 "Markdown only", Q2 "Four tools", the
carve-outs "Accept both", and the plan "Approve, start building".

- **Q1, SEAP breakdown for agents:** (a) in the markdown, read by its `prepare`. Costs server
  time only for markdown requests. Recommended. Root (2026-11-30): D6 allows it, because the API
  enforces withholding and a server read gets exactly what the browser gets. Root's conditions:
  - the markdown passes the API's answer through and never fills a gap from elsewhere;
  - a per-pod concurrency cap inside the supplier probe's launch budget (≤ 4 concurrent reads
    across pods). procurement-da-client (2026-11-30):
    - the probe takes `perPodInFlight(VITE_APP_ENVIRONMENT)` slots: 1 per pod in production,
      2 elsewhere;
    - PROC-004 is still open, and the bound may go down;
    - so the markdown read **takes its slots from the same cap** as the award probe, not a cap of
      its own. Otherwise procurement-prod is told the combined worst case;
    - past the cap the read is not started, and it is never read as "none";
  - **withholding:** a hidden or withheld code comes back served and empty. The signal is
    `meta.canonicalScope` reading `supplierCui=withheld`, or an echo naming another code
    (`echoWithholds` in `procurement-supplier-api.ts`). The markdown treats that as withheld and
    prints exactly what the page prints in that case, never a breakdown;
  - its own deadline, with "could not be read just now" on a miss, busy or timeout;
  - no retries, and `private, no-store` kept.

  procurement-da-api confirms the per-call cost and budget; procurement-da-client is told.

  **As built (2026-11-30)** (`company-markdown-extras.ts`):
  - **The cap.** procurement-da-api's answer replaced the shared-cap wording above. The payer
    read has its own cap of one read in flight per pod, not the award probe's slots. Past it,
    no read is started.
  - **The deadline.** It is 4 s until procurement-da-api's measurement sets it. Past it, the
    markdown says the payers could not be read just now.
  - **The slot.** It stays held until the read settles or 15 s pass, because the database keeps
    working after the client gives up. A burst can never stack more than the cap there.
  - **The withheld rule.** procurement-da-client exposes withholding as
    `CompanyDirectPart.withheld` (3a093e71, from the API's PROC-DG0B echo), so this branch reads
    the flag rather than `meta.canonicalScope` itself. A withheld code's direct purchases appear
    nowhere:
    - the page shows no direct-purchase tab, count or "none found". With no other public money,
      the band says the supplier page's sentence ("Totalurile în lei nu sunt publicate
      deocamdată pentru acest furnizor.");
    - the markdown has no direct-purchase line, column or year row;
    - the tools have no `directPurchases` field or direct receipt;
    - asked for direct purchases (by `show_company_payments` or the address), the page shows
      its first available view instead (`effectiveGrain`): the contract awards when there are
      any, otherwise no SEAP list. The tool says which list the page shows.

    Contract awards show as usual. The rule applies to the page, the markdown and the tools
    alike, so none of them says more than another.
  - **Public money already honours D6 on the server.** `company.publicMoney` reads its flows
    through `withSupplierDisclosure` (server `shared/shell/repo/supplier-disclosure-repo.ts`). For
    a code outside the D6 public set, it drops `direct_acquisition` from:
    - the totals;
    - the years;
    - the instruments;
    - the top payers.

    So the chart and the HTML table carry no direct money for that code. The markdown and the
    tools hide the profile's direct figures only when the payer read says the code is withheld,
    not while that read is unknown: hiding them then would drop publishable figures whenever
    the read is busy (procurement-da-client's correction, 30 Nov 2026).

    Open with root and server-companies: a code the DA echo withholds only because the names
    view does not clear it (PROC-DG0B), whose public money may still carry direct money.
  (b) Server-render it in the HTML too: every page view pays the read, which likely breaks the
  TTFB budget and the probe's concurrency budget. (c) Leave it to the browser only; agents then
  get the yearly totals but not who pays.
- **Q2, WebMCP tools (two to five):** recommended set:
  - `get_company_summary`: identity, form, county, status, main activity, the latest filed
    year's figures, public money totals by instrument (PNRR commitments separate);
  - `get_company_financials`: every filed year (turnover, net result, employees) with source;
  - `get_company_public_money`: by year and instrument, plus the SEAP breakdown once the page has
    read it (`status: "loading"` until then, never another view's figures);
  - `show_company_payments`: navigation, sets `plati` and scrolls to the public-money band.
- **Carve-outs to confirm:** CSEO-029 (internal ids in hydration) and CSEO-030 (the deliberate
  re-reads). Both are load-bearing:
  - `registry.scopeKey` is what the page compares with the browser's registry pin;
  - `mainActivity.activity.cacheKey` is the main activity's identity;
  - the two re-reads are the D6 publication check and the registry pin.

  Refusing either would mean reworking the page and the payload-trim fixtures. That work belongs
  to client-companies as its own change, not this branch, and this branch would ship without it.

## 4. People trading under their own name (PFA, II, IF, AF, PF)

The site-wide rule is PRIV-GC4D, open with the owner (root's tracker A11; personal-data owns the
analysis). Until it is decided (root, 2026-11-30), the profile is built with **one switch that
fails closed**:

- **Open** only when `company.registry.profile.legalPersonEligibility == ELIGIBLE`
  (policy `public-legal-person-v1`).
- **Closed** on everything else: `EXCLUDED` (`natural_person_form`), `UNRESOLVED`, a null
  profile (`NOT_IN_EDITION`), a registry state that is not `PUBLISHED`, or a failed read. Never
  keyed on the legal-form text or the CUI's length.
- **Closed means:** `noindex,follow`, no canonical, no `og:url`, no hreflang, no JSON-LD naming
  anyone, no markdown (`covers()` false), no WebMCP tools. The HTML page itself is unchanged.
- **The closed head publishes less than today** (following root's "nothing extra is published
  meanwhile", with personal-data's review of 2026-11-30):
  - the title drops the name: `Profil firmă — CUI <cui> — Transparenta.eu` (en: `Company
    profile — CUI <cui> — Transparenta.eu`). Some link unfurlers and agents read `<title>` and
    ignore noindex. The h1 still shows the name, as today; what the body shows is what PRIV-GC4D
    decides;
  - the description is a generic sentence without the name, figures or place ("Profilul firmei
    în registrul ONRC și datele fiscale publice ANAF."); today's names the company;
  - no route `og:*` or `twitter:*` tags: the site's generic ones stay, as today (CSEO-008), so
    no link preview carries the name. `buildRouteHead` writes social tags even when not
    indexable, so it gains an option to leave them out;
  - the browser tab title uses the same title function, so it cannot say more.
- **The markdown `Link` header:** `src/server.ts` advertises `<path>.md` for any route with a
  renderer (`hasMarkdownRenderer(router)`). It must also ask the renderer's `covers()`, or a
  closed profile would advertise a markdown address that answers 404.
- **Withdrawal while the page is open:** the head is the server's answer for that document, and
  crawlers read the server's render. When the browser later hides the company (a withdrawn or
  moved registry edition, `useProfileRegistryScope`), the page already drops the name from the
  tab title. The tools then answer from the profile the page shows, and with nothing when it
  shows none. The meta tags and JSON-LD already in the document stay as the server sent them,
  which is a known limit. Tests cover the tools' empty answer.
- **How many profiles close** (personal-data, published edition, 2026-11-30 15:10Z): **30.3%**
  of 3,909,574 profiles.
  - Open: 2,726,726 `ELIGIBLE` (69.7%).
  - Closed: 1,181,832 `EXCLUDED`. Of these, 1,173,562 are `natural_person_form` (PFA 729,947,
    II 249,662, AF 88,453, IF 56,611, PF 48,889) and about 8,250 are `legal_form_unverified`.
  - Closed: 1,016 `UNRESOLVED` and 1 null profile. No registry is unpublished today.
  - The ~117,688 CNP-keyed codes are restricted: the API answers `company: null`, so they are
    404s, outside this split.
- **No republish window:** the current edition switches in one compare-and-set transaction, so
  readers see the old edition or the new one. Every page closes only on a deliberate
  withdrawal, a policy change, an unreadable publication, or per request on an API error or
  timeout. Eligibility can change for a CUI between editions.
- **Never echo a long code** (personal-data, PRJ-DMHY): a CUI has at most 10 digits. A longer
  value (a CNP is 13) is an impossible CUI: a 404 before any read. Its head, and the tab title
  the not-found state writes, carry no code.
  - On a cold request the route's own not-found frame is still in its lazy chunk, so the root
    404 page renders instead. That page masks any run of 11 or more digits in the address it
    prints (`maskPersonalCodes`).
  - Its `•` mask is for that echo only. It is not the API's CNP placeholder (proposed
    `[CNP********]`), and the two are not to be confused.
  - The 404 goes out `private, no-store`, like every page.
- **Indexes and caches:**
  - Closed profiles appear in no sitemap or agent index (generated sitemaps are held; llms.txt
    lists no single companies). `src/server/agent/discovery-files.test.ts` pins it: no
    `/companies/<digits>` in `public/sitemap.xml` or `public/llms.txt`.
  - Any future list of company addresses must come from the API's eligibility filter, never
    from a client guess.
  - The page stays `private, no-store`, so no CDN keeps a closed answer caused by an outage. If
    caching ever returns, a closed answer from an error gets a short TTL, and open answers are
    keyed on `registry.publicationEpoch`.
- The owner's answer flips the switch in one place.
- **"Open" means an eligible legal person, not "public"** (personal-data, 30 Nov 2026).
  - The owner decided PRIV-GC4D at about 18:35Z (decision
    `20261130-mask-cnps-at-the-api-and-serve-sole-traders-masked.md`, main 53e6bdf5e):
    - sole-trader profiles stay public, served with the person's name masked by the API;
    - no CNP is ever served.
  - Those masked profiles stay on the closed head (noindex, no JSON-LD, markdown or tools)
    until the owner rules on indexing them. Nobody flips `open` to mean "shown".
  - The body takes the name only from the document's `company.name` (mapped to `legalName`):
    the h1, the section bar, the registry band and the hydration data. Masking it at the API
    masks them all.
  - `displayCompanyName` changes case only. A test pins a masked name through every one of
    them.
- **Release order:** server `main` does not serve `legalPersonEligibility`. A client released
  against it reads every profile as closed: every company page noindex, with no markdown or
  tools. Release this client only where the API serves the field.

- **The field:** `legalPersonEligibility` is added to the profile document (`CompanyProfile`),
  so no extra request is needed.
  - **Server availability:** it has been on server `dev` since 5 Oct 2026 (c5309c8c) and is
    served by the Chronos dev API (personal-data checked it live). It is **not** on server
    `main`. `fetchPrivateCompanyProfileLive` already steps down through five documents for older
    APIs. Each of them gains the field, and a refusal of that one field retries the same
    document without it. That answer reads as closed.
  - **Recorded answers:** the field is `nullish` in the raw schema, because the recorded SSR
    answers (`tests/fixtures/ssr-api/CompanyProfile-*`) are keyed by operation and variables and
    predate it. A missing field reads as closed, the safe default. Every existing recording
    therefore renders closed. The open-state integration test needs a new recording under a CUI
    that no other spec uses, so no other session's fixture is overwritten.
  - **Other pages:** other sessions' fixtures and mocks build this document too, and they are
    not edited. `/procurement/suppliers/$cui` and `/public-enterprises/$cui` send the same
    document, so their sessions are told before the commit.
- **Whose rule it is:** the switch changes only indexing and agent outputs, never what the page
  shows. It is root's interim instruction until PRIV-GC4D is decided. The owner's approval of this
  plan covers it, and the pre-push note names that approval (client-companies' brief requires
  the owner's word, through root, for any privacy-rule change).

### 4.1 After the Astra review (owner, 1 Dec 2026)

**The owner's direction.** On 1 Dec the owner, relayed by personal-data, said: "exclude potential
personal data from seo indexing or other scrapping". On the push of this branch they answered: "We
are working on masking the name from the api. Maybe we can publish it that way. Ask root but review
with astra first".
- That is the owner's explicit exception for an Astra run, recorded here as root's rule asks.
- The review ran on `gpt-6.2-astra` xhigh, read-only, with web search off, over `c45aed1eb..cd8817e26`.
- Its verdict was "hold publication". Each finding was checked against the code and the build, and
  the triage went to the owner.

**What the owner approved, in their words: "Build it".**
- **A valid CNP, by the API's rule.** `src/lib/privacy/cnp.ts` is a client copy of the server's
  `isValidCnp` (`src/common/privacy/cnp.ts`, mask version 1):
  - exactly 13 digits that touch no other digit;
  - a sex/century digit of 1–9, a month and a day;
  - the 279146358279 checksum.

  In text from an address, a percent escape (`%20`) is a boundary. The owner asked to apply the new
  rules "only on those codes", a valid CNP, not every long number.
- **Redirects.** A redirect whose `Location` holds a valid CNP is never cached (`no-store` for
  browsers and the CDN). This covers the canonical 301 and the router's trailing-slash 307, which
  leave before any route header applies (`src/lib/ssr/personal-code-redirect.ts`).
- **Agent outputs.** The markdown copy's `url` and the HTML's `Link` to it leave out a query that
  holds a valid CNP.
- **Telemetry.** It also masks a valid CNP glued to a percent escape, and a key that holds one.
- **Closed pages.** A closed company page (any render that is not an open company's) sends
  `Content-Signal: search=no, ai-input=no, ai-train=no` instead of the site's policy. Until the API's
  PFA mask ships, its body shows the name the API serves.
- **Unchanged.** The 11+ digit masks (the 404 page, the footer link, telemetry) and the 404 for codes
  over 10 digits stay as they are, since personal-data's acceptance of CSEO-033 rests on them.

**Parked by the owner.** These wait, in their words: "Let's see if we can get the personal data out
of public pages first and then we can decide".
- sole traders' supplier pages;
- `X-Robots-Tag`;
- a 10-digit limit on the procurement addresses;
- edge rate limits.

SRLs named after a person stay indexed ("Keep indexed").

## 5. Handed to others

- **client-companies (answered 2026-11-30), on its own branch:**
  - CSEO-011 (S1): the KPI sums every receipt flow (contracts, direct purchases, PNRR payments
    and subcontracts, budget execution) and leaves out PNRR commitments on purpose; the label
    will name what is summed. The owner picks the wording.
  - CSEO-031: status names translated where the profile shows them.
  - CSEO-021 (the dropped `#bani-publici` fragment) fixed; CSEO-022 looked at.
  - Declined: CSEO-020 (a view toggle adds no history entry, by design) and CSEO-023–025
    (reading state, not shareable choices).
  - Its branch touches `company-figures.tsx`, `company-profile-model.ts`,
    `company-registry-text.ts` and the navigate call in `company-profile-page.tsx`; it tells
    this session before committing, so the two branches do not collide.
- **Shared toggle owner:** CSEO-028 (`src/components/landing-skin/indicator-toggle.tsx`
  remounts its radios, dropping focus).

## 6. Tests, review and acceptance

1. Unit tests per renderer: head (ro/en, 160 limit, variants, closed state, missing match),
   JSON-LD (fields, no street, no people), markdown (tables, units, partial year, escaping,
   PNRR kept apart, closed state), tools (loading state, closed state), CUI redirects, the
   deadline's 503 and the 404 rule.
2. An integration describe like the entity page's "pilot contract": head, HTML without JS,
   markdown, 404/301, axe, tools. New SSR recordings are opened and checked for names the page
   does not print before committing.
3. Lingui: tell root before the extract; own ids only; ro and en by hand.
4. Full gates under the heavy lock; Opus 5.5 xhigh and Codex Sol 6.2 xhigh over the diff;
   client-companies and personal-data review their parts.
5. Codex re-verification of the CSEO findings on a fresh build, C14 measured against the
   baseline above, then the owner's word and a pre-push note to root.
6. `seo-agent-readiness.md` gains the company profile as the second worked example.
