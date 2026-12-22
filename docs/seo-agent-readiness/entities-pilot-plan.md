# SEO, SSR and agent readiness: the `/entities/$cui` pilot

Plan, 2026-11-28 (session `client-seo-ssr-20261128`, branch `feat/seo-ssr-20261128`).
Owner's direction for this session (2026-11-28): build one domain, `/entities/$cui`, into a
working model for SEO, SSR and AI agents. Implement, fix and test it, have Codex Sol 6.2 xhigh
review and test it in a real browser, then document it as the reference the other domains
follow. Owner's choices so far:
- Markdown comes from our own renderer in the app.
- AI policy is search yes, answers yes, training no.
- WebMCP starts as a small read-only spike.

Three kinds of agent are served:
- **Retrieval agents** fetch over HTTP and run no JavaScript.
- **Browser agents** read and drive the React page.
- **Tool agents** call the page's WebMCP tools.

## 1. The page contract (definition of done)

Each line is checked on a production build and on dev-chronos. Together they are the
reference model the other domains copy.

| # | Area | The page must… |
|---|---|---|
| C1 | Status | Answer 200 for an entity, **404** for a CUI the API says does not exist, and 503 (as today) when the SSR deadline wins. Never 500 because of an `Accept` header. |
| C2 | Head | Have one `<title>` and a description of 160 characters or fewer, in the request's language (Lingui, `translatorFor(locale)`). |
| C3 | Canonical and language | Have one `<link rel="canonical">` (no `<meta name="canonical">`). Have `hreflang` ro / en / x-default on the `?lang=en` pattern the NGO and companies-hub heads use. Variant URLs follow decision D1. |
| C4 | Social | Set `og:title`, `og:description`, `og:url`, `og:image` and `og:locale`, and the twitter tags, all from the same builder as the title. |
| C5 | Structured data | Carry JSON-LD that describes the entity truthfully. The `@type` follows `entityType`: `GovernmentOrganization` for a public authority (UAT, ministry, public institution), `Organization` otherwise (D5: entities named after a person are treated the same). Each carries the CUI as an identifier, plus `BreadcrumbList` and the page's `WebPage` with `about`, `dateModified` and its source. Serialised with `serializeForInlineScript`. |
| C6 | Body without JS | Put the `<h1>`, the KPI figures, and the financial evolution **as a table** (year, income, expenses, balance, unit) in the HTML. Name the sources, period and unit in text. Use crawlable `<a href>` links to related pages. Show no "Se încarcă" in the content an agent reads. Further sections follow decision D2. |
| C7 | Semantics | Have one `<main>` (today there are two), headings in order, the "work in progress" banner outside the content heading tree, charts with an accessible name, and their data in the table. |
| C8 | Markdown | Answer `Accept: text/markdown` (and `/entities/<cui>.md`) with markdown made from the same render. Front matter carries title, description, canonical, language and retrieval time; then the content, tables kept; JSON-LD at the end. Status and cache headers match the HTML's. Send `Vary: Accept`, `Content-Signal: search=yes, ai-input=yes, ai-train=no`, and `Link: <html>; rel="canonical"`. |
| C9 | Discovery | The HTML carries `<link rel="alternate" type="text/markdown">` and `Link: </llms.txt>; rel="describedby"`. `/llms.txt` follows the llmstxt.org shape and documents the entity page and its URL parameters. `robots.txt` declares the Content Signals line. |
| C10 | URL state | Every view setting stays in search params (it already does). `/ai/entities-parameters.json` matches `entitySearchSchema`. |
| C11 | WebMCP | Where `document.modelContext` exists, the page registers read-only tools (§3, slice S4) and unregisters them when it unmounts. Elsewhere it does nothing and throws nothing. |
| C12 | Accessibility | axe reports no serious or critical violations on the page (light and dark, phone and desktop). Keyboard reaches every control. |
| C13 | Privacy | Loader data, markdown and tool outputs carry only fields the page shows. No person's name beyond what the page already prints. |
| C14 | Cost | On the production build, TTFB on the default path stays within 10% of the baseline (~0.46 s → ≤ ~0.51 s) and HTML size within 15%. The browser makes no extra reads after hydration. Any new server read (D2) runs in parallel with entity details under the same deadline; a read that would break this budget does not ship. |

## 2. Baseline (measured 2026-11-28 on dev-chronos, client dev 19e7ccf9e)

`/entities/4267117` returns 200 in 0.54 s, 122 KB, `private, no-store` + `CDN-Cache-Control: no-store`.

**Working today:**
- Entity name in the title and the `<h1>`.
- Three KPIs in the HTML: income, expenses and balance, with YoY change.
- A link canonical and og/twitter tags.
- An FAQ.

**Gaps:**
- **C1:**
  - `/entities/999999991` returns 200 with `index,follow`, a self canonical and the title "999999991 - Buget 2025". `/entities/abc` and `/entities/999999991?view=ins` do the same.
  - `/entities/1` is "EXEMPLU FAMILIAL AF", a real entity named after a person (see D5).
  - The control probe passes: `/ngos/999999991` returns 404, so `notFound()` reaches the response.
  - `Accept: text/markdown` (or `application/json` or `text/plain`) without `text/html` returns **500** JSON `Only HTML requests are supported here`. The cause is TanStack Start's `createStartHandler`, which rejects non-HTML Accept on page requests.
- **C2:**
  - The title takes the source's upper case ("MUNICIPIUL BUCURESTI - Buget 2025 | …"), while the h1 says "Municipiul Bucuresti".
  - The description has "Balanta" without diacritics and "din județul MUNICIPIUL BUCUREȘTI".
  - The strings are hard-coded per locale, outside Lingui.
- **C3:**
  - There is a `<meta name="canonical">` as well as the link.
  - There is no hreflang.
  - `?lang=en&year=2024&view=…` gets an English title for 2024 but a canonical to the bare Romanian URL.
- **C5:** the JSON-LD is `Thing`, with population as the formatted string "2,12 mil.".
- **C6:**
  - The main text is 1.6k characters. There are 0 tables.
  - The financial evolution chart has no data in the HTML, although its series is already in the SSR payload (`GetEntityBudget` trends).
  - The map shows "Se încarcă harta…".
  - Expenses and subordinate institutions are headings with skeletons (client reads, per `docs/entity-page-ssr-loading.md`).
- **C7:**
  - Two `<main>` landmarks.
  - Four mega-menu `<h2>`s and the banner's `<h2>` come before the `<h1>`.
- **C9:**
  - `llms.txt` is from the early routes and not in the spec's shape.
  - The root head carries non-standard `ai:*` meta tags.
- **C11 and C12:** not measured yet. Codex's baseline run (S0) measures them.

## 3. Slices

Each slice:
1. merges `origin/dev` first;
2. runs heavy steps under `flock -x /home/sysadmin/projects/agent-sessions/client-heavy.lock`;
3. ends with `yarn run check`.

I tell root before any catalogue extract (own ids only, ro and en filled by hand). Sizes
include tests.

| Slice | What | Main files | Size |
|---|---|---|---|
| **Setup** | Hard-link `node_modules` from the main checkout (merge-worktree traps note). Production build under the flock, with CI's `VITE_*` env and the API proxy target inlined at build time against the dev API. Start the server on a free port in the worktree range and record it in the QA README. The QA launcher never starts a server. | none in the repo | — |
| **S0** Baseline QA | Codex Sol 6.2 xhigh, with a browser, audits the page against C1–C14 on a local production build and on dev-chronos. It runs agent-browser `a11y` (axe), loads the page with JS on and off, and probes headers and Accept. It writes a tracker, and opens no code. | `~/projects/devostack/qa-trackers/client-seo-ssr/` (BRIEF, ISSUES, NOTES, evidence), tmux `qa-client-seo-ssr` | no code |
| **S1a** Markdown spike (D3) | Both approaches on the entity page, behind a dev-only switch, never committed to `dev` as is. A comparison note with both outputs side by side and the measures listed under D3. The owner chooses. | scratch branch, `docs/seo-agent-readiness/markdown-spike.md` | ~400, thrown away |
| **S1** Accept guard and markdown | **Site-wide:** page requests with no `text/html` or `*/*` are served HTML, not the 500. **Allow-listed routes (only `/entities/$cui` in the pilot):** `text/markdown` negotiation and the `.md` suffix. The markdown is made by rendering the HTML through `startFetch` and converting the single `<main>`; chrome marked `data-agent-skip` and `nav`/`footer`/`aria-hidden` are dropped. Adds the C8/C9 headers and runs inside `withDaNameScope`. **Checks at the start:** (1) The 500 comes from `executeRouter` in `createStartHandler`, which only page renders reach. The guard only adds `text/html` at the lowest q, so the `/api/v1/graphql` proxy, share images and `portfolio.json` keep their own negotiation; a test pins each one. (2) Confirm `<main>` is complete (not Suspense fallbacks) when a normal browser UA gets a streamed render, behind the delay proxy, before the converter is sized. | `src/server.ts`, new `src/server/agent/{accept,markdown-response,html-to-markdown}.ts` | ~600 |
| **S2** Head and 404 | **Shared builder:** extends `src/lib/page-head.ts` with locale, hreflang, robots, og:locale, image and JSON-LD; this is the builder every domain will reuse. **Entity head:** rebuilt on it (C2–C5, D1, D4), with Lingui strings. **Loader:** `notFound()` when the API definitely answers "no such entity" (null entity, not a failed or timed-out read); I verify that answer first. Both loader paths get it: the default bootstrap, and the `view=ins` branch on redesign deployments (dev-chronos is one), which today returns `complete` with no entity. **Affected and tested too:** `/primarie/$cui`, which shares the head builder and page-core. **Root head:** drops the `ai:*` metas for the standard links. That edit is to the site shell, so it goes through root and client-dev-polish first. | `src/lib/page-head.ts`, `src/features/entities/seo/entity-share-seo.ts`, `entity-page-route-policy.ts`, `src/routes/entities.$cui.tsx`, `src/routes/primarie/$cui/*` (tests), `src/routes/__root.tsx` | ~600 |
| **S3** Body without JS | **Financial evolution:** a `<figure>` with a one-line summary and a `<details>` data table built from the SSR'd series (no new read). **Map:** a text fallback in place of "Se încarcă harta…". **Landmarks:** one `<main>`, and the banner moves out of the heading tree. **Sources:** a sources line with source, period and unit. **More SSR content:** whatever D2 decides. **Ownership:** the two `<main>`s and the banner are site-shell code. Before sizing, I ask root who owns them, because client-dev-polish has a shared-chrome push queued. | entity page components under `src/components/entities/` + `src/features/entities/components/`, site shell main/banner | ~400 (+ D2) |
| **S4** WebMCP spike | **Hook:** `useWebMcpTools(tools)` feature-detects `document.modelContext.registerTool`, registers in an effect (so SSR is safe), and unregisters by aborting on unmount. JSON Schema comes from zod 4 (`z.toJSONSchema`). Local types, no package. **Entity tools, all read-only except navigation:** `get_page_summary` (what the page shows: name, CUI, period, unit, KPIs, canonical, markdown URL); `get_data_sources`; `set_entity_view` (year/period/normalization/currency/view through `entitySearchSchema` and the router); `search_entities` (the existing entity search); `open_entity`. **Origin trial:** the token goes in a `<meta http-equiv="origin-trial">` from an env var; the owner registers the token. **At the start:** read Chrome's imperative-API, best-practices and secure-tools pages. Only `registerTool(tool, { signal })` and abort-to-unregister are verified so far. The return contract and the confirmation method are not. | new `src/lib/webmcp/`, entity tools beside the page | ~450 |
| **S5** Discovery files | **`llms.txt`:** rewritten in the spec's shape (H1, summary, a section per domain with links; the entity page in depth, with `.md` links and parameters). **`/ai/entities-parameters.json`:** refreshed. **`robots.txt`:** adds `Content-Signal: search=yes, ai-input=yes, ai-train=no` (syntax from draft-romm-aipref-contentsignals, as Cloudflare's own robots.txt writes it), keeps today's bot rules, and records the owner's policy and its date in a comment. | `public/llms.txt`, `public/ai/entities-parameters.json`, `public/robots.txt` | ~250 |
| **S6** Acceptance | **Tests:** Vitest for the head, Accept parsing, the markdown converter (fixtures) and the WebMCP hook (a fake `modelContext`). Playwright integration on the entity page with JS off: status, head tags, table rows, markdown, 404, and tools through an injected fake `modelContext`. One manual check in real Chrome (Zeus has 157) with `#enable-webmcp-testing` and the Model Context Tool Inspector, because the fake only proves the hook matches my reading of the API. **Measurement:** TTFB and size on the production build (C14). **Re-test:** Codex re-runs S0 and verifies its issues. **Review:** Opus 5.5 xhigh and Codex Sol 6.2 xhigh review the diff. **Write-up:** `docs/seo-agent-readiness.md` becomes the reference: the contract, the helpers, the entity page as the worked example, and the rollout checklist. **Push:** pre-push note to root; root pushes. | tests beside the code, `tests/integration/`, `docs/seo-agent-readiness.md` | ~500 |

Order: Setup and S0 first (S0 may reorder S1–S3); S2 runs while S0 does. Then **S1a** (the D3
spike: both markdown approaches, compared, the owner chooses), then S1 with the chosen approach,
then S3 → S4 → S5 → S6. S2 comes before S1 because the markdown front matter and the WebMCP
summary read the head. Each slice is a
commit; I send a pre-push note to root per milestone, not per slice.

## 4. How Codex tests

- **Model:** `gpt-6.2-sol`, `model_reasoning_effort=xhigh`, normal tier, devostack account (`check-codex-account.sh`).
- **Browser:** agent-browser or this worktree's Playwright.
- **Reach:** network only to `127.0.0.1:<port>` (this worktree's production build, port checked to belong to the worktree) and read-only GETs to `https://dev-chronos.transparenta.eu`. No database, cluster, kubectl or ssh, no source sites, and no outside scanners (isitagentready, Rich Results Test) without the owner's word.
- **Sandbox:** workspace-write in the tracker folder only. It cannot write to the repo.
- **Before using a result:** I read the command list in its rollout, and throw the result away if any command reached outside.
- **Issue prefix:** `SEO-`, in that folder's `ISSUES.md`, per the QA `PROTOCOL.md`.

## 5. Decisions for the owner

**Carve-outs from the contract (owner, 2026-11-28, after the S0 baseline):**
- **C12, accessibility:** SEO-027 (contrast of muted text) and SEO-028 (nested interactive accordion triggers) are out of the pilot and recorded as known issues.
- **C13, privacy:** SEO-030 (institutional street addresses in the hydration data) stays as is. Public institutional data is not held to the "only what the page shows" rule.
- **C14, cost:** only duplicate reads count (SEO-031). A browser read that repeats data the server already sent fails the contract; reads for client-only sections (map, expenses, subordinates, reports) do not.
- **C10, URL state:** the expense search term is not put in the URL (SEO-032).

**Answers (owner, 2026-11-28):**
- **D1:** (a), noindex the variants. `lang` is exempt.
- **D2:** first (a), measured first and within the C14 budget. Measured on 2026-11-28: on the bare URL the reads need the report type that the first two reads return, about +100 ms per page view (≈3× the budget). The owner then chose **markdown only**: agents' markdown gets the top spending chapters and subordinate institutions, read for that request alone, and the HTML is unchanged.
- **D4:** "Name — Buget YYYY — Transparenta.eu" (the stated default; not contested).
- **D5:** (b), the same as other entities. C13 still holds: nothing beyond what the page prints.
- **D3: (B) only** (owner, 2026-11-28, after the S1a spike, `markdown-spike.md`). Markdown comes only from a route's own renderer, written from its data. There is no HTML converter, and a page without a renderer answers markdown requests with HTML. The `@axe-core/playwright` devDependency is approved.
- **D3 as first asked.** Before choosing, the owner wanted both markdown approaches tested side by side on the same pages (slice **S1a** below):
  - **(A) Converter over the render.** The server renders the page as today, then turns the `<main>` HTML into markdown (`node-html-markdown`). One code path serves every page, and it cannot show more than the page does. But its quality is only as good as the HTML: KPI cards come out as fragments, button text leaks in, and charts are lost unless they have a table.
  - **(B) Markdown from the route's own data.** In `src/server.ts`'s `createStartHandler` callback the loaders have already run. A route's `toMarkdown({ loaderData, queryClient, locale })` writes the document from the same data, with the client's formatters and Lingui strings, and no React render. The document is curated: summary, KPI table, trend table, top chapters, sources, parameters, links. It costs per-route code and needs a test that it prints only fields the page shows.
  - **Hybrid:** (A) as the default for every page, (B) where a page needs better.
  - **Measured on** `/entities/4267117` (RO and `?lang=en`), a small entity, and a missing CUI:
    - completeness against C6;
    - every number checked against the page;
    - tokens;
    - server time;
    - lines of code per route;
    - privacy (fields);
    - how each breaks when the UI changes.
  - The `@axe-core/playwright` devDependency was open then; it is approved now (see the D3 answer above).

The questions as they were asked:

- **D1 Variant URLs** (`?year`, `view`, `period`, `normalization`, …):
  - (a) any non-default state gets `noindex,follow`, no canonical and no `og:url`. This is the site's rule on `/national-budget/analytics` and `/alegeri/analize`. Recommended. `lang` is not a state key: `?lang=en` alone is the indexed English page that the hreflang points to.
  - (b) canonical to the bare page.
  - (c) index each year's page (canonical keeps `?year`).
- **D2 More content on the server:**
  - (a) also read the top expense chapters and the top subordinate institutions on the server, in parallel with entity details and inside the existing 2 s deadline. A miss leaves that section to the browser, as today. Measured first; ships only within the C14 budget. Recommended, because these are what a reader or an agent asks of an institution. This revisits the 2026-09-23 decision record.
  - (b) only the table of data already loaded.
- **D3 Dependencies:**
  - a runtime HTML→markdown converter (`node-html-markdown`; otherwise ~200 hand-written lines);
  - `@axe-core/playwright` as a dev dependency for an axe test in CI. Audits work without it, through agent-browser `a11y`.
- **D4 Title format:**
  - "Municipiul Bucuresti — Buget 2025 — Transparenta.eu": the h1's casing and the " — " that the NGO, elections and INS heads use;
  - or keep " | ".
  - Every domain follows the choice.
- **D5 Entities named after a person** (an "AF", or a PFA/II-like type, such as `/entities/1`, "EXEMPLU FAMILIAL AF"):
  - (a) the page stays, but gets `noindex`, no JSON-LD, and no markdown beyond what the page shows. Recommended.
  - (b) treated like every other entity.
  - In both cases I first list which `entityType` values are named after people.
- **Owner action, not a decision:** register the WebMCP origin-trial token for the domain (Chrome 149+). The spike works under `chrome://flags/#enable-webmcp-testing` without it.

## 6. After the pilot

- **Rollout order:** parliament (brief item 1), then legislation (client-legislation reviews), then companies (client-companies reviews), then NGOs, public enterprises, procurement (PROC-KB0Z's pages, with procurement-da-client), justice, elections and INS.
- **Per domain:** the shared builder, a markdown allow-list entry, the table fallbacks, its tools, and its llms.txt section. The contract (§1) is the checklist.
- **Held until the owner decides:** page caching and `Vary` taking effect (pages stay `private, no-store`), generated sitemaps, indexing on dev, `llms-full.txt` and a `/skills/SKILL.md` (neither is in the specs).
