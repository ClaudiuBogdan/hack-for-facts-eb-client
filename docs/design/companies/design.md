# Companies hub (`/companies`) — design record

> **Superseded in part on 23 September 2026** — see
> [§ The hub reads the economy, not the register](#the-hub-reads-the-economy-not-the-register-2026-09-23)
> at the end. The composition below stands; its figures, bands and data
> source changed.
>
> **And again on 4 October 2026** for the figures: the snapshot's business
> figures are retired and every hub figure is the pinned ONRC edition's — see
> [§ The hub and the profile read the pinned ONRC edition](#the-hub-and-the-profile-read-the-pinned-onrc-edition-2026-10-04).
> The 23 September record stays below as history.
>
> **Today** the hub reads two generated snapshots with different bases: the headline adds the
> statements read for the year (`lib/hub-snapshot.ts`), the activities' shares use the total of
> their own analysis release (`lib/hub-activities.ts`) and are never taken of the headline. The largest
> size class's share of the turnover is.

**Status:** promoted, 17 September 2026. The `editorial` variant is live at
`/companies`; the prototypes under `/development/companies/hub` are deleted
with the promotion, losers included, per
[`prototyping.md`](../prototyping.md).

## Where the code went

> As promoted on 17 September. Since the 23 September rewrite, `hub-sections.tsx`,
> `county-map.tsx` and `use-company-county-counts.ts` are gone. Since 4 October
> the 23 September views (`hub-leaders`, `hub-sectors`, `hub-county-band`,
> `company-county-map`, `company-county-rank`, `lib/hub-view.ts`) are gone too:
> the hub is `private-company-hub-page.tsx` over `company-hub-bands.tsx` and
> `hooks/use-company-hub-stats.ts`. `lib/hub-snapshot.ts` stays only because
> procurement reads its population.

| Prototype | Promoted to |
|---|---|
| `hub.editorial.tsx` | `src/features/private-companies/components/hub/private-company-hub-page.tsx` |
| `hub.parts.tsx` | `.../components/hub/hub-sections.tsx` |
| `hub.map.tsx` | `.../components/hub/county-map.tsx` |
| the CAEN table in `hub.data.ts` | `.../lib/caen-divisions.ts` |
| `foldCountyName` | `.../lib/county-names.ts` |
| the status codes | `.../lib/company-status-codes.ts` |
| `useCountyCounts` | `.../hooks/use-company-county-counts.ts` over `fetchCompanyCountyCounts` in the feature's `api/` |

The old hub page and its `company-hub-blocks.tsx` are deleted. The route is
unchanged: `companies.index.tsx` keeps the `?q=` redirect into the directory,
and `companies.index.lazy.tsx` keeps pointing at `PrivateCompanyHubPage`.

## Decisions taken at promotion

These are the places where the prototype could not decide for production.

1. **The search changed behaviour.** The old dock committed Enter to
   `/companies/search?q=…`; the promoted field is the landing's search pinned
   to `docTypes: ['company']`, so Enter opens the first matching company's
   profile and there is no "search the directory for this text" path from the
   hub. The directory stays one click away through the active-companies
   shortcut, the four tiles, the sector bars, the county map and list, and the
   three investigation cards. Revisit if readers ask for the old path back.
   *(Superseded 13 October 2026: the directory is retired; see „The directory
   retired" below.)*
2. **No mock badges ship.** The prototype's invented ONRC capture and ANAF
   snapshot dates are gone rather than badged: an operational date that can
   drift silently is worse than none. The sources strip shows the served
   `computedAt` and says the per-source dates are not published by the API.
   The CAEN division names stay, because they are the real Rev.2 nomenclature
   rather than fabricated data, with the caveat beside the bars.
3. **The counties keep their own query.** `companyHubStats.topCounties` is
   trimmed to ten and a map drawn from ten counties would render the other
   thirty-two as no-data. `fetchCompanyCountyCounts` asks
   `companyCountyProfile` for all of them, measured at 2.7 s and held for an
   hour. Kept separate from the cached aggregate on purpose, so the four
   figures never wait for the map and one failing leaves the other standing.
4. **Numbers are pinned to Romanian separators.** The feature's
   `formatInteger` is `ro-RO` for every surface, so the count-up and the
   percentages are pinned too. Following the UI language for some of them
   would print `3,892,657` above `341.116` on an English page.
5. **Romanian source strings**, as the landing did, with English filled into
   `en` and the source pinned into `ro`. An empty `ro` msgstr compiles to the
   source locale, which becomes English the moment `en` is filled.

## Follow-ups

> Retired on 23 September: the hub no longer reads `companyHubStats` or the
> county profile, and names divisions itself. The current follow-ups are at the
> end of this document.

- Extend `companyHubStats` with all counties and their labels, and retire the
  second request.
- Group `caenDivisions` by division *and* revision on the server, and serve the
  labels, so the nomenclature table here can go.
- Publish the ONRC capture and ANAF snapshot dates on the hub payload.

The hub is the front door, not the analytics page. A dedicated companies
analytics surface may follow (the scrapper's
`PRIVATE_COMPANIES_ANALYTICS_SPEC.md` is its contract). The hub must load
fast, look like the new landing (`src/components/landing-skin/*`), and show the
few things a reader can act on: find a company, explore a sector, explore a
place.

## What the API serves today (16 September 2026, Chronos prod)

| Field | Serves | Cost |
|---|---|---|
| `companyHubStats` | totals (3,892,657 on the CUI spine; 1,749,479 in ONRC status 1048), full `statusMix`, top-10 counties among active, every CAEN division among active (two-character keys, `label: null`), coverage (39% of active companies carry no county), `computedAt` | 6 h server cache, ~30 s cold; stale-while-revalidate once warm |
| `companies(filter, q, …)` | directory rows; `totalCount` bounded at 10,000 (`totalEstimated`) | per request |
| `companyCountyProfile` | grouped counts; `groupBy: COUNTY` needs a selective filter | slow scans, not for a hub |
| `company(cui)` | full profile incl. financials FY2008–2025 and public money received | per company |
| `referenceClassificationCodes` | CAEN labels by system/code | cheap, cacheable |
| entity search (`docTypes`) | the landing search already accepts a `docTypes` list | per keystroke |

Confirmed on the server: the hub use case computes **all** county groups and
slices to ten (`TOP_COUNTIES_CAP`), so a full-county map is a response
extension, not a new scan.

## Candidate features, ranked

Value and effort on 1–5. "Repos" says which checkouts change.

| # | Feature | Why a reader cares | Data | Repos | Value / effort |
|---|---|---|---|---|---|
| 1 | **Company search**, the landing search locked to the `company` scope, with a link to the full directory | The fastest path from a name or CUI to evidence | existing entity search, send `docTypes: ['company']` server-side instead of the landing's client-side chip | client | 5 / 2 |
| 2 | **Data snapshot band**: companies in the dataset, in ONRC "funcțiune", share with a known county, as-of dates | Sets the scale and says what can be investigated | `companyHubStats` | client | 5 / 1 |
| 3 | **CAEN sector chart**: labelled horizontal bars for the top divisions, expandable, each bar a filtered directory link | Turns 1.7M anonymous companies into recognisable sectors | `caenDivisions` + reference labels; server should group by (division, revision) and attach labels itself | client, server | 5 / 3 |
| 4 | **County map + ranked list**: light SVG choropleth from the county GeoJSON, no map SDK; list first on mobile | Makes the dataset locally relevant at a glance | `companyHubStats.counties` (return all 42 units instead of the top 10) | client, server | 5 / 3 |
| 5 | **Coverage and sources strip**: population, county gap, ONRC/ANAF as-of, financial years, quality assessment span | Lets a reader judge whether an absence means anything | coverage + `computedAt`; server should add source as-of dates to the hub payload | client, server | 5 / 2 |
| 6 | **Investigation shortcuts**: insolvency and bankruptcy, ONRC-active but declared fiscally inactive, a sector of choice | Gives non-experts a first question | `companies` filters, plain links, no count badges | client | 4 / 1 |
| 7 | **Lifecycle composition**: one stacked strip of statuses with exact counts, behind progressive disclosure | Explains why the corpus is twice the active population | `statusMix` | client | 4 / 1 |
| 8 | **Financial coverage by year**: how many companies have statements per fiscal year and source | Shows which years support a story | new cached aggregate over `companies_v2.financials` | server (maybe scrapper projection) | 4 / 3 |
| 9 | **Public money preview**: companies receiving public money in one named year, totals by flow type | The most direct link to the platform's mission | new cross-domain aggregate over the kernel flows | server + scrapper | 5 / 4 |
| 10 | **Registration-year histogram** with an explicit unknown-date bucket (256,142 null dates) | Cohort entry points | new aggregate; `registration_date` is unindexed | server | 3 / 2 |
| 11 | **Financial leaders** by turnover or employees for a named year | Strong local leads | new ranking with quality flags | server + scrapper | 4 / 4 |
| 12 | **Registry-change digest** between the two ONRC captures | Monitoring subjects | corpus summary of the per-company diff | server | 3 / 4 |

## Recommended cut

Ship 1–5 as four modules, fold 6 and 7 into them, defer 8–12 to the analytics
page. If one later addition is allowed, it is 9.

Composition to prototype:

1. Title, one sentence on the dataset, the scoped search, "Explorează toate
   firmele" beside it.
2. One ruled metrics band (dataset size, in funcțiune, county coverage with the
   missing share stated).
3. CAEN chart as the page's chart, then the county module (map beside list on
   desktop, list first on mobile), both navigating to `/companies/search`
   (since 12 October 2026, to the analysis).
4. Investigation links, then the coverage and sources strip.

Speed: everything but the numbers is SSR-able. The hub cache makes a cold
caller wait about 30 s, so the page shell must never await it; either fetch
client-side with reserved dimensions (today's landing pattern) or persist and
prewarm the last aggregate and SSR it behind the public cache header.

## The comparison that settled it (16 September 2026)

Three compositions over the same modules were built at
`/development/companies/hub` and compared; **`editorial` was chosen for its
layout** and is what shipped. The prototypes are deleted.

| Variant | Shape | Outcome |
|---|---|---|
| `editorial` | The landing's rhythm: hero with search and the status panel, figures band, then one numbered band each for sectors, counties (map beside list, shared highlight), investigations, sources. | **Chosen.** One idea per band reads top to bottom; nothing competes for the fold. |
| `atlas` | The map is the hero, beside the search and the top-5 counties; figures band; sectors with status and investigations in the side column. | Rejected, deleted. The map above the fold made the page about places before the reader had said what they wanted; the search lost its primacy. |
| `compact` | Short header, search, figures as a strip, then hairline tiles: sectors, counties with a small map, status, investigations. | Rejected, deleted. Least scrolling, but the tiles read as a dashboard, not a front door, and the small map lost its labels. |

Polish applied to the chosen variant after the decision: a two-line headline
with no widow; the status panel with one row per state (count, share, a saved
query each); the figures count up on arrival as the landing's do; the county
map and list share a hover highlight; codes with no CAEN division behind them
are stated below the bars rather than ranked among the sectors.

Live in all three: `companyHubStats`, the all-county profile (a 2.7 s request
the promoted hub should not make; the server already computes it), and the
entity search scoped server-side to `docTypes: ['company']`. Stand-ins, badged
where drawn: CAEN division names (the reference module serves four-character
classes only) and the corpus-wide source dates.

Production change made for the prototypes and kept: `useSearchResults` takes
`docTypes` (in the query key) and `suggestions`; `LandingSearch` takes
`docTypes` and a `fixedScope` pill. Tested in `use-landing-search.test.tsx`.

Data-trust corrections carried by the prototypes, against the current hub:
the county gap is computed (active minus placed, 593 on 16 September 2026),
not read from `territoryUnmatched`, which is the SIRUTA placement gap; the
"CAEN 41 has the most public contracts" claim is gone; the CAEN sentence says
that a company can sit in several bars.

## Server work that unlocks the cut

- `companyHubStats.counties`: all county units with stable keys, names, counts,
  plus the missing-county bucket separately. Same cache, same computation.
- `companyHubStats.caenDivisions` labelled by the server, grouped by division
  and revision; state the activity basis (recorded activities, multi-membership).
- Source as-of dates (ONRC capture, ANAF) on the hub payload.
- Optional: `companyFinancialCoverageByYear`, daily cache.

## Traps

- A national map drawn from ten counties: unreturned counties are not zero.
- `territoryUnmatched` is the SIRUTA match gap, not "no county"; say which.
- CAEN counts overlap across divisions; no pies, no additive totals, no
  "market share". A null label shows the code, never guessed text.
- A capped directory count renders as "10,000+".
- "Companies in our dataset", never "all Romanian companies"; `computedAt` is
  not the source date; ONRC funcțiune is not fiscal activity.
- Drop the current claim that CAEN 41 has the most public contracts; nothing
  served supports it.

## The hub reads the economy, not the register (2026-09-23)

The hub, like the INS hub before its rewrite (statistics §6n), spent its best
space on the database: „3.892.657 firme în setul de date", ONRC status codes
in every note, a register-status panel in the hero, a caveat about the CAEN
nomenclature, a sources strip and an „Agregat calculat la" date. None of it
answers a question a reader brings about Romanian companies. It now says what
the economy looks like, in the INS hub's composition and components.

- **Hero:** search (unchanged), and beside it the **ten largest companies of
  2025**, by turnover or by employees (`?clasament=`), each with its change on
  2024, a „radiată" note when it has left business since (Profi, #9), and a
  link to its profile. Five rows on a phone.
- **Figures band:** companies in business (July 2026 capture), companies
  founded in 2025, turnover and average employees from the 2025 statements
  („Din 902.043 de bilanțuri pe 2025"). Turnover and employees open band 01
  ranked by that measure.
- **01 / Pe domenii:** the CAEN divisions by turnover, employees or companies
  in business (`?domenii=`), each with its share of the total — by the main
  activity declared to ANAF, so a company counts once and the shares add up,
  with the companies that have no recognised main activity as the last row of
  the full list. One quiet line says what a row counts and what its link
  opens (every company with the activity, not only the main one), and that
  banks and insurers file elsewhere. Beside it, the size classes of the
  statements with a headcount (84 report none and have no class): the 1641
  companies with 250+ employees make 40.7% of all the turnover reported. The
  lede is computed from the snapshot.
- **02 / Pe județe:** the INS county map and ranking, over companies per 1,000
  residents (population named in the legend), companies founded in 2025, or
  reported turnover by registered office (`?indicator=`). Same readout,
  legend, colour steps, touch model and national reference as `/ins`. A
  county opens its companies in business whatever the layer: the map is a way
  into a place, and the readout's link says so („Firmele județului").
- **03 / Din 1991 până azi:** companies founded each year against those in
  business in July 2026, on the INS two-line chart; the lede is the 2015
  cohort's survival (50.9%), and beside it the sectors of 2025's new
  companies (one in seven is road transport). Those rows are not links: the
  directory can select neither a compact-code registration year nor a main
  activity, so any query would list a different population than a row counts.
- **04 / Analize:** the insolvency procedure in all its statuses (21,420),
  in business but fiscally inactive at ANAF (300,438), dissolution in all its
  forms or liquidation (82,029) — each count exactly the directory query its
  card opens (`INSOLVENCY_STATUSES`, `DISSOLUTION_STATUSES`).
- **Removed:** the status panel, the „în setul de date" total, the CAEN
  caveat, the county gap note, the sources strip, `computedAt`, and with them
  the `companyHubStats` and all-county `companyCountyProfile` reads, their
  hooks, mappers, mocks and fixtures.

**The figures are a snapshot kept in the client**
(`lib/hub-snapshot.ts`), generated by
`scripts/generate-companies-hub-snapshot.mjs` from the production database
(read-only role, one `REPEATABLE READ` transaction) and INS POP105A through
the API; it refuses to write a read whose parts do not add up to their
totals. A closed year of statements and registrations does not change, and
the live aggregate cost a 30-second cold scan. The page now server-renders in
full and asks the API for nothing but the search; the route's loader imports
the snapshot, so it is not in every route's entry chunk. It is publicly
cached with `Vary: Cookie` (the locale and theme cookies change the HTML),
and each language has its own canonical (`?lang=en` for English) with
hreflang alternates. Measured on a production build: TTFB 63 ms, LCP 348 ms
(the headline), CLS 0. Refresh once a year, when the next year's statements
are in (ANAF publishes them from June), with `--year`, and read the diff
before committing it; the registry period comes from the latest ONRC capture.

What the numbers are, and the decisions behind them (measured 23 September
2026):

- **FY2025 is 93% of FY2024 by statement count** (902,043 of 965,213): ANAF
  was read mid filing season and re-read only prior filers. The rankings are
  unaffected — the largest missing filers are banks and insurers (they file
  with the BNR and ASF) and industrials below the top-10 thresholds
  (turnover 14.2 bn lei, employees 10,171) — but the totals are a lower
  bound, so the page names them by what they sum and the shares as shares of
  what was reported.
- **One employee count above 50,000 is dropped** from every employee figure
  (122,690 employees, no turnover); the largest real employer, CFR, reports
  23,666.
- **ANAF's main activity codes mix CAEN revisions** with no revision on the
  field: 890,607 companies carry a code that is not a Rev.2 class — Rev.3
  since 2025 on active firms (4933: 40k, 9531: 13.5k), Rev.1 on dormant ones.
  The snapshot keeps a Rev.2 class's division and a Rev.3 class's division
  (they line up), moves Rev.3 vehicle repair (95.3x) back to 45, and counts
  anything else (43,256 active firms) as no recognised activity. Rev.3
  vehicle trade stays in 46/47, where Rev.3 puts it.
- **Founded in 2025 = 153,618**, from the registration date or, for the
  compact codes ONRC issues since September 2024 (which carry no date), the
  year in the code. 153,614 of them have CUIs issued since 2024, so county
  transfers do not inflate the count.
- **Counties follow the registered office**: turnover by county is where head
  offices are (București 38%), which the legend says. Money never goes past
  billions („1.081,3 mld.", not „1,1 tril."), so a column reads by its digits.
- **No public-money ranking**: the 2025 top payees include single
  framework-sized flows (a music SRL at 504 M lei) that would read as fact.
- **No profit ranking**: holdings booking subsidiaries' dividends lead it.
- **Numbers follow the page language**, as on `/ins` (reversing decision 4
  above for the hub; the directory and the profile stay pinned to `ro-RO`).
  Counts inside sentences go through `plural`, since Romanian writes „de"
  before 20–99 and not before 01–19. Sector names are `msg` descriptors with
  English translations; the hub's generic words carry a message context so
  their English does not leak into other features.

Follow-ups:

- The county map duplicates the INS map's interaction code; extract one
  shared choropleth (and the hub chrome it borrows from `statistics`) once the
  INS map's pending selection mode lands.
- The directory filters CAEN by any recorded activity; a main-activity filter
  (`mainCaenCode` takes exact classes only, without an index) would let a
  sector row open exactly the companies it counts.
- The directory's registration filter cannot see compact-code registrations;
  a `registrationYear` filter over the year hint would let „Firme noi" link.
- The scrapper should record the CAEN revision of ANAF's main activity code,
  so the division mapping above can go.

## The company profile (`/companies/$cui`), promoted 24 September 2026

The tabbed profile (summary, activity, procurement, governance, financials,
location, litigation) is replaced by one scroll in the hub's language. Three
layouts were prototyped at `/development/companies/company-page` over five
real companies frozen from the dev API (OMV Petrom, ABC-CON in insolvency,
Profi struck off, 66 Jack with a decade of losses, A & B Ideatica with no
statement):

- **`benzi`, editorial bands — kept.** A compact head (back link by county and
  sector, name, one computed sentence, status and identifiers) beside one chart
  of the last five years with a statement; the figures band; one numbered band
  per question with a pinned bar of section links.
- `fisa`, a company sheet with a sticky identity rail beside every section in
  full, and `intrebari`, questions answered in a sentence over four tabs of
  detail — both dropped when the owner chose the bands and asked for one
  editorial layout in the hubs' language (commit `f2e88268`).

The owner's steer while choosing: keep the head about the company (no rank
sentence, nothing hand-written for one company), one combined chart with the
legend in the band labels and the values on a tooltip instead of a table or
tabs, the figures band kept, and the company's share of its sector, county and
country moved to its own band near the end, only when a share reaches 1%.

### Where the code went

| Prototype | Promoted to |
|---|---|
| `company-page.data.ts` | `lib/company-profile-model.ts` (profile only) + `lib/company-procurement-read.ts` (SEAP) |
| sentences in `company-page.parts.tsx` | `lib/company-profile-text.ts` |
| `company-page.format.ts` | `lib/company-profile-format.ts` |
| `company-page.charts.tsx` | `components/profile/company-year-charts.tsx` |
| `company-page.bands.tsx` + parts | `components/profile/company-profile-page.tsx` and one file per band (`company-profile-head`, `-business-`, `-money-`, `-activities-`, `-economy-` (removed 4 October 2026), `-litigation-`, `-registry-band`) |
| `company-page.state.ts` | the route's search schema (`masura`, `plati`, `litPage` in `schemas/private-company.ts`) |
| `company-page.fixtures.ts` | builders in `lib/company-profile.fixture.ts`; raw GraphQL for the integration spec in `tests/fixtures/companies-profile-flow/` |

The old page's components (`layout/`, `sections/`, `charts/`, the tab files,
`company-page.css`) and the helpers only they used (`tab-config`,
`financial-chart-data`, `profile-display`, `company-status-display`) are
deleted. The figures band is the hubs' `HubFiguresBand`, which now spreads
fewer than four figures over the width and leaves out an empty note.

### Decisions taken at promotion

1. **The profile renders on the server in full; SEAP names arrive after.** (Since 11 December 2026
   the public money arrives after too: the server asks for the profile without it, and the browser
   reads the sums and the procurement part, each on its own.)
   Everything drawn from the profile — head, chart, figures, activities,
   economy, registry — is in the server HTML. Who
   paid, for what, and the newest records come from the procurement supplier
   slice (five reads, 0.3–0.8 s against the dev API), fetched in the browser
   with a pending and a failed state of its own; the loader starts it beside
   the profile on a client navigation, through a dynamic import so the
   procurement code stays out of the entry chunk. The page waits for it only
   when the profile has SEAP flows.
2. **A record's amount is the accepted comparable value** (`describeMoney`),
   never its raw `valueRon`: a framework agreement or an invalid source value
   shows „—". The prototype showed the raw value.
3. **The payers' bars follow what SEAP could rank by.** When too little money
   is published to rank by it, the list is by number of records, the bars
   follow the count, and a line says so.
4. **Litigation is a band only when the justice read answers.** The live
   litigation API is not connected, so outside mock mode the band never shows;
   it will when the API lands, paged by `?litPage=`. The justice case page's
   „back to the company" link now opens `#litigii`.
5. **Old links still open the page.** `?tab=` and unknown values are dropped by
   the search schema rather than failing the route; `?masura=` and `?plati=`
   keep only values the page knows, and a default never enters the URL.
6. **Numbers follow the page language** (the hub's formatters), unlike the old
   profile's `ro-RO` pinning. Strings are Romanian source with English in `en`
   and the source pinned in `ro`.
7. **Public money is „contracts and payments", never a sum „received" or
   „paid".** The profile's flows mix awarded values (SEAP contracts and direct
   purchases) with payments (PNRR, budget execution); the prototype summed
   them as „încasări" and wrote that institutions „paid" the company. The
   figure is now „Contracte și plăți publice", the lede sums the *published
   values* of the records and says that for SEAP the value is the one awarded,
   not what was paid, and SEAP's populations are „records", not „payments"; a
   negative amount (a reversal) stays in the sums. The band keeps its title
   „Ce a primit de la stat" — a company receives contracts too — and „Cine
   plătește" names the buyers, who pay under them.
8. **Only a year SEAP does not hold whole is a part-year.** The prototype took
   the SEAP slice's `window.to` for where the source stops, but it is the month
   of the company's own newest record, so a company that last won a contract
   in March 2019 read „2019 e un an incomplet". The model marks the
   money years after SEAP's last whole one (`SEAP_WHOLE_YEAR`, owner, 28
   December 2026; the calendar year before), from the profile — so it is in
   the server HTML — and the slice's months are worded as the
   company's records, never as SEAP's coverage.

Follow-ups:

- The route head's description is still the old English sentence; a computed
  one (the head's sentence) needs the profile model in the head.
- The profile is not publicly cached; the hub's `Vary: Cookie` cache would fit
  once the SEAP read is the only per-visit request.
- Street addresses: the API serves an empty `address.display` for every
  company, so the registry band shows the locality.

## The hub and the profile read the pinned ONRC edition (2026-10-04)

The client contract is the record; in short:

- **Hub.** Every figure is `companyHubStats` of ONE published edition, read in
  the browser under the page's pinned scope and named under the figures; the
  server HTML carries no registry figure. The snapshot's turnover, employees,
  largest companies, new companies, survival, size classes and county layers
  are retired until an edition-bound source exists. A registry that cannot
  answer is a state, never a zero.
- **Pin.** A page pins only its own successful `companyRegistry` read. A read
  that meets another scope or a refusal hides the registry facts at once until
  a later read answers; a different scope switches only when the reader asks.
- **Profile.** Shown only under the pin when its own answer matches it; only
  the server's answer for the document being hydrated stands in before the
  first registry read. A comparison read that finds no directory company
  withdraws the profile and reads it again, never as „not registered".
- **Evidence.** The edition's original rows are listed with every value an
  identity row carries, whether or not an identifier group was resolved.

## The analysis filters panel's lists (3 October 2026)

The owner, looking at the „Filtre" panel of `/companies/analytics`: no two
columns of options past four, one column; a long list gets a search and
scrolls. Then, picking a size band: the list jumped under the pointer. The
rules the panel keeps since (`analytics-filter-fields.tsx`):

- **Up to four short values side by side** („Da / Nu / Necunoscut", „Toate /
  Au depus / N-au depus"), each as wide as its word, so none is cut or wraps.
  **Past four, one column** of rows with their boxes. **Past eight, a search**
  over names and codes above it, and the list scrolls (about six rows):
  legal forms (12) and ONRC statuses (43 and the unknown group). Size bands
  (7) and the CAEN revision (3) are one column without a search.
- **A legal form by its code and its name** („SRL Societate cu răspundere
  limitată"); the six codes that had no name got one (SC, SCE, SE, GIE,
  GEIE, INCD), which the profile's head and its page title use too. The
  registry's statuses start with a capital in a list, and stay in lower case
  in a sentence.
- **Nothing above a list changes when it is picked from.** What was picked
  when the panel opened comes first; a pick made now stays where it was
  clicked. The note that value and size filters keep only the filers sits
  under the size list, not under „Situație" above it, and only while
  „Toate" is chosen. The page's first question pins the release it was
  answered from (`editie`); that pin is answered from the release already
  read, so the page and the panel never empty while the same answer is read
  again (the panel's statement fields used to remount with the pick on top).
- **Escape clears a list's search before it closes the panel.**
- **The panel is 448 px wide on a wide screen** (procurement's is 384): the
  registry's status names run to 97 characters.
- **Not a list: the main activity.** The API counts 1,290 CAEN codes, gives
  at most 100 a read and no names for codes of an unpublished revision, so a
  list would be incomplete; it stays a typed code until the server serves the
  catalogue.

The headline's filter phrases are inline text with a button's role
(`HeadlinePhrase`, shared with procurement's analytics and the NGO
registry): a `<button>` is laid out as an inline block, so a phrase that
wrapped took the line's whole width and pushed „, în 2024" onto a line of
its own.

Reviewed by Opus 5.5 (xhigh) and Codex `gpt-6.1-sol` (xhigh). Fixed from them:
the release is handed to its pin once (a pinned answer collected since is
read from the API, as a server seed is); the filers note keeps its room when
it says nothing (unticking at the panel's end shortened it, and the panel
scrolled back); a pick changes no weight (a bolder value moved its
neighbours, a bolder status name could take another line); the long lists
have their search before their values arrive; „Necunoscută" stays when the
statuses cannot be read; the three short values wrap on a 320 px phone. The
headline phrase's ✕ has an anchor of its own at the phrase's end (against a
wrapped phrase it landed on the phrase's first line), and Space opens the
panel on its release, as a button's does (on the press, the panel's close
button took the release and shut it). The new names of groups and institutes
are not feminine: the profile's sentence says „Grup de interes economic din
…, înregistrat în …".

## The analysis prototype's anatomy (12 October 2026)

The owner, comparing `/companies/analytics` with the prototype at
`/development/companies/analytics`: keep `propozitie`, fold `stare` into it,
then three rounds on the same day. Where it stands:

- **The head is the question.** The selection as the headline („Firmele SRL
  în funcțiune din Cluj, în 2024"); a state that is one of the reader's
  groups (în funcțiune, cu activitatea întreruptă, în insolvență, în
  dizolvare sau lichidare, radiate, cu starea neclară în registru) joins the
  subject, any other set of statuses follows as „cu starea „…"". Under it one
  row: **the fiscal year and the measure as dropdowns** — every measure the
  release offers, grouped as flows of the year, the headcount, the balance
  sheet at the year's end — then add a filter, the filters, the ready
  questions, the link, the notes. The state is a filter, in the panel; a
  state dropdown with counts beside the year was tried and dropped.
- **The pinned bar says how the answer is shown: Tabel · Hartă · Grafice**
  (the prototype's own `mod` key; the page's URL model does not know it yet).
- **The tabs stay on the table** and say what is shown: the companies, each
  open axis (Județe, Localități, Activitate, Mărime, Formă juridică, Stare,
  TVA, Inactive fiscal), the years. The same tabs serve the charts. A views
  bar in their place (Firmele · Defalcare · Hartă · În timp, the axis in a
  dropdown) was tried and dropped: the owner wants the axes one click away.
- **Tabel:** the companies' table, each axis ranked (sizes smallest first),
  the years as a table (a year opens the page on it).
- **Grafice:** the largest 15 companies as bars; each axis as two shares per
  group — of the companies with a statement and of the measure — so a group
  whose weight differs from its number shows it („1–9 salariați": 53 % of the
  filers, 17 % of the turnover); a measure with losses in a group is drawn
  either side of zero instead; the years' bars.
- **Hartă:** the measure by county on the hub's map; once the selection is in
  one county, by locality on that county's outline. A county narrows the
  selection (and shows its localities), a locality opens its companies. The
  companies the edition gives no single place, and the localities folded into
  „altele" past the API's 100 groups, are said under the legend, never drawn
  as zero.
- **The companies' table** (shared with the live page): one-line column
  names („Salariați"), the scale quieter than the digits, a headcount bare;
  a held or missing value is a dash with a numbered mark, the marks explained
  once under the table (it used to print „reținut: formular neverificat" in
  the cell); a company without a statement says „fără bilanț" once; places in
  title case without their kind („Mioveni, Argeș"); a state other than „în
  funcțiune" in amber.

The head, polished after the NGO registry's the same day:

- **The NGO head's chrome**: the way back and each source's date at the top
  („Statistici publicate pe 20 decembrie 2026 · Registru: 3 decembrie 2026 ·
  Stare fiscală ANAF: citită 22 septembrie–30 octombrie 2026"; on a phone one
  a line, under the way back), the quiet controls (text-sm, the filters'
  count in the accent's square, an „i" or an amber count for the notes), the
  blue crux on the head's bottom rule, the selection on the pinned bar's
  left with the modes at its right.
- **„+ Adaugă un filtru" is a search box**, as the registry's: a county, a
  locality, a legal form, a state, a size, a fiscal flag, the filing, a
  company by name (the name search) or a CUI — each answer the selection with
  that filter added; words match at their start. The panel stays „Filtre".
- **The head keeps its height** whatever the headline's length: the headline
  has a room of two 48 px lines on a wide frame (three 32 px lines on a
  phone), stands at its foot, and steps its type down by the sentence's
  length to fit; the steps are shares of the frame's width (`cqi`, capped),
  so a line holds as many letters at any width. Measured: 311 px on a desktop
  and 356 px on a phone for headlines of 16 to 149 letters (a phone grows
  21 px past some 125 letters rather than set the headline under 20 px).
- **The places read as places**: „din județul Sibiu", „din județele Cluj,
  Timiș", „din București"; with a locality, the county follows it („din
  Sibiu, județul Sibiu"). A CUI keeps its capitals („cu CUI 36804600"); a
  size range never parts at its dash.
- **The filters panel opens on the financial situation** (owner): the
  fiscal year and the measure as in the head (one shared dropdown each), then
  a range of values that starts on that measure — no second dropdown naming
  it, another measure a click away („Pe alt indicator") — the filing and the
  size; then which companies, where, what they are, what ANAF observed. The
  measure and a range stay two controls: the measure is what is summed and
  ranked, a range which companies are kept (ranked by turnover, kept by a
  profit above zero).
- **The dropdowns in the panel** (the owner found them hard to open and
  close): the sheet's overlay spans the screen and kept the pointer while a
  list was open, so the click that closed the list closed the panel too — the
  overlay now closes the sheet only when the sheet was the layer dismissed
  (`SheetContent`, shared). On a touch screen the year and the measures are
  the phone's own picker under the same box: Radix's list closes on a window
  resize (a keyboard going away) and placed itself under an open keyboard.
  The panel's fields are 16 px on a phone, so iOS does not zoom on focus.
  Known follow-up: the live page's head keeps its own year and measure
  dropdowns (the years with their statement counts) beside the panel's
  shared ones until the prototype's head is promoted.
- **A phrase's ✕** (shared with the registry and procurement): the
  registry's look — Lucide's X, muted, no ring, no shadow — on a round patch
  of the page's background, in front of the text (a chip with a ring and a
  shadow was tried and dropped). From `sm` it shows on hover, centred on the
  phrase's end and lifted above the line; on a phone it follows the phrase. The chip and the X are empty inlines, not
  buttons: a line may break on either side of an inline block, so a `<button>`
  ✕ could start a line beside the next phrase (or leave its comma to start
  one); inline, it breaks with its last word.

The companies with no common county, locality or state in the ONRC edition
are the API's basis groups (`bucket.basis`), named and drilled as the
section of 4 October says; the prototype draws them muted and leaves them
off the maps, counted under the legend.

## The analysis page promoted (12 October 2026)

`/companies/analytics` is the prototype's page (`propozitie`), on dev's
analytics (the ONRC edition's basis groups, the derived activity, the
registry-scoped company picker).

### Where the code went

- `components/analytics/company-analytics-page.tsx`: `CompanyAnalyticsView`
  (the head, the notices, the pinned bar, the figures, the answer, the
  years, the source, the filters panel) and the route's page around it.
- `hooks/use-company-analytics-page.ts`: everything the page reads and every
  way it moves, from an address — the route's
  (`useCompanyAnalyticsRouteAddress`) or the design harness's; the
  prototype keeps only its address (`analytics.data.ts`) and draws the
  promoted view, so it shows what is live.
- `analytics-head.tsx`, `analytics-add-filter.tsx`, `analytics-answer.tsx`
  (the modes, the figures, the tabs, the years), `analytics-axis.tsx` (an
  axis ranked), `analytics-charts.tsx`, `analytics-maps.tsx`; pure rules in
  `lib/company-analytics-sentence.ts` (the headline), `-suggest.ts` (the
  search box), `-states.ts`, `-order.ts`, `-answer.ts` (the tabs, shared
  with the server read).
- Replaced: the old head, the figures band and the breakdown table.

### Decisions taken at promotion

- **How the answer is shown is in the address** (`mod`: `harta`,
  `grafice`; the table without it), and the route's server read follows the
  first view under the page's keys: the map's groups (by county, by
  locality in one county), the companies sorted for the chart, an axis's
  groups as many as the table (15) or the chart (10) shows, the years.
- **The ranked axis keeps the old table's substance**: the derived activity
  (a tab of its own where the release offers it, ANAF's code beside it as
  „CAEN ANAF"), its names with source and quality, its unclassified buckets
  apart, the ranking choice, the CSV, the totals, the notes on what a
  grouping describes and where its names come from. Its rows are one rule
  (`breakdownRows`: ranked, apart, unclassified), shared with the chart, and
  a release without the derived activity says so in both.
- **Ranked by a count, the count is shown and drawn**: by the companies with
  a statement or by those that reported, the last column (and, on a phone,
  the line under the figure) is that count, and the bars follow it.
- **The four figures are exact** on hover and to a screen reader; a measure
  nobody reported is a dash that says so. The sum says how many companies
  reported it, and the mean is „per company that reported".
- **The groups without a common value read as the panel says them**: „fără
  un județ comun" for any reason, „fără un județ comun (valori diferite în
  înscrieri)" for a basis group — never a key. A single place is one value:
  a basis group or a value with the companies without one keeps its axis's
  tab, and the map shows one county's localities only for a county it knows.
- **A phrase's ✕ removes that filter only** — one range of several, one part
  of the ONRC observations.
- **A ready question is asked afresh**: the reader's year, release and view,
  nothing of the last question's order; on the map, a question that is not
  about places opens in the table.
- **The tabs are tabs**: arrows move between them, Enter or a click opens
  one (each is a read), one Tab stop, the answer their panel.
- **The caveats stay behind the one marker**, all of them (the old head's
  „Ce trebuie știut" included), with the edition the attributes come from.
- **The years as a table** carry the chart's actions: the series into the
  chart builder, and the CSV.
- **The hub opens the view its band shows**: the counties' map on the map
  (the companies-with-a-statement layer on the table ranked by them: the
  analysis's map draws a measure's sum), the years' trend as the chart; the
  figures and leaders as the table. The chart builder's link back opens the
  years as the chart.
- **The search box finds companies by name** under a registry pin of its
  own and only in the analysis's ONRC edition — the panel picker's rule.
- The company profile names a legal form from the same list as the
  analysis's filters (`lib/company-legal-forms.ts`).

## The hub rebuilt from the Zeus design (12 October 2026)

`/companies` is again the hub designed on Zeus (old branch
`companies-hub-redesign`, commit 065f2825): its hero, figures band, domains,
counties, births and starting points, rendered from the client's snapshot —
on dev the other machine's analytics-read hub (`company-hub-analytics`,
`hub-figures`, `hub-trend`, `company-hub-bands`) is gone. The owner chose the
snapshot: the figures change once a year, render on the server in full for
search engines, and cost the reader no request.

### Decisions

- **The years are the analytics release's, frozen.** „Economia, an de an"
  (new band 03, tabs: turnover, net result, employees) reads the companies
  analysis release's qualified series (2008–2025), frozen in the snapshot by
  `scripts/generate-companies-hub-snapshot.mjs` from the public API. The raw
  production sums the rest of the snapshot reads are unfit for years:
  - one company (CUI 42443305) filed a 2020 turnover of 300 trillion lei and
    a net profit of 291 trillion (held by the release as a reviewed suspect
    statement);
  - insurers' 2024 statements (layout `9dbe…`, not admitted) carry an amount
    where the headcount goes: +1,071,725 „employees" below the 50,000 ceiling;
  - keyed headcounts such as 999999999999999.
  The release holds those back. It has no magnitude threshold, so a few
  absurd headcounts remain (1.33 million from three 2011 statements, 122,690
  from one in 2025): the generator reads employees within 0–50,000, the
  ceiling the rest of the snapshot keeps (`EMPLOYEE_CEILING`).
- **Two sources, said.** The years count the legal persons of one ONRC
  edition with the values the release admits; the figures band adds every
  statement for the year. The band says so under its span, and the sources
  line names the release.
- **The chart.** One bar a year on the INS charts' parts (ticks, grid, axis,
  tooltip, `useChartReading`, which now reads equal slots: `bands`). The
  publishers' break (Ministry of Finance to 2018, ANAF from 2019) is a dashed
  rule with its names over it; the last year, with fewer filers than the one
  before, is hatched and said; a loss hangs below zero; the reading gives the
  exact figure, the change from the year before and who reported it. Net
  result's change is a difference in lei, never a percent of a small base.
- **Show more opens the analysis.** The leaders show their ten, then
  „Toate firmele, în analiza bilanțurilor"; the domains show ten, then
  „Toate activitățile…" (the analysis's ANAF codes). A domain row is not a
  link: the analysis filters exact codes, never a division.
- **The old directory is no longer linked.** The figure „Firme în
  funcțiune", the hero's shortcut, each county and the three starting points
  open the same selection in the analysis (`lib/hub-analysis-links.ts`, the
  snapshot's year, the selection in canonical order). The analysis counts
  one ONRC edition's companies, so its counts can differ from the hub's.

### Decisions from the review (12 October 2026)

- **Registrations, not foundings.** The births band, the figures band's
  „Firme noi", the map's layer and the head say „înregistrate la ONRC": the
  year is ONRC's recorded date (for the compact codes since September 2024,
  the year in the code), never a founding date or an age — the analysis's
  rule (`onrcRecordedYear`). The band says so behind its info button.
- **A last year with fewer filers is „posibil incomplet"**, observed and not
  proved; it is hatched, not compared with the year before, and the reading
  rests on the last whole year (the keyboard opens there too: `rest`).
- **Links keep the population their figure counts**: the density layer's
  counties and the domains by companies open the companies in business; the
  employees' links (leaders, domains, years) keep the hub's 0–50,000
  headcount (`withHubHeadcounts`), and the years' note says so.
- **The generator refuses a broken read.** The release's years go through
  `lib/hub-years.ts` (tested): a run ending in the year, finite sums, no more
  reporters than filers, a gap only with its reason, employees within the
  ceiling. The year's raw sums must agree with the release's within 5% (2.2%
  turnover, 1.6% employees today): a `--year 2024` run stops on the insurers'
  headcounts instead of shipping them.
- **A leader is named by the release's selected activity (13 October
  2026).** Dev's „Qualify leader activity labels" (`ac21705a`) landed on the
  analytics-read hub this one replaces; its rule moves to the snapshot. Each
  ranked company's line says the county and the release's derived selection
  (`leaderActivityText`, now in `company-activity-text.ts`): an ONRC class
  with its own revision, ANAF's fiscal code with its revision unpublished, or
  why none is selected („Mai multe activități clasificate ONRC, niciuna
  selectată") — never the ANAF fiscal division it would contradict. The
  generator reads the selection from the years' release; a company the
  release does not hold (Poșta Română, today) shows its county only. The
  domains band still groups by ANAF's fiscal division and says so.

## The profile ported to the Zeus design (13 October 2026)

The old branch (`companies-hub-redesign`) drew the same profile with a few
things dev lacked; dev had the data contract the old branch never read
(qualified statements, the pinned ONRC edition, the derived activity). The
port keeps dev's contract and brings over the design.

### Decisions

- **From the old branch:** the head's sentence underlines its facts
  (`CompanySentence`, still one translatable sentence); the head chart writes
  the last year's figures on the drawing; the money band links the firm's
  records on the analytics page („din 2019") and the firm as a supplier, and
  says how far SEAP's data runs (`useSeapCutoff`) unless the firm has a
  record past it. **Not brought over**, because dev's contract forbids them:
  the head's registration year (ONRC's recorded date is not a founding date),
  the kicker's sector and the „În economie" band (no edition-bound total to
  take a share of), and the raw net profit of a statement form whose net
  result the evaluator holds. *(Superseded the same day for the year, the
  kicker and the profit — see „The accepted header" below; the „În economie"
  band stays out.)*
- **„Bilanțurile, an cu an" replaces „Ce intră în cifre"**: one matrix, an
  indicator a row (results, balance sheet, staff), a statement a column,
  newest first — the NGO page's layout. Years without a statement between two
  that have one fold into a single shaded column. The indicator names stay
  pinned while the years scroll, and the years while the rows do, inside a
  box no taller than the screen. A value the figures leave out stays, faded
  and underlined in amber, its reason on a pointer and to assistive
  technology; „admisă" is never written. A year is marked (⚠) only for what a
  reader should look at — not assessed, another basis, a review or quality
  hold — never for a shape the policy leaves out (`held_profile`: a line the
  statement's form is not admitted for). Its header opens the statement under the table: what stays out and
  why (one reason said once when it is every value's), the reviewer's reason
  in words with the recorded one beside it (CH-001), the published statement.
  The admission policy and the cell legend sit behind the corner's ⓘ. Its own
  band, before the registry: evidence late, the chart and the balance sheet
  answer first.
- **Caveats behind one marker**: a registry status that is a caveat
  (observations that disagree, an edition that cannot say) explains itself
  from an ⓘ beside its chip instead of a notice under the head (the supplier
  page, which shares the chips, keeps its notice); the activity selection
  keeps what was selected and why in the open, and ANAF's code, the dates
  and the counts a tap away — an incomplete list stays in the open. The
  edition comparison is said only when it says something (changed, appeared,
  disappeared, inconclusive).

## The accepted header, and the hub's counties first (13 October 2026)

The owner asked for the old branch's head — the sentence with its facts
underlined and leading to the analysis, the kicker with the activity, the
profit bars and the figures — and for the hub to open on its counties, as
the procurement and NGO hubs do. The data rules were verified against the
live API (release 7) for OMV Petrom, Lidl, OMV Petrom Marketing, CFR and
Dacia before any of it was built.

### Decisions

- **The year ONRC recorded, said as such**: „înregistrată la ONRC în 1997",
  from the edition's qualified date — registered then, not necessarily
  founded. No analysis filter selects a registration year, so the year leads
  to the Registru band.
- **Each fact leads where the analysis can follow it**: the legal form to the
  analysis's legal-form filter; the place to its locality filter (SIRUTA) only
  when the label names the edition's own locality, to the county filter when
  the label is the county alone, and nowhere otherwise; the kicker's county
  to the county filter (no longer the retired directory). Each link says
  where it goes on a pointer and to assistive technology.
- **The activity is the v3 selection, never a principal activity**: a
  selected ONRC class by its exact API label, code and revision, leading to
  the analysis's exact selected-activity filter *with* its revision
  (`onrc:rev3:2910`); ANAF's selected code with its revision unpublished and
  ANAF's filter. Several classes with none selected (OMV: 213, Lidl: 214,
  CFR: 172) are counted and lead to the activities band. No revision is
  preferred, inferred from a statement's year or read from a padded code.
- **The kicker names the selected class's division, in its own revision, as
  text**: the analysis filters exact activities, never a division, so the
  crumb is no link that would pass an exact class off as a division filter.
- **Rev.3 division names from ONRC's own list** (`caen-rev3-divisions.ts`):
  the API's catalog holds four-digit classes only (651 Rev.3), so the 87
  divisions are reference data in the client, read from ONRC's „CAEN Rev.3 —
  structura completă" (hash and counts in the file), names verbatim, English
  from Eurostat's NACE Rev. 2.1. A division is looked up only with its
  revision (`caenDivisionLabel`): Rev.2 from the Rev.2 table, Rev.3 from
  ONRC's, any other revision or none stays a number. Serving the hierarchy
  from the server remains the follow-up above.
- **A held result's profit is a profit** (`admittedNet`): where the evaluator
  holds the net result for want of a loss (ANAF's 464d layout types no net
  loss) and admitted a positive net profit beside no published loss, the
  figure, the head chart and the business chart show that profit, named
  „Profit net" — never „Rezultat net", and a series mixing it with results
  with a loss among them is „Profit sau pierdere netă". A zero profit beside
  an unknown loss stays a gap, and the chart says why: a company with a loss
  files a zero profit (CFR 2019–2025). Loss years still count net results
  only.
- **The hub opens on its counties**, the sectors second.
- **„Pe domenii" is the analysis's derived activity selection** (corrected the
  same day, after review): no ANAF fiscal code is read into a Rev.2 division
  any more. The band ranks the release's `ACTIVITY` groups — each exact class
  in its own revision (`onrc:rev3:4711`; Rev.2 and Rev.3 4941 are two rows),
  or ANAF's code with its revision unpublished — by turnover, by employees
  within the hub's ceiling, or by the companies observed „în funcțiune";
  each share is of that question's own API total (2.780,3 mld. lei admitted
  for 2025, not the figures band's raw 2.841,2 mld.), and the rest of the
  groups and the companies with no selection (several ONRC classes: 21,2% of
  the turnover) are counted beside the ranking. A row opens its exact
  selection in the analysis on the same question. The rankings are a
  generated snapshot of the public API (`hub-activities.ts`,
  `scripts/generate-companies-hub-activities.mjs`), which checks that the
  parts add up to the totals. The year's new companies have no qualified
  activity breakdown (no registration-year filter), so none is drawn.
- **Each year's bottom line keeps its metric** (corrected after review): a net
  result and a held result's admitted profit are compared only with their own
  kind, named by their own kind in every reading (tooltip, spoken value,
  accessible table), and drawn apart — a profit outlined, never as a result.
- **A gap claims no absence**: a year or a cell without comparable or typed
  values says that, never that no statement was published (OMV 2012–2018 are
  retained outside the typed metrics). „No typed loss" is said only when the
  loss is in fact untyped; otherwise a held result says its own reason.
- **Several ONRC status codes are said neutrally** („Mai multe coduri de stare
  ONRC"): some may be annotations, not states; all stay listed, none chosen.

### Left for the data owners

- The 464d layout's two „PIERDERE BRUTĂ" lines (I17, I19): settled by the
  data owners (PRIV-Z2VJ, closed 27 November 2026). Release 19 reports the FY2019–2025
  IFRS-layout gross loss, net loss and net result, so these companies' net
  results are drawn like any other. The handling of a held result above
  (`admittedNet`) stays for any year the evaluator still holds.
- A three-digit ANAF token („610") and the same code in two revisions: their
  qualification needs source evidence; padding alone would still leave OMV's
  0610 in both Rev.2 and Rev.3.
- A division-level view of the activities needs the revision-qualified
  hierarchy served (and a division filter in the analysis); the year's new
  companies by activity need a registration-year cohort the analysis can
  select.
- The registered principal activity exists in law (Law 31/1990 art. 7(c),
  8(c)) and ONRC's certificates name it, but the ONRC open-data files read
  carry no principal flag: the derived selection is never called one, and
  acquiring principal observations is separate source work.

## The directory retired (13 October 2026)

`/companies/search`, the company directory, is removed: the analysis answers
its filters, and the front door's search box looks names up. Its page, hooks,
filter sheet, list query (`companies(filter, q, …)`), county options
(`companyCountyProfile`) and their tests are gone. The name lookup
(`companyResolveResult`) stays: the analysis's company picker uses it.

### Decisions

- **Old addresses keep working, permanently redirected (301).**
  `lib/company-directory-redirect.ts` reads the directory's address and sends
  it where its question is answered now. `/companies/search` and the older
  `/companies?county=…` links go through the same rule.
- **Filters open the analysis as ONRC observations.** The directory matched
  its registry filters on the observations of one identifier in the pinned
  edition („1048" also beside a conflicting code). Those are the analysis's
  `onrc_*` keys, not its consensus keys (`judet`, `stare`), so a bookmark asks
  the same question. County names fold to codes (`MUNICIPIUL BUCUREŞTI` → `B`).
- **Nothing is widened in silence.** Each value goes over as written: one
  the analysis cannot read (a CAEN prefix under four digits) is named there
  as unread. The analysis has no recorded-date filter and no name filter: a
  date range and a name beside other filters go over as `inregistrare` and
  `nume`, keys the analysis reads only to name them as not answered
  (`UNANSWERED_KEYS`). The order (`sort`) narrows nothing and is dropped.
- **A CUI alone opens its company**; beside filters it is the analysis's
  company filter. A name alone, or nothing the directory read, opens the
  front door.
- **The profile's "not found" state** links „Caută în firme" to the front
  door, whose search box finds a company by name or CUI.

## The hub polished as the landing was (25 November 2026)

The owner asked for the front door to be polished the way the main landing
was (`docs/design/landing/design.md`, 22–24 November). Only the hub's own
components changed; the chrome the hubs share (`HubSectionHead`,
`HubFiguresBand`, `HomeSectionNav`, `MonoLabel`) is untouched.

### Decisions

- **The title names the dataset: „Firmele din România"** (owner's choice of
  four), replacing „Economia, firmă cu firmă". „Firme private" was the owner's
  first wording and was not used: the page counts every company in the trade
  register, the state's own included (CFR, Poșta Română), and those have their
  own section. The caption over the title („Firme / România") is gone: it said
  the same words.
- **The description says what is in it, then where it comes from**: „Cifră de
  afaceri, profit și salariați, din registrul comerțului și bilanțurile
  anuale." (owner's choice of three). No „pentru fiecare firmă", as the landing
  dropped „toate / fiecare".
- **The headline is set as the landing's**: tracking `-0.04em`, word spacing
  `0.06em`, line height 0.96, Inter's round commas (`ss03`) on the page's
  root; the subtitle at normal tracking, balanced. The hub keeps its own fluid
  size. Two lines at every width, the break written.
- **The shortcut row is the landing's**: the label in plain `text-sm` on the
  links' baseline, the links without an underline, the accent on hover. On a
  phone the label has its own line and each shortcut is a 44px row.
- **The leaders' card shows five companies, not ten** (owner, from the
  prototype `/development/companies/hub-head`, variant `cinci`). With ten
  the head was about 1,045px tall at 1440 with half a column empty under the
  shortcuts, and about 1,450px on a phone; with five, about 720 and 1,110.
  Turned down: one-line rows (`simplu`), the landing's institutions panel
  without the switch (`panou`), the four figures in place of the ranking
  (`cifre`), nothing beside the search (`fara`). The prototype is kept.
- **Words are plain text, mono stays for codes and figures** (DESIGN.md, „Mono
  only where it is necessary"): the card's heading, each leader's county,
  activity and change, the size table's caption, the registrations chart's
  caption, the activities' note, the map's readout and legend title, the
  sources label. Still mono: ranks, shares, CAEN codes with their source tag,
  the legend's bounds, column heads over figures.
- **Entrances play once per page load** (`lib/hub-first-visit.ts`), the
  landing's rule with a flag of the hub's own: coming back from a company or
  the analysis shows the page as rendered. The landing's flag is not shared,
  so neither page switches the other's entrances off.
- **The three starting points carry an arrow at rest**, as the landing's
  index tiles do.

### The sections and their words (same day)

The owner asked for the sections, their text and their titles to be rethought,
and chose, from a question dialog, all of the following.

- **A section is named by its data, as the page is.** „Firmele pe județe" (was
  „Unde stă județul tău"), „Domenii de activitate" („Din ce trăiește
  economia"), „Firme mici și mari" (new), „Evoluția pe ani" („Economia, an de
  an"), „Firme înregistrate pe ani" („Câte firme apar în fiecare an"), „Firme
  după stare" („De aici poți începe"). The pinned bar says them short:
  Județe · Domenii · Mărime · Ani · Firme noi. The anchors are unchanged
  (`#judete`, `#domenii`, `#economie`, `#infiintari`), with `#marime` added.
- **Size has its own section.** The size table and its sentence („Cele 1.641
  de firme cu 250 de salariați sau mai mulți fac 40,7%…") sat under the
  activities' title. The activities band is now its ranking alone, in two
  columns from a wide screen (read down the first, then the second), with the
  rest of the groups, the link to the analysis and the note under it.
- **One sentence per section, the rest behind its ⓘ.** The activities say what
  they are ranked by („Primele 10 activități după cifra de afaceri din
  2025.", the count from the ranking itself). Their note is „Procente din
  totalul pe 2025: 2.780,3 mld. lei." and its ⓘ says what that total is and
  why it is not the 2.841,2 at the top of the page (one registry edition's
  companies with the admitted values, against every statement read) before
  the two paragraphs on how an activity is selected. The years' sentence lost
  „Fiecare an își numără firmele cu bilanț", now the first line behind its ⓘ.
  „Alte 3.162 de activități selectate" is „Alte 3.162 de activități", and the
  link „Toate activitățile, în analiza bilanțurilor".
- **Kept in the open, because the data needs it:** „posibil incomplet" on the
  last year, nominal lei, „înregistrate" (never founded), the CAEN revision on
  each activity row, and the three kinds of companies with no selected
  activity as three rows (merging them was offered and declined by default:
  it is a change to the figures, not to the words).
- **A status card is its name and its count** („21.420 de firme"): the line
  under each title repeated the title.
- **The sources are said once, at the foot of the page.** The line at the
  head's foot is gone; each of the four figures names its source under it.
  (Changed on 28 November 2026: a short line of names is back in the head, below.)
- **No section numbers on this page, and the notes under the four figures in
  plain text** (owner: „Drop on companies only"). They come from the shared hub
  chrome, so they are opt-in switches there, approved by root; the other hubs
  are unchanged.

- **The English shortcuts are shorter** (owner's choice): „Active companies ·
  Statements analysis · Procurement", one line on a desktop. The three links
  carry a message context of their own (`companies hub shortcut`), so the
  same Romanian words elsewhere keep their English.

### From the review (Codex `gpt-6.2-sol`, same day)

- **A share names its total's source in the open.** „Procente din 1.107.680
  firme în funcțiune" read as the country's, against 1.749.479 at the top:
  the analysis counts one registry edition's legal persons. The note is now
  „Procente din cele {total} în funcțiune din analiza bilanțurilor." and, for
  money and employees, „Procente din {total}, totalul analizei bilanțurilor pe
  {year}."
- **The employees' ⓘ gives the right reason.** Both totals keep the same
  0–50.000 headcount, so the ceiling does not explain their difference; the
  edition and the admitted values do.
- **The insolvency card names every status it counts**: „Firme în insolvență,
  reorganizare judiciară sau faliment". With its sentence gone, the title was
  narrower than the count and the filter it opens.
- *Left as is:* on a slow client navigation, the loading state's pinned bar
  offers anchors (`#domenii`, `#marime`, …) whose bands arrive with the page;
  a click in that fraction of a second scrolls nowhere. As before the change
  for every band but the counties.

## The second polish round (25 November 2026)

The owner picked eight more changes from a question dialog, then asked for
tooltips on the charts and a shorter years band.

### Decisions

- **A leader's line says the county, and the release's activity only when
  one is selected.** Three of the five rows ended in a cut „Mai multe
  activități clasificate…"; the company's page says why none is selected.
  Supersedes, for the hub's card, „or why none is selected" in „The hub
  rebuilt from the Zeus design". The card's footnote is gone; each change
  says „față de 2024" on a pointer and to a screen reader.
- **The head's columns are centred against each other** from `lg`.
- **The four figures read as plain text, with the landing's corner arrow**
  (`HubFiguresBand` `plain` and `arrow`, opt-in, approved by root; the arrow
  only on a tile whose label is the link).
- **On a phone the activities fold after five** („Încă 5 activități"); the
  focus goes on to the first row opened. Every row is in the server's HTML.
- **The county legend prints the values under the joins between its
  colours, in plain text, without the ends**, as the landing's budget map
  does (DESIGN.md, 2026-11-23, an exception to the 2026-10-02 rule, here by
  the owner's choice again): a class holds its lower bound; the values are
  rounded as the readout rounds them, and the readout and the ranking give
  each county's figure. The national tick says „România", the ranking's
  header is plain text.
- **Activity names wrap to two lines from `sm`** (the whole name on a phone),
  the code line and the shares in plain text.
- **The years and registrations charts run across their bands**; the years'
  first and last whole years sit beside the band's switch, and its chart is
  lower from `lg` (owner). Their unit, publisher and year labels are plain
  text; the tick figures stay mono.
- **Company size is three stacked bars** (firms, employees, turnover), one
  whole each, split by class in the county map's five steps of one hue; a
  part wide enough carries its share. **Hover (a tap on a phone) opens a
  reading** in the charts' tooltip box: the class, its figure, its share
  (owner). The bars are `aria-hidden`; the table stays for assistive
  technology, each share with its figure.

### From the review (Codex `gpt-6.2-sol`, second round)

Fixed: the size reading stays inside the bar on a 320px phone; the corner
arrow needs the label to be the link (a link in a note does not count); the
size table gives the figures as well as the shares; the fold's button hands
the focus on.

Left, and why:
- The legend's values are rounded (15,8 mld. for a cutoff of
  15.785.595.555 lei): as before this round, and as the landing's legend.
- On a phone the change's „față de 2024" is not visible: the owner dropped
  the footnote that said it; a pointer and a screen reader get it.
- Sighted keyboard readers cannot open a size part's reading (the bars are a
  picture); the shares wide enough are printed, and the analysis has the rest.
- The size caption („Bilanțurile pe 2025") does not say that 85 statements
  without a headcount are in no class: true before this round as well.

## The third polish round (25 November 2026)

- **The years band's head is a row of its own**, its title at the top, the
  switch and the first and last whole years beside it (a head aligned by its
  foot left the title low).
- **A status card leads with its count as a figure**, its name under it, as
  the four figures at the top read. The band says where the counts are from
  („În registrul comerțului, iulie 2026.") and, behind its ⓘ, that the
  analysis a card opens counts one registry edition and can show another
  total (from the review).
- **On a phone the county ranking shows three at each end** (`phoneEdge`, by
  CSS: one list for every width; never more than the wider screens show), and
  the map's readout is tighter. The keyboard focus after opening the list
  follows the same breakpoint as the CSS (`width < 40rem`, from the review).

Left from the review (Codex `gpt-6.2-sol`, third round): a layer of eleven
counties or fewer would not fold on a phone (every layer has 42); at 360px in
English the readout's link can wrap to a fourth line and move the map on a
first tap (as before this round).

## The company page reworked (25 November 2026)

The owner's choices for `/companies/<cui>`, each picked from prototypes kept
under `src/development/prototypes/companies/` (`profile-head`,
`profile-activities`, `profile-main-activity`, `profile-years`,
`profile-business`, and `profile-page`, the page assembled).

### Decisions

- **The head has no chart** („Fără grafic"): the way back in plain text, the
  name as the landing's headline, the sentence, the chips and identifiers.
- **One activity across the page** („Same as the band"): the head's sentence
  and „Ce face firma" both lead with ANAF's presumed main activity, always
  said as presumed — „Activitate principală (presupusă după ANAF)" — where it
  is current with an exact key; otherwise the derived selection, as before.
  The selection the analysis groups by is said in one quiet line only where
  it differs („În analiza bilanțurilor e grupată la: …"). The owner found two
  activities side by side confusing. Root was told (a naming choice).
- **Direct purchases are counted from 2018** (December 2026): the sums of
  „Contracte, achiziții și PNRR" take them from the reviewed release, and the
  API states the period (`directPurchaseCoverage`). The sentence beside the sums
  and the note under the figure say it; the table's earlier years read
  „neincluse". The number beside a sum counts only the purchases in it; under
  the buyers' list, whose rows count records, a line says how many are in no
  sum („refuzate, expirate sau fără valoare confirmată"). With no list and no
  sum: „Nu arătăm achiziții directe ale firmei din 2018 încoace; …"; with
  nothing at all, one text for every company. Pending or failed reads say
  neither.
- **PNRR commitments say which list they come from**: the day of the
  ministry's list (`pnrrCommitmentsAsOf`), under their row, in the Markdown and
  in the page's agent tools. A day that is not known is not said.
- **„Contracte cu beneficiari PNRR"** (owner, 25 December 2026) closes the
  public-money band in place of the old „Subcontracte PNRR" and its sum: the
  contracts that beneficiaries of PNRR projects declared with the company
  (`pnrrFirmContracts`), newest first, each with its buyer, date, the company's
  part („singur câștigător", „una din N firme câștigătoare", …), the value of
  the WHOLE contract as the buyer declared it, and the buyer's project page
  where the contract ties to exactly one. Nothing is added up, here or in the
  sums above, and the values say nothing of VAT. Read on its own in the
  browser, only for an open company page; a company in no such contract has no
  list, a failed read is said as failed.
- **Without a tax answer, one sentence** (December 2026): where a whole
  answer has no tax record (`fiscal` null), the registry band says „Nu afișăm
  date fiscale ANAF pentru acest cod." in place of the VAT and
  inactive-taxpayer lines, and the page shows no ANAF code, date, presumed
  main activity or history of it. A failed read is never this sentence.
- **„Ce face firma", designed**: the presumed activity's name large, one
  description that says what it is („Activitate principală (presupusă după
  ANAF). Codul CAEN din datele fiscale ANAF, potrivit cu activitățile din
  ediția ONRC. Nu e o informație publicată de ONRC." — no „O presupunere:",
  the brackets say it), how it was derived and when behind one ⓘ; beside it
  how many activities in how many domains, one strip of every domain and the
  domains ranked with inline bars, the answer's domain marked and always
  listed.
- **„Cum merge afacerea" is one chart** („remove the bilanț … focus on a good
  chart", version „Două panouri" of five): money above (turnover pale, the
  bottom line solid from zero, a loss red, an admitted profit outlined),
  people below on their own scale, a clear gap between the panels with no
  label in it, people named in the legend by their colour (owner: „we need
  the gap"). Years with no comparable values collapse into one hatched
  column; a year's reading gives its three figures or why one is missing. No
  balance-sheet table, no measure switch (`?masura=` is read and ignored).
- **The bands' order**: the chart, „Ce face firma", „Bilanțurile, an cu an",
  public money, litigation, the registry. No running numbers.
- **„Bilanțurile, an cu an" with less at first**: the key lines (and any
  line with a held or uncounted value in the years shown) and the newest six
  statements, each a button from the rest.
- **No list of statements held only in long format** (owner: „remove if we
  don't have the data or if we can't show it"; confirmed as its own question
  for root's provenance rule). No figure on the page loses its source: a
  year's statement, opened from the table, keeps its ANAF query or MF files.

### Left as is

- The public-money band is procurement-da-client's (its v3 reads land
  separately); the page passes it an empty `index`.

## The IFRS form in the company chart (26 November 2026)

The scrapper's labelled IFRS-form series (PRIV-ZVPV; the owner's decisions of
25 November 2026, „show IFRS-form figures as a labelled series" and „label
IFRS-form years per company-year"), drawn in the business chart. Prototyped
on OMV Petrom's live profile with its FY2012–2018 rows as the view returns
them, and on two fictitious companies marked as mock (`profile-ifrs`,
variants `curat`, `banda`, `fundal`, `ambele`, `surse`, and `pagina`, the
page's own band with the API's fields injected). Wording checked by the IFRS
session against its evidence.

### Decisions

- **Each year in the series of its own form.** A year the publisher put on
  the IFRS form — its own file's (the Ministry's „IR" file, FY2012–2018) or
  ANAF's IFRS layout (FY2019+) — is labelled „Raportat pe formularul IFRS"
  (the form, never the company's accounting); every other year carries no
  form label (unmarked is never „ordinary"). The people line joins only
  consecutive years on the same form: it breaks at a change of form, a missing
  year and a blank. A zero is a zero; a Ministry blank is said as such.
- **Clean, a short mention** (owner: „I prefer a clean option, I don't want
  to add too much text, just a short mention"): a thin rule named „IFRS" over
  each run; the legend's „Raportat pe formularul IFRS" is the only mention,
  its ⓘ holding the turnover note (the form's „Cifra de afaceri netă" row,
  not the IFRS sales line) and the publishers' seam (the company's own
  Ministry years, then ANAF from 2019; where a 2018 blank meets a 2019 zero,
  that it is no fall). No text under the chart but the real gaps.
- **Sources in the reading, for every company** (owner): each year's reading
  names its publisher and links its source — the Ministry's file or ANAF's
  answer for the year. On a touch screen only the link takes the pointer, so a
  tap under the box reaches the year beneath (checked at 360). With a mouse,
  hovering previews a year and a click holds it, so the pointer can travel to
  the link across other years (checked for the newest, a middle and the first
  year at 1440); a click on it again, another year or Escape lets it go. Tab
  from the chart lands on the link.
- **Nothing derived reads the IFRS-file figures**: not the lede, the loss
  years, the figures band or a comparison — source observations outside the
  admission policy, never qualified (tested: the same lede, counts and figures
  with and without them). FY2019+ IFRS-layout years keep their held result:
  an admitted profit outlined, a loss year „rezultatul net nu se știe".
- **No year-on-year note across a change of form**: where exactly one of the
  newest two statements is marked IFRS, the lede, the figures' „față de" and
  the net-change note compare nothing — as the chart's line breaks there and
  the API nulls its own deltas (`reporting_form_changed`, proposed by
  server-companies to root). Where the API reads no form, nothing changes.

### From the review (Codex `gpt-6.2-sol`, 27 November 2026)

Fixed: a click on the open reading (where it takes the pointer) holds its
year; the reading follows its year, not its slot, so a refreshed answer with
one more year cannot move it; Escape from the reading's link returns focus to
the chart; the section bar marks the first band on its line, so a reversed
scroll never leaves it unmarked; a test that an IFRS-file year with no figure
keeps its own slot beside a hatched gap. Left as is, by decision:

- Two neighbouring unmarked years whose figures are all withheld still fold
  into one hatched column (the owner's chart): their sources stay one click
  away in „Bilanțurile, an cu an", which lists every statement.
- The 2019 blank-to-zero sentence states the measured fact for 2019 (227
  cells), not this company's 2018 cell; the IFRS session confirmed the
  wording, and every null the views serve today is a blank cell.
- No fallback query for an API without the IFRS fields: as for
  `longFormOnly`, the server ships first; root knows the client now needs
  them (a server rollback of those fields must take the client with it).

### On the dev API (27 November 2026)

- The server's fields are on Chronos dev. Petrom (1590082) reads 7
  IFRS-form years, 2012–2018 from the Ministry of Finance's file, and its
  2019–2025 statements carry the IFRS mark from their ANAF layout. The chart
  draws one IFRS run over 2012–2025 and breaks the people line at 2011→2012
  only. Each reading names its publisher and links the file or ANAF's query.
- The server now reports Petrom's 2019–2025 net results (`netResultStatus`
  REPORTED, no hold reason), so the chart draws them as it does for any
  company whose net result the server reports.
- The client ships to dev after root's note and the owner's word.

## The profile's payload (27 November 2026)

- The `CompanyProfile` document asks only for what a page reads (server-companies' proposal, step 1). Not asked any
  more: the registry's original rows and their provenance, the representatives, the EU branches, the registry
  profile's unread names and counters, each year's source hashes, rule version and selection basis, and the
  qualification's drift list. The server still serves all of it, for MCP and anyone auditing a profile.
- Petrom's answer fell from 244,608 to 76,135 bytes (gzip 27,311 to 10,292); an ordinary company's by 10 to 30 per
  cent. The company, supplier and public-enterprise pages read the same text as before.
- Not asking for the representatives also stops sending people's names to pages that never show them.
- Kept: the registry envelope (other reads share it), the fields other features' fixtures build (`orgId`,
  `matchConfidence`, `address.county`, `flowCount`), and the IFRS, trajectory and long-format fields.
- Later, once this is measured on dev (steps 2a and 2b): a year's Ministry files and the activity names read when
  a year or a domain is opened.

## The hub's polish (28 November 2026)

The owner asked for the hub to get the national budget's and the legislation
hub's polish (their sessions described it), and chose:

- **The pinned bar shows each band after its icon** (Județe, Domenii, Mărime,
  Ani, Firme noi), underlines the one being read and, on a phone, slides its
  link to the middle of the list when the band changes: the list alone, never
  the page, smoothly unless reduced motion is asked for. It is one component
  for the hub and the company page (`CompanySectionBar`), so the company
  page's bar follows on a phone too. The loading state's bar is inert.
- **The way home over the title** (← Acasă / Firme), as legislation's hub.
- **The leaders card is solid with a light shadow**, as both hubs' hero cards.
- **A short line of sources in the head** (Surse: ONRC, ANAF, Ministerul
  Finanțelor, INS), chosen from a picture of two; the full line, with the
  edition, the statements and the population's dates, still closes the page.
- **The county map's readout stays the country's figure**; a county under
  the pointer, under focus or tapped is read in a tooltip by its label (its
  figure, its place, how it compares with Romania; after a tap, its link). The
  readout had grown from two lines to three on a hover and moved the map. The
  tooltip goes above the label where it fits inside the map, else below
  (measured: a fixed rule let it climb over the readout on a phone); a tap
  anywhere off the map lets a tapped county go, and a mouse passing over the
  map gives the outline back to the county under keyboard focus.
- Not taken: the legislation search's „Căutare avansată" way on. The
  companies analysis has no name filter, so typed words have nowhere to go.
