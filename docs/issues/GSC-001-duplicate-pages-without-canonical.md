# GSC-001: Pages Google cannot tell apart — "Duplicate without user-selected canonical"

**Status:** the three reported families are fixed and live (prod 7 December 2026, 21:58Z, main 49f09e17d). The audit's
A1, A2, A3, A5 and A6 are fixed on `fix/gsc-audit-20261208` (owner's choice, 8 December 2026); A7's canonicals on
`fix/small-fixes-20261208` (8 December 2026); A4 and A7's policy titles on `feat/seo-pairs-20261224`. The other items
under "To do" are open.
**Owner:** client SEO session (work reference gsc-duplicates-20261207). **Priority:** P1 for record pages served as a
generic shell; P2/P3 for the rest (see the audit).
**Related:** `src/lib/page-head.ts` (`buildRouteHead`), `src/features/parliament/seo/`, `docs/seo-agent-readiness.md`,
`src/server/sitemap/child-sitemaps.ts`.

## What happened

Search Console (7 December 2026) reported about 57,100 URLs as "Duplicate without user-selected canonical". In its
1,000 examples: 564 `/cookies?redirect=…`, 274 `/charts/…`, 159 `/parlament/…`; 904 had a query string. Google had
folded distinct records into one: URL Inspection of `/parlament/proiecte/23604` (PL-x 690/2026) showed another bill,
`/parlament/proiecte/23510` (PL-x 779/2026), as Google's canonical. Both are distinct records in the API and on cdep.ro.

The cause, per family:

| Family | What the server sent | Why Google merged |
|---|---|---|
| Parliament records (bills, votes, members, sittings, committees, groups, agenda days, the hub) | The same shell for every record: title "Transparenta.eu", no canonical, the bills' H1 the fixed "Proiecte legislative". The routes had no loader and no head; the record was read in the browser only. | Identical server HTML for distinct records, no user-selected canonical. |
| `/cookies` | Every page's footer and the consent card linked to `/cookies?redirect=<the current address>`; on `/cookies` the link nested its own address. | One crawlable URL per page of the site, all the same settings page. |
| `/charts/$chartId` | An `ssr: false` editor/share view: a shell with no canonical and no robots for every chart and every view of it (`?z=` carries the chart), including the literal `/charts/$chartId`. | User-made views without a public target, each its own URL. |

## What was done (7 December 2026)

Owner's decisions (question tool): three separate changes; record tabs and filtered views `noindex,follow`; the hub and
each list's page one indexed; all Parliament detail types included; no Cloudflare rule, no Search Console validation,
no mass reindex.

- **Parliament** (`fix/gsc-parliament-20261207`: 0740245fe, d5304ac06, 75af85c41): each record route reads its record
  on the server under the entity SSR deadline and seeds it under the page hook's key (`parliament-record-queries.ts`,
  `parliament-record-loader.ts`); `parliament-head.ts` builds its own title, description, self-canonical (from the
  record's key; a bicameral twin names `canonicalBillKey`) and ro/en alternates. Missing record → 404; failed or late
  read → 503 `no-store` with no record head. Tabs, `?alegere=`, roster filters, list filters and page 2+ →
  `noindex,follow`; a sitting's `?interventie=` keeps the sitting's canonical; old speech links 301 to their sitting.
  The bill page's H1 is the bill's title. Mapped records carry what their pages draw (related-vote summaries, ballot
  counties) so the server HTML and hydration agree.
- **Cookies** (`fix/gsc-cookies-20261207`): `CookieSettingsLink` — href is always `/cookies`; the way back travels in
  history state; old `?redirect=` still read; a nested link 307s to `/cookies`; the return guard refuses personal codes
  however spelled (CSEO-033) and the settings page itself.
- **Charts** (`fix/gsc-charts-20261207`): `/charts/$chartId` says `noindex,follow` in its server HTML, no canonical;
  placeholder ids are never saved. `/charts` keeps its canonical.

Checks: full suite 16,564; CI's Build step; Playwright 149 (including `tests/integration/parliament-record-heads.spec.ts`,
which holds two distinct bills to two canonicals, titles and H1s); raw anonymous GETs of 40 addresses on a built server,
on dev (pin 49f09e17) and on prod — all as designed.

### How to verify (no JavaScript, as a crawler sees it)

```bash
for p in /parlament/proiecte/23604 /parlament/proiecte/23510; do
  curl -s https://transparenta.eu$p | grep -oE '<title>[^<]*</title>|<link rel="canonical"[^>]*>|<meta name="robots"[^>]*>'
done
curl -s https://transparenta.eu/ | grep -o 'href="/cookies[^"]*"' | sort -u        # only href="/cookies"
curl -sL 'https://transparenta.eu/charts/%24chartId?view=overview' | grep -o '<meta name="robots"[^>]*>'   # noindex,follow
```

Then the owner watches the Search Console report fall as Google recrawls (no validation request).

## Site-wide audit (8 December 2026, prod)

Method: every route file (`src/routes`, 216) was listed; for each public route pattern, real addresses were taken from
the section sitemap, the child sitemaps (three each), links in the server HTML, the integration fixtures' recorded
records and the API; each was fetched raw (no JavaScript) and its status, title, canonical, robots and H1 compared,
within a pattern too (two records with one title or canonical): about 195 addresses across the public route patterns.

### Same weakness: what the audit found

| # | Pages | What the server sends | Risk | Suggested fix |
|---|---|---|---|---|
| A1 | `/classifications/functional/$code`, `/classifications/economic/$code` and their index pages | The generic shell: title "Transparenta.eu", no canonical, no robots, no H1 (the route has `staticData.title` only; the page is drawn in the browser). | **P1** — the Parliament failure: hundreds of distinct codes, one shell. | A loader reading the classification (static data) and `buildRouteHead` with the code and its name; or `noindex,follow` if not meant for search. |
|  | ↳ **Fixed (8372e550a): each code is named from the static lists on the server, self-canonical (`70.00` names `70`); an unknown code, a list search and the tree view are `noindex,follow`; a code missing from the English list offers no English page.** |  |  |  |
| A2 | `/ro/learning`, `/en/learning`, every path, module and lesson | The generic shell: "Transparenta.eu", no canonical, no H1. | **P1** — distinct lessons indistinguishable. | Head from the lesson the loader already reads (title, description, self-canonical; `/ro` and `/en` as alternates). |
|  | ↳ **Fixed (83e25dff2): paths and lessons name themselves in their language's path (`buildRouteHead({ languagePaths })`); the 23 lesson texts served under several paths name their home path (the module holding the content folder); a lesson with no text in a language is `noindex,follow` there and offers only the languages it has; the hub (a reader's dashboard that sends a first visit to onboarding), onboarding and certificates are `noindex,follow`.** |  |  |  |
| A3 | `/maps/editor`, `/maps/datasets` (and their `$id`, `new`) | Generic shell, no canonical, **no noindex** (`ssr: false`). | P2 — user tools, as the charts editor was. | `head: () => ({ meta: [{ name: 'robots', content: 'noindex,follow' }] })`, as `/charts/$chartId`. |
|  | ↳ **Fixed (67ec3788d).** |  |  |  |
| A4 | PNRR: `/pnrr/proiecte/$projectKey`, `/pnrr/organizatii/$cui`, `/pnrr/judete/$countySiruta` and the lists | Own title (raw key: "Proiect PNRR pnrr-project-v1:…") but **no canonical**, no H1 (`ssr: false`). | P2 — no canonical to consolidate query variants; thin titles. | Self-canonical via `buildRouteHead`; a project/organisation name in the title (a server read), or noindex until then. |
|  | ↳ **Fixed (`feat/seo-pairs-20261224`): the six addresses that only open a view of the dashboard (`judete`, `judete/$countySiruta`, `organizatii`, `proiecte`, `surse`, `verificare`) answer 301 from the server to `/pnrr?view=…`, with the language of the address and, from `proiecte`, a CUI; they validate no search, so no query is a 500, and a county that is no SIRUTA code is a 404. The project and organisation pages are `noindex,follow` with a title of their kind ("Proiect PNRR", "Beneficiar PNRR") and no canonical; their body is still drawn in the browser.** |  |  |  |
| A5 | Parliament committees of the same name in two legislatures (`cdep:0:1992:16`, `cdep:0:1996:16`) | One title, two canonicals (the description names the legislature). From the 7 December change. | P2 | Put the legislature in the committee title (`parliament-head.ts`). |
|  | ↳ **Fixed (f27492184).** |  |  |  |
| A6 | Election contests (`/alegeri/contest/ro:european:2007:…`, `…2009…`, `…2014…`) | Own canonicals, but one title and H1 for all ("România · Parlamentul European", H1 "România"). | P2 | Put the year or date in the contest's title and H1. |
|  | ↳ **Fixed (6d7bd0fc7 + review fix): the title and H1 name the ballot day; a locality is named with its county (`VICTORIA (IAȘI)`), since two localities share names.** |  |  |  |
| A7 | `/ins`, `/ins/seturi`, `/ins/comparatii`, `/provocare/termeni-si-conditii`; `/privacy`, `/cookie-policy` (also titled "Transparenta.eu") | Indexable, no canonical. | P3 — single pages, but listed in the section sitemap. | `buildRouteHead` (or `buildPageHead`) with a self-canonical; the policy pages their own titles. |
|  | ↳ **Canonicals fixed (`fix/small-fixes-20261208`): each page names its own address from the request's origin (read in the loader, as `/cookies` does), in the request's language; the terms, Romanian only, name one address in both, as a link (they had sent `<meta name="canonical">`). The catalog's search, filters and later pages, and a chosen comparison, are `noindex,follow` with no canonical, as the INS set and place pages already were; the hub's map choices keep its canonical.** |  |  |  |
|  | ↳ **Titles and descriptions fixed (`feat/seo-pairs-20261224`), in both languages: `/privacy`, `/cookie-policy`, `/terms`, and two pages with the same fault, `/achizitii/metodologie` and `/research/employees-data` (written in Romanian only: one address in both languages). `/agent`, a chat behind a sign-in, is `noindex,follow`.** |  |  |  |
| A8 | A record page whose record was not read (the API failed or was late; found 23 December 2026): an election, a contest, a place (`/alegeri/**`), an INS set and territory, a public enterprise, a buyer, a supplier, a contract award, a direct purchase, a court the site's own list lacks | 200 with a head made from the address: "Alegerea ro:european:2007", "Instituție CUI 4305857", some with a canonical of their own, some `noindex` | **P1** — a search engine or a chat app that comes at such a moment keeps the wrong title, or drops the good page. | A 503 with the site's generic head, as the Parliament records. |
|  | ↳ **Fixed (`fix/late-read-503-20261224`): the loader marks the page (`markRecordUnread`, `src/lib/ssr/page-response.ts`), its head says nothing of its own, and the server entry puts `Retry-After` and `no-store` on every 503. The page still reads its record in the browser. `src/routes/-late-record-heads.test.tsx` asks each route with a failing and a waiting API; `check-built-page-cache-headers.mjs` fails a build whose record page answers 200 without the API with another title, canonical or robots line than with it. A buyer or a firm shown by its CUI because a read that could name it failed (`nameUnread`), and a category of `/procurement/analytics` whose name was not read, are the same.** |  |  |  |
|  | ↳ **After the review (24 December 2026): a read the page can do without never costs it its place, whether it fails or is late. On the server such a read has a limit of its own, 2.5 s (`sideRead`, `src/lib/ssr/side-read.ts`); the reads that name the page keep the page's. A buyer named by its budget record, or a firm whose name was read, is a 200 under it without its figures, which the browser reads. A buyer's code of eleven or twelve digits, which the API refuses, is a 404. A local election reads its event first, and its mayoralties once for all pages: at four at once, 3 to 5 of 18 pages were a 503 before, none after; on a server just started, 1 of 36.** |  |  |  |
| A9 | Pages named and good, one of whose side reads failed: an INS set (its series), an INS territory (the county's and the country's references), `/parlament` (any band), a firm with no direct purchase (whether it has contract awards) | 200 `noindex,follow` with no canonical, until the next whole render | **P1** — a crawler that comes at that moment takes a good page out of the index. | Keep the page's robots line and canonical; the render is served once, uncached. |
|  | ↳ **Fixed (`fix/late-read-503-20261224`): the first three stay in the index. The firm's question now waits its turn (PROC-004), and only a page still without an answer is a 503: while its awards cannot be asked about, its robots line is not known. An act whose access signal failed stays `noindex` (legislation-plan.md §12). `check-built-page-cache-headers.mjs` fails one read at a time and compares the robots line and canonical of every 200.** |  |  |  |
| A10 | `/primarie/$cui`, `/ngos/$cui`, `/ngos/registry/$number`, `/maps/public/$mapId` | No limit on the server's read: with the API 15 s late, NGOs answered after 15 s, a public map after 31 s, a city hall not within a minute | P2 — a crawler gives up, and a reader waits on the page before. | The institution page's limit and its 503. |
|  | ↳ **Fixed (`fix/late-read-503-20261224`): the limit of the institution and company pages (`ENTITY_PAGE_SSR_DEADLINE_MS`, 2 s), then a 503 the browser completes. Late budget lines or yearly statements leave the page named, a 200 without them. Measured on dev before (single calls): city halls 0.2 s (0.8–4 s the first time a city was asked), NGOs 0.6–0.8 s. Open: To do T12.** |  |  |  |

### Checked and fine

Entities, procurement institutions, public enterprises and authorities, courts, justice cases (noindex), INS datasets and
territories, elections and election places, companies, NGOs (`/ngos/registry` noindex), legislation acts (`/text` 301s
to the act), the national budget, `/connect/mcp`, `/entity-analytics`, the Parliament pages above, charts and cookies.
`/primarie/$cui` and `/primarie/$cui/buget` are `noindex,follow` (one title across councils, but not indexed);
`/procurement/contract-awards/winners/$cui` is `noindex`. Old addresses redirect (`/achizitii`, `/ong`, `/justitie`,
`/intreprinderi-publice`, `/buget-national-2026`, `/budget-explorer`, `/companies/search`, `/procurement/search`,
`/alegeri/loc`, `/entities`, `/bugete-locale-2026`).

Not checked live: `/studii/**` and `/investitii-publice/**` answer 404 on prod (not released); `/maps/public/$mapId`
(no public map id found on prod).

### Rulings on the audit fixes (8 December 2026)

- The learning hub is not indexed: it is the reader's own dashboard and sends a first visit, a crawler's too, to
  onboarding. The paths and lessons are the indexable pages. Cost if wrong: the hub is not a search landing page.
- A contest's H1 names the place (with its county) and the ballot day, not the office: the office is the caption right
  above it. A town's mayor and local council contests of one day therefore share an H1 (their titles, canonicals and
  content differ).

## Keeping it from coming back

- Every public route names itself from the server: `buildRouteHead` with a title, a description and a canonical built
  from the record's own key, from data the loader read — or says `noindex,follow` (tools, filtered views, user-made
  pages). `staticData.title`, a `.lazy.tsx` head or a browser-only read is not a head for crawlers.
- A view of the same content keeps the base canonical; a different view is `noindex,follow` and names none.
- Two records never share a title: put what tells them apart (number, year, legislature, place) in it.
- A record the server could not name returns 503 (`markRecordUnread`). Keep the generic head and avoid adding
  `noindex` just because the read failed. Single direct purchases also require a positive decision under
  [PROC-007](PROC-007-purchase-records-out-of-search.md), so their 503 keeps the exclusion.
- A named page keeps its robots line unless required evidence is missing. This includes an act without its access
  signal and a direct purchase without clearance for all the records shown.
- A read the page can do without goes through `sideRead`. Which failed read may take a page down, and why, is the list in
  `scripts/lib/record-heads.mjs`; the built-server check fails any other. It needs an API that answers: GitHub's machines
  are refused, and there it says "NOT CHECKED". Run it on a build from a machine the API answers before a release that
  touches route heads or their reads.
- The guard: `src/routes/-crawler-heads.test.tsx` reads every route of the site as a crawler does. A page that may be in
  search has one title and one description of its own, one canonical, the pair of languages and, for a record, a breadcrumb
  whose levels are themselves in search. A page without one of them stands in a short list with its reason; a new route
  fails until it has them. Two lists say which pages must be in search and which only lead elsewhere: a `noindex` or a
  redirect by mistake, in one language too, fails. The built-server check reads real records with the API up and down:
  their status, title, canonical and robots line, not their pair or breadcrumb.

## To do

The owner asked (8 December 2026) for every other issue found to be listed here, to fix later.

| # | What | Where | Note |
|---|---|---|---|
| T1 | A4: the PNRR project and organisation pages in the index, under titles of their own | `src/routes/pnrr_.organizatii_.$cui.tsx`, `src/routes/pnrr_.proiecte_.$projectKey.tsx` | Kept out of search until the server reads the record (PNRR-001). An invalid organisation code answers 200 on the server too, `noindex`; its 404 is drawn in the browser. |
| T2 | Fixed on `feat/seo-pairs-20261224` (see A7) | | |
| T3 | Fixed on `feat/server-text-20261224`: the server's HTML holds a code's name as the heading, what the official list says of it and the codes above and under it as links; a list holds its chapters. A code neither list holds is a 404; one the site's own list does not hold is a 503 while the API's cannot be read | `classification-page-server.ts` | The site's own list names a code; the API's, kept in the server process for an hour, adds the codes it lacks. |
| T4 | Fixed on `feat/server-text-20261224`: a path and a lesson are drawn as for a guest without progress, on the server too, and the reader's progress is filled in where it stands. The interactive parts still load in the browser | the two lazy routes, `preload-lesson-at-address.ts` | The router waits for the lesson's own code before it takes the page over, so the served text never gives way to a skeleton. |
| T5 | Learning pages have no way in for a crawler, nor for a reader: no page of the site links to them, the hub is the reader's own page, and no sitemap lists them. 106 of their 170 addresses may be in search (24 December 2026: 6 path pages, 56 lessons in English, 44 in Romanian; the rest are second addresses of a lesson, or have no text in Romanian) | navigation, `child-sitemaps.ts` | A sitemap of these pages waits for a decision on whether the section is offered. |
| T6 | Fixed on `feat/seo-pairs-20261224`: the root gives every head the site's address (`match.context.siteUrl`, from `readSiteUrl`: the configured one, else the request's own, always https on the site's own host), so the browser names the same canonical as the server on a host without `VITE_SITE_URL`. No loader reads the address of the request | `src/routes/__root.tsx`, `src/lib/ssr/page-response.ts` | |
| T7 | A Parliament sitemap type (bills, votes, members, sittings) | server list + `child-sitemaps.ts` | Needs an API list and a privacy review (G6). |
| T8 | A chart opened straight from a link is not added to Saved charts | `src/routes/charts/$chartId/route.tsx` | `onEnter` does not run on the first client load (pre-existing). |
| T9 | Deferred review minors: a joint-sitting (`comun`) vote's description names the Camera Deputaților; an unknown Parliament group id answers 200 `noindex` like a group of another term; the cookie settings' way back drops a `#fragment` | Parliament heads, cookie link | Small. |
| T10 | Public map datasets are `noindex,follow` under a title of their kind (`feat/seo-pairs-20261224`) | `src/routes/maps/datasets/public/$publicId.tsx` (`ssr: false`) | A title of their own and a canonical need a server read, and the owner's word. |
| T11 | Done (the owner's order of 23 December 2026), on `feat/server-text-20261224`: page one of `agenda`, `comisii`, `grupuri` and `stenograme` is in the server's HTML, as `voturi` and `proiecte` were already, each row a link to its record. A read later than 2 s leaves the page as it was, stored by no cache | `src/features/parliament/api/parliament-list-ssr.ts` | On `grupuri` only the groups: the seats and the list of members are read in the browser. |
| T12 | Section pages with no limit on the server's reads: with the API 15 s late, `/national-budget` and its analytics answered after 30 s, `/entity-analytics`, `/ins/seturi`, `/public-institutions` and `/share/$code` after 15 s (24 December 2026). They name themselves, so nothing wrong is kept | their loaders | A limit as the hubs beside them have; measure the normal time first. |
| T13 | INS territories come near their 5 s limit: 20 real territories on dev took 2.5 s (median), 3.1 s (90%) and 3.2 s (slowest), 24 December 2026. A slower database makes them a 503 that passes | `src/routes/ins/teritorii/$siruta.tsx`, its two reads one after the other | The first read (`StatisticsTerritoryHub`) is the slow one: 1.9–2.2 s of it, single calls; the second (the county's and the country's references) takes 0.2–0.3 s and, late, no longer holds the page. Find why before touching the limit. |
| T14 | The error pages of institutions carry a code for a title: `/primarie/4305857` with a failed `GetEntityMetadata`, `GetEntityBudget` or `GetEntityLineItems` is a 500 titled "CUI 4305857 — Transparenta.eu", `noindex,follow` (1.6–1.8 s); `/entities/4305857` with a late one is a 503 under the same title (2.6 s). 24 December 2026 | their heads | An error status is not kept by a search engine, but a chat app may show the title. The site's generic head, as the other records. |
| T15 | Contract awards or the direct-purchase release switched off on purpose cannot be told from a gap while a new release is published: both are `SERVICE_UNAVAILABLE`, `procurementDaRelease.enabled` is false in both, and the API keeps the reason (`not_enabled`, `no_data`, `not_readable`, `not_deployed`, `republished`) in its log. So the pages are a 503 in both cases, right for a gap and wrong for a switch left off. In production all switches are on and none is planned off | API: `ca-records-schema.ts`, `da-release-schema.ts`; client: `contract-awards/$id.tsx`, `direct-acquisitions/$id.tsx`, `suppliers/$cui.tsx` | The API would have to say `extensions.reason: "not_enabled"` on the error, and give `procurementDaRelease` a field that tells switched off from not readable. Then: off is a 200, `noindex`, no-store, under a plain title without the code. Never by the wording of a message: a wrong `noindex` in a gap costs more than a 503. |
| T16 | Fixed on `feat/seo-pairs-20261224`: `/budget-explorer` with a choice of its own (`?view=…`, `?primary=…`) is `noindex,follow` under a title of its own; the bare address leads to `/national-budget` | `src/routes/budget-explorer.tsx` | |
| T17 | The civic lessons (`/primarie/$cui/buget/calendar`, `/provocari/<module>`, `/provocari/<module>/<challenge>/<step>`) are `noindex,follow` (`feat/seo-pairs-20261224`): each city hall has the same 22 pages with one text. A city hall that does not exist is a 404 | `buildCampaignSeoMetadata`, `src/routes/primarie/$cui/buget/route.tsx` | What brings them back: one address for each lesson, without a city hall, which the pages of a city hall name as their canonical. |
| T18 | Fixed on `fix/small-page-faults-20261228`: `/charts/new?lang=en` opens the new chart with `lang=en` | `src/routes/charts/new.tsx` | The two links to it on the chart list carry no `lang` yet. |
| T19 | A city hall that does not exist (`/primarie/999999999/buget`) is a 404 from the server; once the page's code runs, the browser's tab takes the title of the page asked for, under the not-found text | `src/routes/primarie/$cui/buget/route.tsx` | Only the server has the table of city halls. The status and the text stay right. |
| T20 | After a click inside the site some record pages (an INS set) have no structured data and no canonical until they are loaded from the server: their loader reads nothing in the browser | the record routes' loaders | Nothing for a crawler, which asks the server. |
| T21 | A court case's page is `noindex` and still names its own address, from `getSiteUrl()`: on a host without `VITE_SITE_URL` the browser adds a second canonical beside the server's | `src/routes/justice/cases/$code/$.tsx` | Name none, as `buildRouteHead` does for a page kept out of search. |

## Test notes

- `tests/integration/elections-contest.spec.ts` ("a mayor's race shows each other year on its deciding day", and at times
  the test beside it) fails now and then with "reads not answered from a fixture": the page's "same day" band reads three
  contests that have no recording (`ElectionResult-d198278f62c6`, `-d21481921201`, `-7f6fee9c0e1d`) when it scrolls into
  view. Seen on dev before this change too (dfddab010: 7 of 10 runs with three workers, 24 December 2026). To do: record them.

## Follow-ups

- See "To do" above (T1–T21).
