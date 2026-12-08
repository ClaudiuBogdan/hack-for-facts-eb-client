# GSC-001: Pages Google cannot tell apart — "Duplicate without user-selected canonical"

**Status:** the three reported families are fixed and live (prod 7 December 2026, 21:58Z, main 49f09e17d). The
site-wide audit below (8 December 2026) found more pages with the same weakness: open, each needs the owner's go.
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

### Same weakness, still open

| # | Pages | What the server sends | Risk | Suggested fix |
|---|---|---|---|---|
| A1 | `/classifications/functional/$code`, `/classifications/economic/$code` and their index pages | The generic shell: title "Transparenta.eu", no canonical, no robots, no H1 (the route has `staticData.title` only; the page is drawn in the browser). | **P1** — the Parliament failure: hundreds of distinct codes, one shell. | A loader reading the classification (static data) and `buildRouteHead` with the code and its name; or `noindex,follow` if not meant for search. |
| A2 | `/ro/learning`, `/en/learning`, every path, module and lesson | The generic shell: "Transparenta.eu", no canonical, no H1. | **P1** — distinct lessons indistinguishable. | Head from the lesson the loader already reads (title, description, self-canonical; `/ro` and `/en` as alternates). |
| A3 | `/maps/editor`, `/maps/datasets` (and their `$id`, `new`) | Generic shell, no canonical, **no noindex** (`ssr: false`). | P2 — user tools, as the charts editor was. | `head: () => ({ meta: [{ name: 'robots', content: 'noindex,follow' }] })`, as `/charts/$chartId`. |
| A4 | PNRR: `/pnrr/proiecte/$projectKey`, `/pnrr/organizatii/$cui`, `/pnrr/judete/$countySiruta` and the lists | Own title (raw key: "Proiect PNRR pnrr-project-v1:…") but **no canonical**, no H1 (`ssr: false`). | P2 — no canonical to consolidate query variants; thin titles. | Self-canonical via `buildRouteHead`; a project/organisation name in the title (a server read), or noindex until then. |
| A5 | Parliament committees of the same name in two legislatures (`cdep:0:1992:16`, `cdep:0:1996:16`) | One title, two canonicals (the description names the legislature). From the 7 December change. | P2 | Put the legislature in the committee title (`parliament-head.ts`). |
| A6 | Election contests (`/alegeri/contest/ro:european:2007:…`, `…2009…`, `…2014…`) | Own canonicals, but one title and H1 for all ("România · Parlamentul European", H1 "România"). | P2 | Put the year or date in the contest's title and H1. |
| A7 | `/ins`, `/ins/seturi`, `/ins/comparatii`, `/provocare/termeni-si-conditii`; `/privacy`, `/cookie-policy` (also titled "Transparenta.eu") | Indexable, no canonical. | P3 — single pages, but listed in the section sitemap. | `buildRouteHead` (or `buildPageHead`) with a self-canonical; the policy pages their own titles. |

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

## Keeping it from coming back

- Every public route names itself from the server: `buildRouteHead` with a title, a description and a canonical built
  from the record's own key, from data the loader read — or says `noindex,follow` (tools, filtered views, user-made
  pages). `staticData.title`, a `.lazy.tsx` head or a browser-only read is not a head for crawlers.
- A view of the same content keeps the base canonical; a different view is `noindex,follow` and names none.
- Two records never share a title: put what tells them apart (number, year, legislature, place) in it.
- Suggested guard (not built): a built-server check, beside `check-built-page-cache-headers.mjs`, that fetches one
  address per public route pattern and fails when an indexable 200 has no canonical or the generic title.

## Follow-ups

- A Parliament sitemap type (bills, votes, members, sittings) needs an API list and a privacy review (G6).
- A chart opened straight from a link is not added to Saved charts (`onEnter` does not run on the first client load);
  pre-existing.
- Deferred review minors: a joint-sitting (`comun`) vote's description names the Camera Deputaților; an unknown group id
  answers 200 `noindex` like a group of another term; the cookie settings' way back drops a `#fragment`.
