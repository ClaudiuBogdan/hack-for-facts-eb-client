# Eurostat go-live plan

31 December 2026 · Proposed architecture and rollout for Transparenta.eu · No production changes

**First, make every public product findable. Then publish the 11 comparisons people can already use.** Serve both from our own infrastructure. The first page, search, charts, map and CSV should work even if Eurostat is unavailable. Defer arbitrary interactive requests until we know which ones readers need.

The plan covers the public statistics dissemination APIs of Eurostat and Comext/PRODCOM. A *product* is an identifiable dataset or table. A *series* fixes a combination of dimensions within a product. A *slice* is a bounded set of series and periods. A complete product catalogue can support millions of possible series without fetching each one.

## 1. What the full list contains

I fetched five public metadata resources sequentially on 31 December. The [main SDMX listing](https://ec.europa.eu/eurostat/api/dissemination/sdmx/2.1/dataflow/ESTAT/all/latest) and [Comext listing](https://ec.europa.eu/eurostat/api/comext/dissemination/sdmx/2.1/dataflow/ESTAT/all) establish the inventory. The [catalogue](https://ec.europa.eu/eurostat/web/user-guides/data-browser/api-data-access/api-getting-started/catalogue-api) supplies navigation, descriptions and dimension membership.

| Inventory | Observed | Treatment |
| --- | ---: | --- |
| Main table of contents, XML and English text | 10,641 placements, 7,752 distinct codes | Keep all paths. Index one document per product. 2,123 codes recur. |
| In the tree | 6,805 datasets and 947 tables | Retain tables under their own codes. They answer different questions even when derived from another dataset. |
| Main dataset-type flows outside the tree | 19 | Include in the inventory. Verify official destinations and lifecycle individually. 16 are rail products and three have periods through 2025. |
| Separate Comext/PRODCOM dataset-type flows | 11 | Resolve through the separate API family. Metadata and official links first. |
| **Unique product candidates** | **7,782** | 7,771 main plus 11 Comext. Each has an English, French and German name. |
| Additional extraction records | 546 | All marked BOOKMARK. All link to one of 433 existing parents. Resolve their codes to the associated view without duplicating ordinary results. |
| **All latest flow records** | **8,328** | Every record needs a disposition, including anything held from public display. |

**Reconciliation matters.** Both tree formats agreed on products and placement counts. The [metabase](https://ec.europa.eu/eurostat/api/dissemination/catalogue/metabase.txt.gz) had 1,363,719 dimension-position rows and exactly the 7,771 main product codes. There are 950 products with 1,053 declared source links. Of those products, 82 have multiple sources. Keep these links separately from topic paths and bookmark parents.

Of the main products, 6,468 list the exact national code RO, and 4,617 list both RO and EU27_2020. In total 465 product candidates lack an interpretable main-metabase geo field, including the 11 Comext products. Use yes, no and unknown. Never infer that a product lacks Romanian data because it uses regional codes, reporting countries or partners. Never claim two codes have observations for the same measure or year without checking the values.

**Scope limit.** These counts describe the measured public API inventory, not a fixed quota or every Eurostat publication, GISCO layer or restricted microdataset. They are not permission to republish every observation. Check the discovery snapshot against new releases, record additions and removals, and publish counts for listed, source-only, locally covered and held products.

## 2. What to extract, and when

| Stage | What we capture | What the reader can do |
| --- | --- | --- |
| A · Catalogue first | Main multilingual TOC XML, main and Comext dataflow lists and main metabase. Use the English TOC text for an independent daily check. | Search, browse, filter, inspect metadata and open the official product. No upstream calls from search. |
| B · Reviewed charts | Six source responses below, their structures, relevant code lists, constraints, definitions, flags and metadata links. | Compare countries and years, change chart mode, map, share a revision and export a CSV. |
| C · Metadata on demand | For other products, request a structure, code lists, content constraints and source notes only when a reader opens the dimension selector. Reuse shared code lists by agency, ID, version and content hash. | Understand available units and options. A valid option alone cannot guarantee a valid combination. |
| D · Bounded data on demand | Start with reviewed templates for high-interest products. A first-party job may fetch an approved slice after an explicit request. | Read a cached result immediately or see a pending state with an official link. |
| E · Durable additions | Promote repeatedly used or cited slices to scheduled publication. Evaluate bulk subsets separately for joins or large histories. | More native comparisons without an ever-growing set of one-off upstream calls. |

**Do not crawl all observations or issue one metadata request per product at launch.** The 7,771 main OBS_COUNT annotations sum to 6,996,632,304, including overlapping products. This is a scale indicator, not a count of distinct facts. The six launch products alone advertise 22,816,672 observations. The useful slices below need only 3,388 possible cells in the measured window.

### First six requests

Use the [existing query recipes](../../../src/development/prototypes/eurostat/fixtures/series.json) as specifications. Reacquire from the source into raw. Start with annual data from 2015, the 27 member countries and the published EU27_2020 aggregate. Use EL for Greece. The figures below come from the 29 December captures. The 31 December flow update stamps matched them, which does not establish byte equality.

| Priority | Dataset | Fixed dimensions beyond year, geography and annual frequency | Charts | Cells / missing |
| --- | --- | --- | --- | ---: |
| 1 | GOV_10DD_EDPT1 | S13, PC_GDP, B9 and GD | Balance and gross debt | 616 / 0 |
| 1 | GOV_10A_MAIN | S13, PC_GDP, TR and TE | Revenue and spending | 616 / 2 |
| 1 | GOV_10A_EXP | S13, PC_GDP, TE, GF02 / GF07 / GF09 / GF10 | Defence, health, education and social protection | 1,232 / 108 |
| 2 | UNE_RT_A | Total sex, Y15-74, PC_ACT | Unemployment rate | 308 / 0 |
| 2 | ILC_PEPS01N | Total age and sex, PC | Risk of poverty or social exclusion | 308 / 0 |
| 2 | TEC00114 | Validate implied GDP and VI_PPS_EU27_2020_HAB | GDP per person in purchasing power standards, EU = 100 | 308 / 0 |

Together these files were 61,176 bytes with 3,278 numeric cells, 110 gaps and 142 flagged cells. Keep all years together so switching the year, comparator or view needs no new data fetch. A single release covers every metric in one response. In particular, refreshing revenue must refresh spending in the same operation.

**Next candidates to validate** from the Romanian discovery examples include all-items inflation rate (TEC00118), youth unemployment (TESEM140), tax aggregates (GOV_10A_TAXAG), pension spending (TPS00103 / SPR_EXP_PENS) and income (ILC_DI03). Before offering a chart, review the denominator, unit, period, flags and comparability. Measure actual demand. The hand-written search examples do not establish popularity.

## 3. Raw custody and production loading

Use the existing scraper extraction kit and unified loader. The names below are proposed. No new database, schema, credentials or job has been provisioned.

**Capture.** Create the Eurostat domain specification, document inventory and storage ownership before onboarding. Use the existing HTTP worker and a dedicated raw namespace. Register resource types for inventories, metadata, observations and async status or results. A single scheduler owns Eurostat traffic across workers, scheduled jobs and later interactive requests. The design gives the web server no raw database credentials.

- Define a stable request key from family, API and format version, language, agency, product, structure version, canonical dimension codes and time bounds. Normalize equivalent sets, preserve positional SDMX order and distinguish omitted, wildcard and explicit selections. Keep the actual request URL. Do not mix the request key with the release identifier.
- Record every attempt, timing, safe response headers, status, size and failure class. Keep original response bytes in content-addressed raw storage, with SHA-256, retrieval time in UTC, source update stamps, upstream URL, parser version and lineage. Strip credentials and cookies from diagnostics. Record compression and hashes of any decoded derivatives separately. Failed or warning bodies never advance the accepted pointer.
- Write an immutable manifest for each candidate snapshot. It lists exact raw object IDs and hashes, parser/recipe versions, source clocks and reconciliation totals. Parsed tables, loaders, validation and replay all consume that manifest. Never rebuild a release by picking the most recent row independently from each file.
- Treat the different sources as independently refreshed. If structures, counts or identifiers disagree around a publication window, hold the new generation, recheck once after the window, and retain the prior generation. An unchanged body still gets a successful check receipt. Preserve revisions and identical observations across releases through membership references.

**Serving.** Build bounded, rerunnable lanes in `src/sources/eurostat/prod/` for the catalogue and reviewed slices. Proposed tables in `transparenta_prod.eurostat`:

| Relations | Identity and minimum content |
| --- | --- |
| product, product_revision | Family + agency + canonical product code. Preserve source casing, version, native type, EN/DE/FR names, provider, metadata and access URLs, update and structure times, periods, rights and status. |
| catalogue_release, catalogue_member, placement, product_link | Release manifest, member set, ordered path occurrences, immediate parent, declared source links and bookmark mappings. Preserve repeated placements using occurrence identity. |
| dimension, position, availability, term | Product and structure revision, ordered axes, code references, exact coverage evidence and geographic role. Keep reviewed Romanian labels, inflections and synonyms separate from official text, with author, version and review state. |
| recipe, slice_release, observation | Recipe plus revision and capture. One fact per full ordered dimension coordinate, period and release. Value is nullable numeric. Keep source precision, unit, raw flags, break markers and missing reason. No value in an identity. |
| publication, publication_member, current_publication | Immutable manifest binding catalogue revision, recipe versions and one release per request group. A short transaction switches to the validated manifest. Expose both capture time and source time. |

Use `watermark_field='none'` for full manifests. Publisher time is a hint, not a cursor. Declare append-only history and snapshot membership. Withhold an absent product from the next public manifest only after confirmed retirement and review. Never stale-delete on a partial fetch. Keep all published versions needed for citations, subject to lawful withdrawal. Keep raw originals under the platform retention policy. Record runs, validation results, watermarks and publication receipts in the shared ETL ledger.

**Prevent mixed versions.** Validate all siblings of a slice before promotion. On one failure keep that whole group at its prior verified revision with a visible last-check state. Permit unrelated groups to advance only if their dependencies remain compatible. The publication manifest records what was carried forward. Block derived arithmetic across incompatible vintages. Run an independent output audit through the production read path before enabling the release. A new search generation and a database transaction cannot be swapped atomically. Keep the previous searchable catalogue available until the new generation reports the matching catalogue ID. During a mismatch serve the previous coherent generation or fall back to catalogue-only reads.

## 4. Search like INS

**What to reuse.** The INS hub uses `DeferredLandingSearch` with `docTypes=['ins_dataset']`. The current scraper palette SQL reads `ins.datasets` directly and imposes no observation predicate. The client comment about loaded datasets describes a past assumption. Preserve separate coverage states and do not infer availability from an index hit.

1. **One search document per eligible product.** Add `eurostat_dataset` to the shared Meilisearch palette. Use a collision-safe internal ID, stable family/agency/code as the document key, original code in exact identifiers, a reviewed Romanian title when available, the official title and validated synonyms as aliases. No CUI or entity role. Give bookmarks exact-code resolution to the parent and view, with no duplicate top-level hit.
2. **Serve the complete list independently.** Use an indexed PostgreSQL browse query with keyset pagination bound to catalogue release, filters, stable normalized sort title and product key. Offer topic, type, Romania, EU, frequency and local availability. Start with the shared engine for ranked suggestions and a revision-keyed Postgres text index for full filtered results. Never filter eight already ranked hits in the browser or enumerate Meili to count the catalogue. The shared index caps total hits at 1,000. Do not start a second Meilisearch cluster. Use scoped suggestions for typeahead and the catalogue query for exhaustive filtered browsing.
3. **Rank for the question.** A verified exact code lookup wins before tokenization, including case, underscores and DS- codes. Then prioritize a reviewed exact measure, title, trusted aliases and finally topic. Prefer relevant national coverage among otherwise similar results. Recency breaks ties. Preserve an explicitly requested historical product. Do not let a broad chart outrank a narrower measure. A year is context for an explicit chart choice. A table listing remains a subject match unless coverage for that year was verified.
4. **Romanian access.** Build topics and common terms first. Validate native Romanian measure names for the 11 charts. Use English fallback with a language tag. Optional generated translations are candidate enrichment, stored in raw with model, inputs and review status. Keep verified and unverified labels distinguishable. Use the same versioned dictionary across palette and filtered browse. Retain the prototype’s examples as a regression corpus.
5. **Launch with a fixed Eurostat scope and an explicit filter.** Return only trusted internal result links. Keep Eurostat out of default blended lists until ranking is measured. Server requests without explicit types currently inherit the allowlist. Separate allowed and default types before changing it, including agent/MCP consumers. Never weaken the existing privacy filters. Confirm the search target used by the public deployment. The restricted `entities_public` generation has a different allowlist from `entities`. If it cannot host this type, use the scoped catalogue service until its owner approves integration.

**Performance proposal.** Defer search UI, debounce non-code typing about 150 ms, cancel obsolete requests and use generation-aware keys including language and filters. Keep the last query out of unrelated inputs. Start with 8 suggestions, 25 catalogue rows per page and a server maximum of 100. Use exact btree keys and indexed facet joins. For filtered text use normalized lexical matching, adding trigrams for misspellings only after measuring plans. Avoid per-hit queries. Cache popular results briefly by generation. No 24 MB tree or 39 MB flow XML goes to the browser. The previous English-only catalogue was about 212 KB gzipped. A compact lazy fallback is feasible but would need one consistent ranking policy.

**Acceptance.** Compare against a separately parsed source list, then scan every cursor page to prove complete enumeration and no duplicates. Verify exact lookup for every eligible code and bookmark offline. The earlier prototype passed 24 code spellings among 118 illustrative strings. Re-run them on the proposed search service and add at least 40 independently judged Romanian questions covering accents, inflections, ambiguous measures and narrow queries. Proposed targets are ≥90% acceptable top-three results on answerable questions, zero prohibited proxy matches in the reviewed set and warm API p95 ≤200 ms under representative local load. Check other search families for regressions before blending.

| Example | Expected behavior |
| --- | --- |
| `GOV_10A_EXP` | One official product with a choice of four charts. |
| `șomaj România 2024` | Unemployment rate with 2024 offered, applied on selection. |
| `șomeri`, `șomaj tineri` | People and youth-specific measures retain their meaning. |
| `pensii`, `taxe` | Pension and tax tables, without substituting all social protection or total revenue. |
| `venit mediu`, `preț chirie` | Income and housing rent, excluding unintended environmental and current-price matches. |
| `TGS00103`, `DS-045409` | Direct resolution with actual listing status, geography caveats and correct API family. |

## 5. Which system fetches the data?

| Option | Useful for | Costs and limitations | Recommendation |
| --- | --- | --- | --- |
| Browser → Eurostat | Personal, small, unsaved experiments | Depends on endpoint CORS, sends IP and filters to Eurostat, cannot coordinate all users or guarantee repeatable links. Readers behind shared networks can still face upstream limits. | Keep in development. Optional explicit opt-in experiment later. |
| Synchronous pass-through API | A simple integration demo | Concentrates traffic at our egress, ties availability to Eurostat, offers no reliable custody, and duplicate requests can amplify an outage. | Do not put this on a page-load path. |
| Scheduled raw → production → API | Catalogue, public charts, shared links, exports, search, SSR | Needs scheduling, validation and release operations. Predictable upstream volume. | Launch default. |
| Server-side lazy acquisition | Less common, explicit, bounded selections with demonstrated demand | Needs request admission, deduplication, asynchronous states, privacy limits, cache policy and operators. | Add after catalogue and chart release gates. |

**Why the recommendation evolved.** The offline experiment proved that explicit direct reads work for sampled small responses. In two local trials direct balance reads took 143 and 162 ms and cached loopback hits took 10 and 11 ms. These are exploratory observations. On 31 December the catalogue XML, text and metabase responses lacked an allow-origin header for the tested origin. Both SDMX inventories allowed cross-origin reads. A public release also needs stable citations, predictable operating costs and availability through upstream failures.

**At launch** the server reads only local published data. Replace the prototype’s direct refresh with “Verifică ultima versiune” against our publication pointer. If a later revision exists, show the date and offer to load it. Keep a cited revision pinned until the reader changes it. Optional browser-direct exploration later would be a separate, clearly labelled temporary view, with a privacy explanation, no credentials or referrer, bounded requests and no silent fallback to a second fetch. A browser result cannot become a trusted shared release.

### Serving contract

Add a separate Eurostat module to the existing GraphQL API. Suggested operations are contracts to agree before implementation.

| Operation | Return and constraints |
| --- | --- |
| `searchEntities(q, docTypes: [eurostat_dataset])` | Existing scoped suggestion transport. Return canonical product keys, title, source code and internal URL. The exact-code path should resolve before fuzzy matching. |
| `eurostatCatalog(filter, query, first, after, release)` | Complete browse and filtered results, exact counts, facets, cursor and catalogue version. Invalid or expired cursors return an explicit restart response. |
| `eurostatProduct(key, release)` | Official and localized names, paths, provider, coverage evidence, source URL, availability, related views and reviewed recipes. No unbounded position arrays. |
| `eurostatPublication(id?)` | Current or pinned publication manifest, last successful check, source and retrieval times, carry-forward status and immutable references for six groups. |
| `eurostatSlice(recipe, publication)` | Exact published observations, unit, dimensions, flags, gaps, release and provenance. Resolve a recipe via the manifest. No arbitrary URL or raw SQL input. |
| Later · `eurostatDimensions`, `requestEurostatSlice`, `eurostatJob` | Paged labels and availability, idempotent submission and opaque status. Never cause data extraction on search, hover, prefetch, crawler access or a cached query read. |

Serve server-rendered pages with the selected group and hydrate TanStack Query from the same publication. Keep the four existing URL choices and add an optional publication ID. For share and CSV include the resolved year, dataset, unit, selected dimensions, flags, source URL, exact capture time and immutable release. Existing links without a revision resolve latest. Never silently substitute when a pinned release is unavailable.

Cache the current pointer briefly, for example 60 seconds with revalidation. Use immutable, content-addressed, public-only GET assets or cache by release inside the API for approved slices. Serve long-lived immutable URLs only where withdrawal policy allows. Never rely on generic CDN caching of authenticated GraphQL POST bodies. Cache keys include publication and language as appropriate. Separate private jobs from public assets. Invalidate pointers centrally and preserve the ability to block withdrawn content.

### What changes in the client

- Register a real public `/eurostat` route and stable, shareable product routes such as `/eurostat/seturi/main/GOV_10A_EXP`. Preserve the development gallery as a reference. Move the reusable components out of the development-only boundary. Public bundles must not import the saved fixtures.
- Keep the existing comparison header, click-to-pin interaction, chart tabs and lazy geographic map. Show summary, active filters, data version and only the active detail tab. Use the same publication for ranking, tooltip, chart, map, previews and CSV. One initial group is sufficient. Fetch the other published groups from our cache only when cross-indicator previews are needed.
- Product detail distinguishes **chart available**, **published subset**, **official table only** and **temporarily unavailable**. Show what a local slice covers. Never imply full local history from one recipe. Where a chart does not exist, provide readable metadata and a direct official link. Keep unreviewed thin pages out of the sitemap.
- Preserve keyboard selection, back/forward, mobile, printed units, ties, flags, missing values, definition changes, time-series breaks, opposite signs and the distinction between ESA balance and Romanian cash execution. Translate UI through Lingui, test RO and EN and make source language explicit. Keep ESMS, attribution, transformation notes and the separate geographic source discoverable.
- Production integration also needs routing and feature flags, read budgets, content security policy, consent-aware aggregate telemetry, canonical links and public cache rules. Filter dynamic query strings from analytics. Do not retain raw searches or identify readers for popularity scoring.

## 6. Scheduling, cost and rate protection

**Verified upstream behavior.** Eurostat [updates around 11:00 and 23:00 Brussels time](https://ec.europa.eu/eurostat/web/user-guides/data-browser/api-data-access/api-getting-started/catalogue-api) and [provides the latest data without a revision archive](https://ec.europa.eu/eurostat/data/web-services). Its [fair-use guide](https://ec.europa.eu/eurostat/web/user-guides/data-browser/api-data-access/api-detailed-guidelines/asynchronous-api) considers concurrency, request frequency and cumulative extraction cost over daily, seven-day and 30-day windows. It recommends serial execution and bulk downloads where appropriate. It publishes no guaranteed safe requests-per-second threshold in that guide. Our limits are starting policies for measurement.

**Proposed launch budget.** Check at 11:20 and 23:20 Europe/Brussels with 0–10 minutes of jitter and a single catch-up after downtime. Fetch four metadata resources per window and English TOC text once daily as a parity check. Fetch six small data groups each window, regardless of site traffic. That is **21 routine requests/day** before bootstrap, retries, status calls or structure changes. The measured metadata inputs would total about 137 MB/day at these file sizes before additional transport compression. Dedupe raw bodies by digest. Track content separately from generation timestamps. Promote new versions only on meaningful changes. When metadata is unchanged, reuse the existing search generation.

- **One coordinator.** Use a leased, fenced queue with a source-wide limit of one in-flight request across replicas, endpoint families and pollers. Start with a two-second minimum gap and a proposed 40-attempt daily ceiling including polls and retries after bootstrap. Budget first for scheduled reads and deferred completions. Set independent byte and estimated-cell limits. Track daily, 7-day and 30-day usage. Pause interactive work first and reconcile rather than replaying a backlog. Bootstrap the six structures in a separate metered batch. Calibrate with real upstream responses.
- **Small-query rule.** Validate filters against a reviewed dimension order before enqueue. Estimate cells by multiplying all selected cardinalities, including time, frequency and unfiltered dimensions. Unknown cardinality means no automatic request. Start at ≤5,000 potential cells, ≤500 KB decoded and 15 seconds for the six data calls. These limits do not apply to the larger catalogue files. Stream those with per-resource caps, decompression bounds and safe XML parsing. Use measurement-derived caps with headroom, e.g. 64 MiB decoded per observed XML inventory, and alert on unexpected growth.
- **Offload large work.** For uncached SDMX extractions the guide describes synchronous delivery below 500,000 potential cells, deferred processing between 500,000 and 5 million, and refusal above that. Fair use can defer smaller requests. Treat boundaries conservatively. Do not request a whole Comext dataset by default. Check the [Comext filtering and bulk rules](https://ec.europa.eu/eurostat/web/user-guides/data-browser/api-data-access/api-getting-started/comext-database) separately for each family.
- **Freshness.** Keep source update time, last attempted check, last successful verification and publication time separate. A 2024 value can be the latest official value. After a missed check show the confirmed date. Alert after two missed windows. At 48 hours without verification disable claims of freshness and show the dated fallback with a source link. Never extend freshness on a failed or deferred fetch.

| Upstream result | Worker action |
| --- | --- |
| Valid response or independently confirmed unchanged release | Record successful check. Validate the candidate before serving. |
| [Statistics API](https://ec.europa.eu/eurostat/web/user-guides/data-browser/api-data-access/api-detailed-guidelines/api-statistics) JSON warning with status 413 and ASYNCHRONOUS_RESPONSE | Parse the bounded envelope even on HTTP success. Defer and retry the identical URL after backoff. No SDMX key is implied. |
| SDMX asynchronous key | Persist key, endpoint, request and expiry. Poll under the same budget. Download once on AVAILABLE. On EXPIRED or UNKNOWN_REQUEST, recheck source revision before at most one resubmission. Stop on repeated errors. |
| Genuine oversized request or EXTRACTION_TOO_BIG | Stop. Narrow the selection or schedule a reviewed bulk job. Never split into uncontrolled parallel requests. |
| HTTP 429 or explicit throttle | Respect Retry-After in seconds or HTTP-date, apply a shared cooldown and jitter. Without a hint start at 60 seconds and back off. Count all attempts. |
| Timeout or temporary 5xx | With remaining budget, two retries at about 1 and 5 minutes with jitter. Open a shared breaker on repeated cross-product failures. One recovery probe, no herd of retries. |
| Invalid shape, missing axes, changed definition, 404, HTML error or contradictory payload | Preserve evidence, quarantine the affected product, reconcile metadata and alert. Never interpret an error as a valid empty dataset or suppress unrelated products. |

### Later lazy worker

On an explicit **Apply**, check product rights, dimensions, time span and cost. Use one canonical job key per normalized selection and structure generation. Serve a fresh release on hit. If stale, return the dated release and coalesce a recheck. On a cold miss return a pending token, not an open upstream connection. Share the work across users and replicas. Give the worker a separate low-priority quota and bounded queue. Cap unique misses per caller, apply abuse controls and a global kill switch, and return a retry time or official link when full. Tenants never see another caller’s request history.

A new result follows raw capture, decoding, validation and publication before becoming shareable. Cache genuine empty results briefly by revision. Track queue age and stop a deferred job at a deadline, e.g. six polls or two hours. Recheck using scheduled backoff rather than relaying each browser poll. Prefer adding another reviewed recipe whenever repeated requests have the same meaning. Consider a general worker only after measuring unmet demand, successful coverage and operating cost.

## 7. Delivery sequence and launch decision

| Order | Lead and change | Exit evidence |
| --- | --- | --- |
| 0 · Freeze contracts | Data, API and client owners agree source scope, endpoint identity, disclosure rules and URLs. Confirm current release branches and target search index. | Signed-off product key, source register, data classifications, fixtures, baseline counts, ownership and permission boundaries. |
| 1 · Catalogue capture | Data team creates the Eurostat raw namespace, extraction-kit queue, object capture and manifest. Start with the five catalogue files. | Offline replay produces identical semantic hashes. Reconcile all 8,328 flow records, all placements, metabase coverage and relationships. Review the 30 outside-tree products. |
| 2 · Production catalogue | Data team stages immutable revisions and activates a validated publication. API team ships paged browse, exact code and product detail behind a flag. Client team prepares the internal result route. | Independent source-to-serving parity and full cursor traversal. Each candidate is discoverable or has an explicit, owned hold. No unresolved eligible product may be missing when claiming full coverage. |
| 3 · Search first | Search owner builds an isolated candidate generation. Coordinate reader support and guard old consumers before the swap. Enable scoped discovery on dev. | Verified generation ID and product set, valid links, Romanian relevance report, no role/filter leakage or search regression. A blank query can browse the entire catalogue. |
| 4 · Comparison release | Data team captures the six requests with structures. API and client teams replace fixtures and enable links, charts, maps and exports on dev. This can be built alongside search. | Independent decode including flags and nulls, all 11 latest pairs, all member ranks, signed gaps, peer changes, explicit empty years and shared release checks. CSV reproduces the selected release after a revision. |
| 5 · Qualify and release | Operations and product owners approve schedules and deploy through normal reviewed paths. Start with staff/dev, then a small public cohort, then general visibility. | Proposed 14 scheduled windows, including daytime and overnight cycles, with a controlled outage, revision and rollback rehearsal. Confirm attribution, operations and launch gates below. |
| 6 · Expand from evidence | Data and product owners review unmet queries, official-link selections and demanded filters. | Pick the next reviewed slices or authorize a constrained lazy pilot. Require measured upstream and storage budgets before opening arbitrary dimensions. |

**Release coordination.** First deploy backwards-compatible schema, disabled readers, exact-code route and client document type handling. Build and verify search off to the side. Enable service capability, then swap the approved generation and enable the scoped UI. Older clients must never receive an unknown default document type. Keep unrelated global search and INS working if Eurostat degrades. After rollback, leave compatible routes available until old cached search hits expire.

**Data gates.** Compare source and serving keys, hashes, row and version counts through independent readback. Validate dimensions, category positions, parent relationships, language coverage, unit and frequency, time order, identification of missing and suppressed cells, duplicates, explicit zeros and non-null coverage. Log anomalies by product. The sample has two missing period ranges despite positive observation counts. Absent metadata must not become invented dates. The revenue-minus-spending check against the separately published balance agreed within 0.1 percentage point on 306 comparable sample rows. This is diagnostic evidence, not a universal financial gate.

**Rights and trust.** Follow [Eurostat’s reuse notice](https://ec.europa.eu/eurostat/help/copyright-notice). Preserve attribution, identify our translations and calculations and display the required responsibility disclaimer. Record the original provider and usage class. In this snapshot 194 main products list something other than Eurostat alone and 11 Comext entries lack that annotation. Review these individually before redistributing data. Check third-party, country and commercial-use exceptions. Enable only approved metadata, source links and observation scopes. Treat untrusted descriptions as content, sanitize markup and allowlist outbound hosts. Keep source links and contact-free internal review paths for issues.

**Operations and rollback.** Dashboard by family and recipe for age of last good verification, changed products, extraction volume, upstream statuses and cost, deferred work, queue lag, repeated failures, release IDs, snapshot drift, search coverage, latency and unknown/empty responses. Track aggregate result quality without collecting raw search text. Route alerts to named data, search and API owners. Block release on unexplained catalogue loss, new unmatched dimensions, broken citations, mixed revisions, privacy regressions or missing rollback evidence. Revert the publication pointer and search generation to the last compatible pair. Disable the affected feature flags or workers independently. Never drop original data to roll back.

### Implementation map

These are integration points for planning, not claims about the deployed branches. The scraper checkout had substantial unrelated changes and diverged from its local remote-tracking ref. Reconcile with the release owner before applying patches. The planning review used scraper `origin/main@2233f0a76`, server `origin/dev@b84d19f4` and the detached client prototype `13917fcc8`. No live database, production search or deployment was inspected.

- **Scraper** · Register the source, schedules, ETL receipts and raw/production migrations. Reuse `src/extraction-kit/` and `src/sources/unified/`. Compare `src/sources/ins/prod/catalog-bootstrap-*.ts`. Coordinate `src/search/palette-contract.ts`, `palette-generation.ts` and `palette-privacy.ts` together. The projection, expected counts, source freshness and privacy checks have to agree.
- **Server** · Add `src/modules/eurostat/` with typed ports, read repository, release-aware queries, validation and GraphQL contributor. Follow the separation in `src/modules/ins-native/`. Check `src/modules/shared/core/types.ts`, `core/usecases/global-search.ts`, `core/filters/meili-array.ts`, query policy, paging, caches and MCP mappings. Adding a type blindly also grants it entity-role semantics.
- **Client** · Follow [the INS hub](../../../src/features/statistics/components/hub/hub-dataset-search.tsx), [landing query](../../../src/features/landing/hooks/use-landing-search.ts), [routing](../../../src/features/entity-search/lib/entity-search-routing.ts) and [shared schema](../../../src/schemas/entity-search.ts). Audit filter chips, response mapping, English links and document icons. Reuse the [Eurostat domain](../../../src/features/eurostat/) and [prototype](../../../src/development/prototypes/eurostat/) after replacing the fixture and direct-fetch adapters. External-only palette hits are currently filtered out by the landing client.

### First implementation ticket

Deliver a reproducible **catalogue-only rehearsal** before chart work. Capture the five files through the extraction kit, import one pinned manifest into a disposable production-shaped database and build an isolated search candidate. Hand over the source manifest, category tree, code and placement reconciliation, 30-product exception review, ranked search examples and cold/warm timing report. Demonstrate a rerun with no false changes and a deliberately incomplete inventory that leaves the last good release intact. Schedule nothing during this ticket.

### Decisions for approval

I recommend a catalogue-first milestone, metadata and source links for the full approved inventory, six scheduled data requests per window, first-party reads for the public UI, and a separate decision on lazy acquisition after the first usage review. Confirm rights review ownership, retention for published releases, freshness thresholds, and who can enable the public search type and recurring jobs. This plan authorizes no deployment.
