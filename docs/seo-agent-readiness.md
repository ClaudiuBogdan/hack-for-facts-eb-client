# SEO, SSR and agent readiness: the reference model

How a public page of Transparenta.eu serves search engines, link unfurlers and AI agents. The
model was built and tested on `/entities/$cui` (the pilot, November 2026); every other domain
follows it. `/companies/$cui` is the second worked example (below).
- **Plan:** `docs/seo-agent-readiness/entities-pilot-plan.md`, with the owner's decisions D1–D5
  and the carve-outs.
- **Company profile plan:** `docs/seo-agent-readiness/companies-profile-plan.md` (owner,
  2026-11-30).
- **Markdown spike:** `docs/seo-agent-readiness/markdown-spike.md`.

There are three kinds of agent, and a page serves all three:
- **Retrieval agents** fetch over HTTP and run no JavaScript. They need the content in the HTML,
  a truthful head, and a markdown answer.
- **Browser agents** read and drive the React page. They need semantic HTML, accessible
  controls and URL state.
- **Tool agents** call the page's WebMCP tools.

## Search and citation checks · 22 December 2026

Use the [server runbook](https://github.com/ClaudiuBogdan/hack-for-facts-eb-server/blob/dev/docs/reviews/agent-search-evals.md) for offline fixtures and the 50 anonymous dev and production cases. Each run compares live responses. Keep results and private analytics outside Git.

- The [municipal skill](../public/.well-known/agent-skills/compare-municipal-spending/SKILL.md) keeps the returned link. A year alone can switch from own spending to the principal creditor's total. The execution scope precedes the Markdown figures. The Forexebug link identifies the publisher's reports portal.
- Company Markdown links published rows to the same award and direct-acquisition records as WebMCP. The list supplies no official per-row URL. The public detail page provides the SEAP evidence when available. Keep all withheld and closed-profile guards.
- The procurement and MCP guides use the response language as canonical. The footer links the MCP guide. The public guides show a real parliamentary bill and associated vote. Existing HTML already includes those links.
- The fixed INS pilot covers POP107D, POP105A, FOM106G, SOM103B and LOC101B. Only complete, unfiltered, translated views get Dataset markup. Every set has reciprocal links and a breadcrumb since 24 December 2026, so the pilot compares the markup alone. INS created the source data. Transparenta.eu independently presents it. Keep the existing source update date when available and omit unsupported licenses. Compare search impressions and indexed share with unmodified matrices 28 days after recrawl. Keep the court pilot, Parliament list controls, filtered pages and historical budget indexing policy unchanged.
- On buyer, supplier, company and direct-purchase pages, and in the public-money part of an NGO's page, links between profiles keep `lang=en` and any year the link already selected that the opened page has (`linkedYear`). Links to contract awards and direct purchases, and redirects from legacy purchase URLs carry only the language. Romanian links omit `lang`. Shared components receive the language from the page’s `useLinkLanguage` hook.
- The page of a direct purchase is out of search for now (`PURCHASE_RECORDS_IN_SEARCH`, PROC-007).
- The rule for a direct-purchase page that is open to search: `isPurchaseInSearch` decides, page by page, for the head and the header alike. An open page goes through `buildRouteHead` as every page does: each language names itself as canonical and lists the Romanian, English and default URLs with `hreflang`. Every other one, a late or partial read included, is `noindex` and names no address. The English template keeps original SEAP text. Never add supplier names to metadata (D6).

## Decisions every domain inherits (owner, 2026-11-28)

| Decision | Rule |
|---|---|
| AI policy | Search yes, AI answers yes, training no: `Content-Signal: search=yes, ai-input=yes, ai-train=no` in `public/robots.txt` and on every page and markdown response (`CONTENT_SIGNAL` in `src/server/agent/markdown-response.ts`). The training crawlers stay disallowed. |
| D1, variants | The bare URL (and its `?lang=en` twin) is the indexed page. Any of the page's own view-state search keys other than `lang` makes a variant: `noindex,follow`, no canonical, no `og:url`, no hreflang. |
| D3, markdown | A page answers markdown only from its **own renderer**, written from its loader data. There is no HTML-to-markdown converter. A page without one answers markdown requests with HTML (never TanStack's 500). |
| D5 | Entities named after a person are treated like any other; nothing beyond what the page prints goes anywhere (C13). |
| Titles | "Name — Context — Transparenta.eu", using the page heading's casing. The title of a town hall, and of an authority with public enterprises, names its county, "Comuna Izvoarele (Giurgiu) — …", when the name does not already say it by whole words, except in Bucharest (`src/lib/name-with-county.ts`). |
| Held | Page caching (all pages stay `private, no-store`), generated sitemaps (owner, 1 Dec: approved for every detail type, released step by step; see Discovery files), indexing on Chronos dev, `llms-full.txt`, `/skills/SKILL.md`. |

## The page contract, and how `/entities/$cui` meets it

| # | Rule | Where it lives |
|---|---|---|
| C1 status | 200 for a real entity. **404** only on a definite "no such entity": the API's `null`, or an echoed CUI with no record, organisation, territory or budget. A failed read stays an error and the SSR deadline stays a 503. No CUI at all is a 404 before any read; `RO…` and zero-padded CUIs 301 to the digits. | `beforeLoad` + loader in `src/routes/entities.$cui.tsx`; `canonicalEntityCui` (`src/features/entities/lib/entity-page-views.ts`); the null rule in `fetchRedesignEntityDetails` |
| C2–C4 head | One title, a description of 160 characters or fewer in the request's language (Lingui `translatorFor(locale)`), canonical + hreflang ro/en/x-default, og/twitter incl. `og:locale` and image alt. Figures only when they mean what the sentence says: a whole year, reported amounts, not the current (partial) year, on the budget view. A description that is too long drops the county, then the figures; it never cuts a figure. | `buildRouteHead` (`src/lib/page-head.ts`), `buildEntityRouteHead` (`src/features/entities/seo/entity-share-seo.ts`) |
| C5 JSON-LD | `WebPage` (with `about` and a breadcrumb) plus the entity, typed by its category (`GovernmentOrganization`, `EducationalOrganization`, `Hospital`… else `Organization`), with the CUI as `taxID`/`identifier`. Indexed pages only; always through `serializeForInlineScript`. | `schemaOrgTypeForEntity`, `buildEntityRouteHead` |
| C6 body | The h1, the KPI cards, and the chart's data **as a table** in the server's HTML (collapsed `<details>` under the chart). A loading frame says what will load, never only "Se încarcă". | `EntityFinancialTrendsTable`, `MapPreviewSectionFallback` |
| C7 semantics | One `<main>` (the shell's); the site notice is no heading; charts have an accessible name. | `src/components/app/app-shell.tsx`, `SidebarInset asChild`, `page-notice.tsx` |
| C8 markdown | `Accept: text/markdown` or `/entities/<cui>.md`: front matter (`title`, `description`, `url` with every setting the figures were read with, `canonical` when indexed, `language`, `cui`, `period`, `currency`, `normalization`, `report_type`, `evolution_url` and `price_base_year` where constant prices need them, `retrieved`), the KPI and evolution tables (the chart's gaps kept), the page's own explainer paragraph, sources, links. A view without markdown (contracts, commitments, INS, profile) answers HTML to a negotiated request and a markdown 404 to its `.md` address. The markdown ends with the page's own JSON-LD as a fenced `json` block, read from the route's head (indexed pages only; a noindex variant has none). Markdown-only extras: the top spending chapters and subordinate institutions (owner's D2: ~100 ms on the server for every page view; worth it for agents only). | `src/server/agent/`, `src/features/entities/agent/entity-markdown.ts` |
| C9 discovery | `<link rel="describedby" href="/llms.txt">` and `<link rel="alternate" type="text/markdown">`; the same as `Link` headers. | root head; `src/server.ts` |
| C10 URL state | Every view setting in search params. Parameters published as JSON Schema generated from the route's zod schema, so they cannot drift. | `src/routes/ai/entities-parameters[.]json.ts` |
| C11 WebMCP | Read-only tools plus in-site navigation, registered after hydration where `document.modelContext` exists. | `src/lib/webmcp/`, `src/features/entities/agent/entity-webmcp-tools.ts`, `src/features/public-institutions/agent/`, `src/features/legal/agent/legislation-webmcp-tools.ts`, `src/features/procurement/agent/` |
| C12 a11y | No serious or critical axe violation in `<main>`, beyond the carve-outs (contrast SEO-027, nested accordion SEO-028). | the integration spec |
| C13 privacy | Head, JSON-LD, markdown and tool outputs carry only what the page prints. | tests in each renderer |
| C14 cost | No browser read repeats data the server sent. TTFB within +10% and HTML within +15% of the baseline on a production build. | measured on the build behind `scripts/delay-graphql-proxy.mjs` |

## The building blocks

### Head: `buildRouteHead`

```ts
buildRouteHead({
  siteUrl,                 // match.context.siteUrl, the same on server and client
  path: '/entities/4267117',
  locale,                  // match.context.locale
  title, description,      // Lingui, request language; the description is clamped at 160
  indexable,               // route policy && !isStateVariant (D1)
  image: { url, alt, width, height },
  jsonLd: [graph],
  markdownAlternate: true, // only for routes with a markdown renderer
})
```

- **`siteUrl`:** never pass `getSiteUrl()` alone. Its fallback differs between server and
  browser when `VITE_SITE_URL` is unset, and the browser's head re-run then adds a second
  canonical. Pass `match.context.siteUrl`, which the root resolves once for every head.
- **Missing match:** return `{}` from `head` when there is no loader data. The server renders
  only the root head for a not-found match, so the browser must not add one.
- **Variants:** `isEntityPageStateVariant(search, Object.keys(schema.shape))` counts only the
  page's own keys (never `utm_*` or the root's search).

### Not found, without false 404s

- **Before any read:** validate the route param (`canonicalEntityCui`): an impossible value is a
  404, and an equivalent spelling is a 301.
- **On the answer:** 404 only on the API's definite "does not exist" (`null`, or the agreed
  echo rule). Never on a thrown, failed or timed-out read; rethrow `isNotFound` from any
  catch-all in the loader.
- **Every view:** apply the same rule on each loader branch (the entity page's INS view uses the
  identity read; `/primarie/$cui` shares the rule).

### Markdown: one registry, one renderer per data page

- **Request routing** (`representation.ts`): a GET or HEAD that prefers `text/markdown`, or a
  `.md` address on a path in `MARKDOWN_PAGE_PATHS`, goes to the router as a marked HTML
  request. Any other `Accept` gets `text/html;q=0.01` added, except on the backend proxy.
  The marker is honoured for GET and HEAD only, and a client cannot set it.
- **Methods** (`src/server/request-method.ts`): a method an address does not take gets 405
  with `Allow`, and `OPTIONS` gets 204 with the same list. A route that takes more than GET
  and HEAD is added to the list there.
- **Registry** (`markdown-response.ts`): `MARKDOWN_RENDERERS['<routeId>'] = { covers, prepare?, render }`.
  - `covers(loaderData)`: which views have a markdown form; the other tabs answer in HTML.
  - `prepare`: reads made for the markdown only, each under its own deadline, never for a
    browser's HTML. On a miss the section says "could not be read just now", never "none".
  - `render`: a pure function of the loader data, the query cache and the head the route
    already computed. No React render.
- **Response:** it keeps the HTML path's status and cache headers. On top:
  - a negotiated answer is always `private, no-store` + `CDN-Cache-Control: no-store` (it shares
    the HTML URL; Cloudflare keys HTML without `Vary`); a `.md` answer keeps the route's
    headers;
  - `X-Robots-Tag: noindex` when the HTML is noindex;
  - `Link: canonical` only when the page has one;
  - a markdown 404 that echoes nothing from the request.
- **Inside the renderer:**
  - data text through `mdText`, link targets through `mdUrl` (http(s) only, percent-encoded);
  - every address built from the entity's id and a re-encoded query, never the raw request;
  - units named (per capita, constant prices, growth %);
  - partial years marked with the shared `isPartialYear` (`src/components/entities/partial-year.ts`), from the
    data's newest complete year when the details carry it.

### WebMCP

- **Hook:** `useWebMcpTools(tools)` feature-detects, registers in an effect, aborts on unmount,
  and calls the latest definition through a ref.
- **Tool design** (Chrome's guidance, Nov 2026):
  - snake_case names of 30 characters or fewer; descriptions of 500 or fewer, saying what the
    tool does, not how;
  - `readOnlyHint` on readers; `untrustedContentHint` when the output carries registry text
    (names);
  - no `consequentialHint`: nothing on the site writes;
  - inputs as zod → `z.toJSONSchema`, validated again in `execute`;
  - navigation through the router with the whole search object (the router-search merge trap);
  - figures only from the data the page shows now: while a new view loads, a tool answers
    `status: "loading"` with no figures, never the previous view's; the summary names the
    `tab` the page shows;
  - on a tab without budget details (INS), the population comes from the identity read the
    header shows, with that read's year; the page address names the tab, and the markdown
    address is `null` off the budget view.
- **Public Institutions** (`src/features/public-institutions/agent/`).
  - `get_institutions_ranking` reads the on-screen selection and its reporting coverage. It returns up to
    25 rows from the first public page, using the existing ranking query.
  - `set_institutions_view` changes the visible ranking and returns its first-page address. Row links
    open the institution's budget page. The addresses the ranking answers with (`url`, `entityPageUrl`)
    name every setting its rows were read with, so another reader's currency, prices or a later default
    year change nothing. The budget page reports its own amounts.
- **Legislation** (`src/features/legal/agent/`; webmcp-law-05, 3 Dec 2026):
  - `/legislation/search`: `search_legislation` writes `q` and every filter key as the page's form and
    panel do (a new history entry); `get_legislation_results` reads the page's own search and resolver
    queries (the lead act by the page's rule, `finderResolverAnswer`) and the act list's cache entry
    (`finderBrowseQueryKey`). At most 25 rows, provisions with their `?doc=&nod=` links. A question in
    flight or a faded previous answer is `loading`; a filtered list returns its first page only.
  - `/legislation/acts/$actId`: `get_legal_act` and, on an act that may be quoted (`quotable`),
    `get_act_provision`, registered by the reading layout (`useLegalActAgentTools`). The `?doc=` state (`own`, `resolving`, `refused`), the text and the
    contents states come from the layout, so another edition is never read in place of the one asked
    for. A provision's words are read from the rendered text (`#reader-content`, `tldf-{path}`), the
    Portal's notes left out, cut after 2,000 characters; a part of a long text not loaded yet has `text: null`.
    `repealMark` says whether the page marks the provision as repealed, whole or in part; the passages stand between
    `[repealed]` and `[/repealed]`. `no-mark` does not say that the provision is in force: not every repeal is marked in
    the texts. A path that names a Portal note answers `portal-note`.
    A quote needs its edition (review-06): `edition-refused` under a refused `?doc=`, `edition-unverified` when the
    render served another id or one that is not the act's own; `ambiguous` (paths and headings) for an article
    number used twice; `path-not-verified` for a `nod` known only through a heading above it. An edition's
    `portalUrl` is its own page only; links keep an explicit `?lang=`.
  - Status (as reported, with its origin on legal_v2), entry into force, the head's publication and the
    edition's date are separate fields. Edition links pin `doc` to the act's own document id.
  - The descriptions say what each tool does, and the tools give no instructions to the model (Anthropic's tool
    guidance; `legislation-webmcp-tools.test.ts` checks it).
- **Procurement** (`src/features/procurement/agent/`). The tools let an agent go from a buyer or supplier to
  a record and its SEAP source.
  - On `/procurement/analytics`, `select_procurement_records` changes the visible question through the router.
    It opens page one, keeps the language and clears filters absent from the input. The older
    `/procurement/search` address redirects to this page.
  - `get_procurement_records` reads the existing cache entry for the first public page, up to 25 rows. The
    response gives the requested scope, the period the data covers and any fallback or omitted filters. It
    omits supplier codes and keeps withheld names hidden. Framework rows carry a null amount.
    Direct purchases are comparable from 2018. Earlier rows can appear. For awards the API supplies
    `contractFloor`. When the start is unknown the page uses its fallback year. For periods that reach
    before coverage, visible rows stay in the answer and `totalRecords` is null. An empty list then has
    outcome `coverage-incomplete`. Only a measured zero supports a claim of zero matching records.
  - On `/procurement/contract-awards/$id` and `/procurement/direct-acquisitions/$id`,
    `get_procurement_record` reads the record shown on the page. It returns the SEAP source, amount basis,
    published currency or RON value where available, and the applicable disclosure and coverage status.
    Procurement values carry `isPayment: false`. Lot estimates and the latest reported price change have
    separate fields. For direct purchases, `reportedValue` and `reportedBasis` replace `reportedValueRon`.
    A reported figure can have unconfirmed currency and VAT. Older records use `unverifiedValue` and
    `unverifiedBasis` in place of `unverifiedValueRon` for amounts that failed checks.
  - The readers use the page's settled data or report its current status. Tools register after hydration on
    their own pages. Integration tests exercise the analytics tools with the existing records fixture and
    a synthetic `AUTH_REQUIRED` response for page two. Unit fixtures cover withheld suppliers, excluded
    purchase amounts and framework ceilings. The [agent guide](../public/api-guide.md#procurement)
    says what the amounts mean.
- **Origin trial:** the token is supplied through the runtime config var
  `VITE_WEBMCP_ORIGIN_TRIAL_TOKEN`. The owner registers it for the domain; with it unset,
  nothing is emitted. For testing, use `chrome://flags/#enable-webmcp-testing` and Chrome's
  Model Context Tool Inspector.

### Discovery files

- **`public/llms.txt`** follows the llmstxt.org shape: H1, summary blockquote, notes, then an H2
  per domain with `[name](url): notes`. A domain adds its line when it gains markdown or a parameters file.
  It opens with three tasks (compare municipal spending, trace a purchase, check an INS statistic), each with its
  guide and the look-alike to avoid, and stays under 6,000 characters: details go in `public/api-guide.md`.
  Its readers fetch addresses, so an entry says what the server's answer holds and what only a browser
  loads; browser tools get one sentence there and the last section of `public/api-guide.md`.
- **`src/server/agent/discovery-files.test.ts`** checks what can go stale: every address the files name is
  served by a file, a handler or a route; the skills index carries the digest of each skill (after an edit,
  put `sha256sum` of the file in the index); the browser tools listed are the ones the pages register; the
  MCP server card holds only the fields its schema has.
- **`public/robots.txt`** is pinned by hash in `crawl-guard.test.ts`, so a change is always
  deliberate. Chronos dev still answers disallow-all through the crawl guard.
- **`/ai/<page>-parameters.json`** is a server route generated from the route's zod schema.
- **The landing's markdown:** `/index.md`, or `/` asked with `Accept: text/markdown` (owner, 2 Dec 2026, by the question tool: "Landing .md + llms.txt").
  - It is written by `src/features/landing/agent/landing-markdown.ts` from the modules the page renders, so the two cannot drift: the head's title and description, the hero line (`landing-copy.ts`), the national figures (`national-facts.ts`: each links to a page that shows the same figure; the budget links carry the year in the address), the start-here institutions (`start-here-institutions.ts`), and every offered section (`landing-groups.ts`, gates applied).
  - It leaves out the team band and the browser-only budget map.
  - The landing has no loader, so its registry entry is `static`. The HTML names its twin (`<link rel="alternate" type="text/markdown" href="/index.md">` and the `Link` header). Headers are the page's: `private, no-store`.
- **`/sitemap.xml`** is a sitemap index, served by a server route (`src/routes/sitemap[.]xml.ts`). It lists `/sitemap-sections.xml` and, on production only, the generated child sitemaps (below). Every sitemap file sits at the root: a sitemap covers only addresses under its own folder.
- **`public/sitemap-sections.xml`** lists 38 public section pages, including the static MCP connection guide added on 22 December and the two lists of budget codes added on 29 December. It contains no query parameters or record identifiers.
  - **Decision:** owner, 1 Dec 2026, "32 now, design all types". personal-data's review the same day gave GO for exactly these 32, provided the digit and query bans below stay.
  - **Added 10 Dec 2026:** `/parlament/voturi`, `/parlament/proiecte` and `/parlament/grupuri`, the Parliament lists that moved from `/parlament?tab=…` to their own addresses (owner, by the question tool: "Yes, add the three"). personal-data cleared exactly these three on 9 Dec. Filtered and later pages stay `noindex`, and a record- or member-level address needs a new review.
  - **Inclusion rule:** a page goes in when it is a section's front door or a distinct sub-page and its bare address:
    - answers 200 on the live site, with no server or browser redirect;
    - has no `noindex` robots meta;
    - has a canonical that is absent or itself;
    - has an `<h1>` in the server's HTML (not an empty `ssr: false` shell).
  - **Entries:** each is a `loc` only, with no `lastmod` (no date in a static file honestly means "this page changed"), no `changefreq` and no `priority`.
  - **`src/server/agent/sitemap.test.ts` pins:**
    - the list;
    - the shape;
    - bare paths with no digit or query;
    - each path being a route.
  - **`node scripts/check-sitemap-pages.mjs <site>`** checks the rule against a running site.
  - **Left out on 1 Dec:**
    - noindex: `/primarie`, `/primarie/harta`, `/ngos/registry`;
    - the reader's own screens: `/charts` (saved charts), `/cookies` (settings);
    - canonical elsewhere: `/entity-analytics`;
    - empty `ssr: false` shells: the `/pnrr/*` sub-pages (which also redirect in the browser), `/agent`;
    - `/classifications/*`: an empty shell then. The server's HTML holds the page since 24 Dec 2026 (GSC-001 T3); its two lists joined on 29 Dec.
    - redirects and 404s.
- **The child sitemaps** (`/sitemap-<type>-<part>.xml`, `src/server/sitemap/child-sitemaps.ts`) list detail pages.
  - **Decision:** the owner approved the design on 1 Dec 2026 ("Approve as reviewed"), with personal-data's conditions G1–G6. Step 1 (public bodies, with the server-built snapshot) is approved too: the owner, "Ok, go ahead".
  - **Rollout:**
    1. public bodies;
    2. acts and NGOs;
    3. contract awards;
    4. companies. The owner decided on 3 Dec 2026: "I want private companies in sitemap and seo optimized". Which pages: "Pages with substance". Crawl load: "All at once", with company pages left uncached and gated per request. The record is `agent-sessions/share-images-astra-20261203/DECISIONS.md`, lines 65–69; the owner reconfirmed it to root and personal-data gave its GO with guard changes. The client type is `companies` (`/companies/{cui}`). The API builds the list: about 1.8M keys, around 37 parts. While the list builds, the API's index omits `companies` and the client lists the ready types.
    Each step needs a clean week of crawl logs. Each type is released only after personal-data's GO, on the server's G3 counts and G1 rendered-page samples.
  - **The API builds each list** (`GET /api/v1/sitemap`, `GET /api/v1/sitemap/{type}?part=n`, server-companies' contract) and applies the privacy filters itself:
    - a public body means membership in `core.public_entities`. `privacy_class = public` is no such test: it is the default for companies and sole traders;
    - persons are decided by the name mask's own sole-trader function;
    - no code is longer than 10 digits.
  - **The client is the second line.**
    - It keeps only the nine types it knows; a test pins them.
    - It drops any key off its type's pattern, or whose address holds 11 or more digits in a row, and logs a warning with the count.
    - It leaves out a key whose page would not render: an authority outside the static portfolio snapshot.
    - It encodes election keys once (`:` becomes `%3A`), as the pages' own canonical does.
  - **Detail lists only on production:**
    - a type is listed only once `SITEMAP_DETAIL_TYPES` names it (a comma list, set on production only and widened one type at a time as personal-data gives each its GO) and the crawl guard is off;
    - elsewhere, the index lists the sections alone and every child file answers 404;
    - while the API has no list endpoint (404), the index lists the sections alone.
  - **Errors and caching:**
    - a failed or unusable API answer is a 503 with `Retry-After` and `no-store`, never a partial list;
    - a list is cached no longer than the API keeps its own answer, at most an hour, with no stale-on-error.
  - **Before a type is released (G1):** `node --import tsx scripts/sample-sitemap-pages.ts --sitemap <index or child file> [--origin <site>] [--types …] [--per-file 30] [--out <dir>]`.
    - It renders an evenly spread sample of each child file's pages in Chromium and waits for hydration, as the integration tests do.
    - It dumps each page's title, meta description, robots, canonical, JSON-LD and visible text to `<dir>/sitemap-<type>-<part>.jsonl`, with `summary.tsv`.
    - Flags (`src/server/sitemap/sample-flags.ts`): valid CNPs (the API's rule), runs of 11 or more digits, person-form marks, "candidat…".
    - It exits 1 on a page that is not a 200, carries noindex, or shows a valid CNP.
    - The dump and the server's G3 counts go to personal-data for that type's GO. A local build with the type released and `INTERNAL_API_URL` set to the API holding the lists serves the child files before production lists them.
  - **Never listed:**
    - election contests (on hold: their rendered pages name candidates);
    - court decisions;
    - `/justice/cases`, `/primarie`, direct purchases, suppliers;
    - user content.

## Rollout checklist for a domain

1. **Baseline:** run a Codex QA audit of the domain's pages against C1–C14 (tracker under
   `~/projects/devostack/qa-trackers/`, a production build, read-only limits).
2. **Status:** param validation before reads; 404 on the API's definite miss; rethrow
   `isNotFound`; test both directions (miss → 404, failure → error or 503).
   - Search values arrive as JSON: `?month=10` is the number 10, `?cui=4267117` a number,
     while `?month=09` stays text. A failed `validateSearch` is a 500 for the whole page.
     Read text keys through `monthSearchValue` / `textSearchValue` (`src/lib/router-search.ts`),
     build the search schema with `lazySchema(build, { dropUnreadableKeys: true })`, and test
     each text key with a bare number.
   - The root's search is passthrough, and each child's validated search is merged over it.
     So a dropped key is written back as `undefined`; a key that is simply left out would come
     back from the root's raw copy. `dropUnreadableKeys` already does this.
   - In `beforeLoad`, redirect when `droppedSearchKeys(schema, location.search, search)` is
     non-empty, so the address says what the page renders (the browser reads the address after
     hydration). A loader that reads `location.search` gets the raw address: parse it through
     the schema first (`/primarie/$cui` does both).
3. **Head:** move the page to `buildRouteHead`, then:
   - make titles and descriptions truthful per view, in Lingui (tell root before the extract;
     own ids only; ro and en by hand);
   - add JSON-LD with the real type;
   - define the variant rule (D1);
   - return `{}` for a missing match.
4. **Body:** every chart gets its data as a table in the HTML; no endless loading notes; one
   `<main>`, headings in order.
5. **Markdown:** for a data page, a renderer in `MARKDOWN_RENDERERS` and its path pattern in
   `MARKDOWN_PAGE_PATHS`, with unit tests (tables, units, partial periods, escaping, only
   displayed fields). Other pages need nothing: they answer HTML.
6. **Tools:** two to five tools at most, from the page's own data and URL state.
7. **Discovery:** add the domain's lines to `llms.txt`, and a parameters route if its URL
   state is rich.
8. **Tests:** an integration describe like `entity-details.spec.ts`'s "pilot contract",
   covering the head, the HTML without JS, markdown, 404, axe and tools. Record new server
   reads with `SSR_API_MODE=record`. The recorder redacts only the fields it knows (election
   candidates), so before committing, open every new `tests/fixtures/ssr-api/*.json.gz` and
   check it holds no person's name the page does not print. Replace any such value with a
   synthetic one. Traps met on the company profile:
   - record mode rewrites every read it forwards, shared ones included: restore the existing
     recordings it changed (`git checkout`) and keep only the new files;
   - it keeps only answers without GraphQL errors, so a read the API answers with `NOT_FOUND`
     (a company with no contract awards) stays unrecorded and fails the strict run. Save the
     API's own answer by hand under the key the strict run names;
   - procurement recordings come from one snapshot, one publication. A new recording carries
     the day's publication (`disclosureKey`, `dataAsOf`, `buildId`), and the server keeps the
     newest one it has seen. Every later spec in the same run then reads under it and misses
     its recordings. That spec passes alone and fails after yours, so stamp the new recording
     with the snapshot's publication;
   - `mockApi.mockGraphQL` reads fixtures from `tests/fixtures/<spec-name>-flow/`, and a missing
     file only prints a warning, so the browser's reads then go unmocked. Another spec's
     fixtures are read in place as `../<other>-flow/<name>`;
   - new Lingui strings render as message ids in a production build until the catalogue has
     them, so run the extract before the spec asserts copy.
9. **Review and acceptance:** Opus 5.5 xhigh and Codex Sol 6.2 xhigh over the diff; Codex
   re-verification on a fresh build; full suite; pre-push note to root.

## The second worked example: `/companies/$cui`

What the company profile adds to the model (plan: `companies-profile-plan.md`):

- **A privacy switch that fails closed** (PRIV-GC4D, open with the owner; root's interim rule
  of 2026-11-30):
  - `isCompanyProfileOpen(profile)` (`src/features/private-companies/seo/company-profile-access.ts`)
    is true only when the registry is published and `legalPersonEligibility` is `eligible`.
  - Everything else is closed: a person trading under their own name (PFA, II, IF, AF, PF), an
    unresolved or unverified form, a missing field (an older API, an old recording), a failed
    read. It is never keyed on the legal-form text or the CUI's length.
  - Closed means `noindex,follow`, and no canonical, `og:url`, hreflang, route og/twitter tags
    (`buildRouteHead({ social: false })`) or JSON-LD. There is no markdown either: `covers()` is
    false, so the `Link` header advertises no `.md`. And no WebMCP tools.
  - The closed title carries no name: "Profil firmă — CUI <cui> — Transparenta.eu". The page
    body is unchanged. The owner's answer flips the switch in one place.
  - "Open" means an eligible legal person, not "public". Under the owner's PRIV-GC4D decision
    (30 Nov 2026), sole traders stay public with their names masked by the API. Their pages
    stay on the closed head until the owner rules on indexing them.
  - No static discovery file (`sitemap-sections.xml`, `llms.txt`) lists a single company; a test
    pins it. Company pages are listed only by the API's own list, through the `companies` child
    sitemap (owner, 3 Dec 2026). That list holds open legal persons whose page shows a filed year
    or public money.
  - The field rides on the `CompanyProfile` document. An API that refuses it gets the same
    document again without it, and that answer reads closed. So the client is released only
    where the API serves the field, or every company page closes.
- **Status (C1):** `canonicalCompanyCui`. `RO`, spaces and leading zeros 301 to the digits.
  More than 10 digits (a CNP has 13) is a 404 before any read, and its head and tab title
  repeat no code. On a cold request that 404 is the root's page, which masks any run of 11 or
  more digits in the address it prints. A timed-out read is a 503, and only the API's `null` is
  a 404. The shared response helpers live in `src/lib/ssr/page-response.ts`.
- **Head (C2–C5):**
  - The title is "Name — CUI <cui> — Transparenta.eu".
  - The description names the form, the place, and the latest filed year's turnover and
    employees. Too long: the place goes first, then the figures.
  - The JSON-LD is a `WebPage` (`isBasedOn` the ONRC and Ministry of Finance datasets) plus an
    `Organization` with `name`, `legalName`, `taxID`, the CUI as identifier, and county and
    country only. It carries no street, founding date, url or people.
  - The variant key is `plati`.
- **Body (C6):** the public-money chart's data as a collapsed table (`company-money-table.tsx`),
  with the current year marked partial.
- **Markdown (C8):**
  - The statements year by year, with their gaps and publisher. The net result is the
    evaluator's. Where it is held for want of a typed loss, the admitted profit has its own
    "Profit net" column, as the page names it.
  - ANAF's fiscal CAEN code, named as the page names it ("Cod CAEN fiscal ANAF"): a source
    observation, never a declared main activity.
  - Public money by year, with PNRR commitments apart: they are obligations, never summed with
    payments.
  - The full CAEN list and the sources.
  - A markdown-only extra (owner's Q1): who buys from the company, read by `prepare`
    (`company-markdown-extras.ts`). The read has its own cap of one in flight per pod and a 4 s
    deadline. Its slot is freed when the read settles, or at 15 s, when the read is aborted,
    whether it settles or not. There is no retry. A miss says the payers "could not be read just
    now".
  - Text from the data goes through `mdText` alone, which escapes `|` once. `cell(mdText(…))`
    escapes it twice, and GFM then splits the row.
- **Withheld codes (PROC-DG0B):** when the API withholds a code's direct purchases
  (`CompanyDirectPart.withheld`), the page, the markdown and the tools say nothing about direct
  purchases: no tab, no count, no "none found", no field, and no direct line, column or receipt
  from the profile's public money. Contract awards still show.
  - The API's public money already drops a D6-withheld code's direct money (server
    `withSupplierDisclosure`), so nothing is hidden while the payer read is unknown.
  - Open with root: a code withheld only because the names view does not clear it.
- **Tools (C11):** `get_company_summary`, `get_company_financials`, `get_company_public_money`
  and `show_company_payments`. The public-money tool answers its payers as `loading` until the
  page has read them. Each newest record carries its kind and the record page its row links to.
  A closed company has no tools.
  In `get_company_public_money` an amount that was not published is null, with `recordsWithoutAmount`; receipts
  without a year are in `undated`. A number of direct purchases that holds January to March 2018 has a `countNote`.
  `get_company_financials` lists the years of the page's chart; `form: IFRS` marks a year filed on that form.
- **Carve-outs (owner, 2026-11-30):**
  - CSEO-029: the internal ids in the hydration data (`registry.scopeKey`,
    `mainActivity.activity.cacheKey`). They hold no personal data and the page relies on them.
  - CSEO-030: the two re-reads after hydration, the D6 publication check and the registry pin.

## Checking a page by hand

```bash
B=http://127.0.0.1:3013   # a production build, never the Vite dev server (it intercepts .md)
curl -s -D - -o /dev/null "$B/entities/4267117"                          # Content-Signal, Vary, Link
curl -s -H 'Accept: text/markdown' "$B/entities/4267117" | head -40       # the markdown
curl -s -o /dev/null -w '%{http_code}\n' -H 'Accept: application/json' "$B/entities/4267117"   # 200, never 500
curl -s -o /dev/null -w '%{http_code}\n' "$B/entities/999999991"          # 404
curl -s "$B/ai/entities-parameters.json" | head -5
```

## Known limits

- **Partial years:** a year later than the data's newest complete year is marked "(parțial)", without a
  month.
  - The year is `Entity.budget.latestCompleteYear`: the newest year with twelve months loaded. It is
    the dataset's, the same for every entity, not the entity's own, so an entity that stopped reporting
    mid-year is not caught.
  - Without the year (no budget profile, an older API), the calendar decides: its current year and later.
  - The API exposes no "last reported month"; root has logged it as a server ask.
- **Server-rendered sections:** expenses and subordinates stay browser-rendered in the HTML.
  They reach agents through the markdown (D2).
- **Accessibility carve-outs:** muted-text contrast (SEO-027) and nested accordion triggers
  (SEO-028).
- **Privacy carve-out:** institutional addresses in the hydration data stay (SEO-030).
- **URL state:** the expense search term is not in the URL (SEO-032).
- **Sidebar headings:** the group titles stay `<h2>` inside the navigation (deliberate; they
  come before the page's `<h1>` in source order).
- **Origin trial:** WebMCP is behind Chrome's origin trial until the owner registers a token.
- **Caching:** pages are `no-store`. If caching returns, a negotiated markdown answer stays
  `no-store` and the `.md` URL is the one to cache.
- **Deferred from the pilot** (Codex tracker, 2026-11-29), each a partial pass of its contract
  item:
  - SEO-012: no `dateModified` in the JSON-LD, because the API serves no reliable date for the
    data (an owner decision).
  - SEO-015: expenses and subordinates are browser-rendered in the HTML (the markdown carries
    them).
  - SEO-016: the commitments deep link is a loading frame without JS.
  - SEO-017: the related views are buttons, not crawlable links.
  - SEO-019: the main outline jumps from H1 to H3.
  - SEO-021: state variants advertise their markdown in the `Link` header only, with no HTML
    alternate.
  - SEO-033: the campaign link text doesn't name its campaign.
- **Deferred from the company profile** (Codex tracker `companies-seo`, 2026-11-30):
  - CSEO-014, the statement files' provenance: the files come from a read that runs only in the
    browser, when a Ministry year opens (owner's rule of 28 Nov), so neither the HTML nor the
    markdown names them.
  - The markdown's statements table carries turnover, net result and employees per year. The
    statement matrix's detail lines, which the page shows behind a click, are not in it.
- **Company withdrawn after the server render:** when the browser later hides a company the
  server rendered open, that document keeps the server's meta tags and JSON-LD. The tab title and
  the tools drop it.
