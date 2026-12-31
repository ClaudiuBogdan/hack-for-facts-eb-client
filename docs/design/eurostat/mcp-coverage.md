# Full Eurostat coverage for MCP

31 December 2026 · Architecture recommendation for review · No live infrastructure changes

**Yes, add a durable extraction queue in raw and a separate production load queue.** Use the platform’s existing PostgreSQL queue primitives. Capture whole products once and publish them in waves. MCP, GraphQL and the client should read the same validated production releases. User demand can accelerate a queued product. Every eligible product must have a path to completion even if nobody requests it.

This replaces the six-slice acquisition policy in the [original rollout plan](launch-plan.md). The catalogue and INS-style search still come first. The six recipes remain useful as UI defaults, previews and independent controls.

## 1. What “full” means

- All eligible public statistical products in the main and Comext/PRODCOM dissemination inventories. Record a disposition for every source ID. Include tables with their own published values. Link bookmark views to their parents and preserve the original selections. A bookmark with unsupported filter semantics must have an explicit unresolved status.
- For each product, cover all available periods, frequencies, dimensions and geographies in the approved scope. Preserve the structure, order, code lists, units, attributes, flags, missing states, revisions and a navigable source. No national-only shortcut. Allow any safe, bounded combination of published dimensions.
- **Historical series and historical vintages differ.** Backfill all published periods. Keep each revision captured from onboarding forward. Eurostat [does not provide an archive of superseded versions](https://ec.europa.eu/eurostat/data/web-services), so earlier vintages and changes between captures cannot be promised.
- **Full access is a coverage and query guarantee.** Supply bounded pages, refinement and permitted exports. No single MCP call should return billions of cells. Hold restricted or unverified rights separately and report exclusions. Never count them as covered. Census microdata, private sources, GISCO and non-statistical publications are outside this inventory.

## 2. Evidence from six complete products

I retrieved six official compressed TSV files serially to local scratch storage and compared them with the independent Statistics JSON-stat captures from 29 December. The catalogue metadata was retrieved on 31 December. These files are feasibility samples, without production custody receipts.

| Product | Compressed bytes | Series rows | Numeric values | Missing with flags |
| --- | ---: | ---: | ---: | ---: |
| TEC00114 | 1,068 | 47 | 528 | 0 |
| UNE_RT_A | 71,221 | 2,331 | 38,958 | 195 |
| GOV_10DD_EDPT1 | 152,492 | 2,274 | 56,909 | 0 |
| ILC_PEPS01N | 196,059 | 9,180 | 90,372 | 0 |
| GOV_10A_MAIN | 2,313,009 | 53,952 | 1,200,665 | 476,344 |
| GOV_10A_EXP | 16,871,126 | 1,282,233 | 21,429,240 | 13,722,462 |
| **Total** | **19,604,975** | **1,350,017** | **22,816,672** | **14,199,001** |

- The TSVs expanded to 259,311,913 bytes and 49,137,591 cells. In addition to flagged gaps there were 12,121,918 plain missing cells. There were 571,393 flagged numeric cells.
- All six numeric totals matched the advertised observation counts. All **3,388** prototype coordinates were present, with zero differing values or flags and no duplicate matches. This verifies the overlap. It does not certify every coordinate in the six files.
- The [official bulk facility](https://ec.europa.eu/eurostat/web/user-guides/data-browser/download-data/bulk-download) offers compressed TSV, SDMX-CSV and SDMX 2.1. The main XML catalogue had bulk TSV links for all 7,752 distinct tree products. The largest main product, AVIA_TF_ACA, advertised 492,323,208 observations. Its bulk link returned a **233,214,978-byte response length** in a HEAD check. I did not download that file.
- A numeric count alone cannot show successful loading. In particular, a loader that dropped every flagged gap in GOV_10A_EXP could still match its advertised count. Keep the original marker and each flag string, including combined codes. Explicit missing, suppressed, absent coordinates, out-of-scope requests and numeric zero must remain distinguishable. Use SDMX structures and an attribute-preserving format wherever TSV cannot represent required detail.

## 3. Backfill waves

The 7,771 main products report 6,996,632,304 observations, with overlaps. The 11 special-family products have no comparable counts in this inventory. Their size is **unknown**. These cohorts are disjoint and measured on 31 December. The thresholds order work by size, not Eurostat’s extraction-cost rules.

| Wave | Products | Advertised numeric observations | Purpose |
| --- | ---: | ---: | --- |
| A · Six complete pilot products | 6 | 22,816,672 | Prove capture, publication, arbitrary series access and the existing comparisons together. |
| B · Remaining up to 100k | 5,575 | 95,932,073 | Get broad coverage with limited initial production storage. |
| C · Over 100k through 500k | 1,093 | 250,516,415 | Reach 6,674 main products including A and B. |
| D · Over 500k through 5m | 843 | 1,366,177,426 | Exercise heavier loads and analytical reads. |
| E · Remaining over 5m | 254 | 5,261,189,718 | Require demonstrated large-file recovery, capacity and query performance. |
| F · Comext/PRODCOM | 11 | Unknown | Investigate alongside A. Build a separate partition plan and rights review. |

One large pilot is already in A. Overall, 255 products carry 75.5% of the main observation count. **Rehearse a largest-class product early**, before committing to a storage design. Inventory and schedule all waves from the outset. Reserve progress for large products and age the backlog so small jobs never starve them. For the 19 main products outside the tree, verify the official endpoint and lifecycle individually.

[Comext](https://ec.europa.eu/eurostat/web/user-guides/data-browser/api-data-access/api-getting-started/comext-database) restricts unfiltered full pulls, with exceptions for PRODCOM. Prefer documented trade files with classification and period metadata. Where needed, define disjoint, bounded source partitions. Retain the expected partition set, ranges and version evidence. Never publish a partial partition set as a full product. An unavailable or incompatible partition remains a visible hold.

## 4. Two durable queues and a recoverable handoff

| Responsibility | Proposed owner and state | Invariant |
| --- | --- | --- |
| Discovery | Raw scheduler, product registry and desired revision | Each catalogue scan records what should exist, even if a download is already running. |
| Acquisition | Extraction kit HTTP queue, attempts, objects and capture receipts | One stable fetch key per resource or partition. Lease fencing prevents stale owners accepting a result. |
| Assembly | Raw manifest builder | Every required piece and metadata dependency is attributable to a consistent source revision. |
| Production loading | Loader work table in the ETL control plane or approved domain namespace | Unique work per raw manifest, transform version and target. Local retries do not refetch Eurostat. |
| Serving | Production publication and read models | An active product points only to a complete, audited generation. Other releases stay available by ID. |

1. **Discover and enqueue.** Compare data, structure, footnote, codelist and relevant dependency changes. Store desired revision separately from last captured, last verified and last published revisions. The HTTP queue’s refresh mode leaves running claims alone. Recheck desired revision after every completion and periodically reconcile. A revision arriving mid-download must still be captured. Keep manual holds explicit.
2. **Capture original bytes first.** Key work by endpoint family, agency, code, format and partition. Retain request descriptor, response metadata, clock, byte count and hash. Stream large files to a bounded spool or multipart object store while hashing. Verify object version and checksum, then commit the locator and required completion marker under the lease. Never buffer the whole decompressed body or invoke an upstream call inside a database transaction. A crash before metadata commit leaves an unreferenced object to reconcile.
3. **Seal the manifest.** Track accepted bytes separately from load readiness. Capture linked structure, codelists, available attributes and any referenced file versions. Validate gzip integrity, format, axes, periods, expected parts and binding to metadata. Detect a source change during a multi-file download. Replan mixed revisions. Keep original bytes for later replay even when an unsupported parser or changed structure blocks loading. Semantic validation may happen in the loader. Expensive or non-reproducible intermediate output belongs in raw.
4. **Bridge databases without a distributed commit.** A production-side poller reads ready manifests with read-only raw access. Start with a periodic scan of outstanding work and reconciliation against durable production receipts. Use idempotent insert and a uniqueness constraint on the load key. Never advance solely by largest sequence ID or timestamp. Out-of-order commits can hide earlier work. A notification can accelerate polling, but the manifest remains replayable. API credentials never write to raw.
5. **Load, gate and activate.** Stream verified artifacts into an invisible candidate with resumable chunks, count and digest each chunk and rebuild required indexes. Reject duplicate or conflicting source coordinates from serving while retaining their occurrences in raw. Compare against an independent parser or independent source control totals. Use a short product lock and gated transaction to verify the candidate is still eligible, advance its active pointer and write the receipt. A late old job cannot overwrite a newer active revision. After an uncertain commit check the receipt before retrying.
6. **Serve and reconcile.** A publication maps each product to one immutable generation and the compatible catalogue. Readers pin that map across pages and related comparisons. A stalled refresh keeps the prior verified product, with explicit dates and a stale status. Resolve deletions, withdrawn rights and corrected source records through reviewed history and retirement policy. Rollback switches to a previous eligible manifest without truncation.

**Queue choices.** PostgreSQL work tables plus the existing kit are enough initially. Use independent worker pools for capture and loading. A single global upstream permit covers the source. Start with one loader, then increase local parallelism across unrelated products as capacity permits. Redis/BullMQ or a broker would add delivery coordination, deduplication and recovery responsibilities. Add one only for measured fan-out or latency needs, with a durable outbox and the same receipts. Do not have a database trigger call Eurostat.

### Minimum work records

Use the shared queue and ETL columns for leases, attempts, priority, retry time, error category and run IDs. Add only Eurostat-specific state. Names are proposals.

| Record | Key and state |
| --- | --- |
| Raw product target | Family, agency, product and partition plan. Track desired generation, captured generation and reason for a refresh. |
| Raw request | Stable resource key plus versioned request descriptor. Pending, leased, deferred, accepted or held. A deferred upstream job retains its original request and status key. |
| Raw manifest and members | Product, generation, ordered parts, metadata dependencies, verified object versions, hashes, sizes and capture times. A ready manifest is immutable. |
| Load work and chunk receipts | Manifest ID, transform version and target. Record completed ranges, row counts, content digests and checkpoints so a restart only replays unverified chunks. |
| Product release and active publication | Product generation, manifest and transform references, policy, verification results and prior release. An inactive candidate never appears in API results. |
| Reconciliation | Desired versus captured, ready versus loaded and loaded versus published. Alert separately on each increasing backlog. |

A loader crash leaves raw intact. Replaying a manifest with the same transform must produce the same release or identify a conflict. A corrected transform creates a new candidate against the same captured bytes. A periodic scan also catches a changed dependency when the data file itself is identical.

## 5. Production storage options

| Option | Best use | Trade-off and decision |
| --- | --- | --- |
| PostgreSQL, one row per cell | Reference implementation and small products | Straightforward SQL and validation. Per-row indexes, repeated dimensions, WAL and replica costs make it a risky universal default. Benchmark as the baseline. |
| **PostgreSQL, series with bounded period blocks** | Exact series, historical lookups, MCP pagination and small comparisons | Recommended first candidate. Dictionary-code the dimensions per structure version. Group values, missing states and flags by period in immutable typed blocks. Measure short-series and cross-section performance before scaling. |
| PostgreSQL plus **ClickHouse projection** | Broad slices, distributions and aggregations | Benchmark during the same rehearsal. Add where the production-shaped measurements justify it. Build by generation from production. Keep one stable API and isolate query budgets. |
| Versioned production columnar files with SQL reader | Alternative if PostgreSQL capacity or refresh costs fail | Production would own a complete, validated Parquet-style snapshot, distinct from raw, with PostgreSQL metadata. Requires a platform decision on production ownership, backup, access and reader isolation before adoption. |

**Storage contract.** A stable observation is identified by its product, structure, full ordered dimension/value pairs and source period. Keep publication membership separately. Preserve exact decimal representations, source period codes, frequency, qualifiers and source links. A series index maps exact pins to candidate series. Store positions for missing values using validity and flag encodings rather than duplicating large numbers of empty facts. Never use a value or its hash as the observation identity. Content hashes are useful for deduplicating storage of unchanged blocks across revisions.

**Sizing scenarios, not allocations.** The main numeric count at 32, 64 or 128 effective bytes per observation would occupy approximately 224, 448 or 896 GB for one copy, respectively. These scenarios exclude Comext and any overhead not already included in the unit cost. Measure indexed production bytes, flagged gaps, partition metadata, simultaneous candidates, retained history, replicas, backups, temporary disk, object versions and WAL separately. Budget recovery throughput as well as storage. The six-file sample is too narrow for a reliable whole-corpus compression forecast.

## 6. MCP and API design

MCP and GraphQL should call shared **read-only Eurostat use cases** with a production snapshot. Serve the full approved series behind every published product. The public explorer still defaults to the current reviewed recipes. Browser selection, autocomplete, SSR, chart hover and ordinary MCP reads never open a connection to Eurostat.

| Proposed MCP tool | Purpose |
| --- | --- |
| `search_eurostat_datasets` | Same catalogue and relevance policy as the client. Include coverage, publication status and source-only results. |
| `describe_eurostat_dataset` | Return ordered axes, frequency and temporal coverage, source definitions, units, supported operations and revision. |
| `list_eurostat_dimension_values` | Search and page codes with labels, narrowed by existing pins. Indicate actual joint availability separately from individual membership. |
| `get_eurostat_series` | Exact dimension pins, periods, selected varying axes, result size limit and pinned continuation. Values, flags, gaps, publication, source and citation link. |
| `compare_eurostat_series` | Compare compatible filtered series with explicit units and periods. Decline ambiguous or invalid aggregations, including summing a published total together with its components. |
| Later · `request_eurostat_export` and `get_eurostat_job` | Optional asynchronous **local** export for large authorized reads. Separate authorization and quotas. No general upstream proxy. |

**Example.** A question about Austria’s 2019 public balance resolves GOV_10DD_EDPT1 with annual frequency, PC_GDP, S13, B9, AT and 2019. A question about an arbitrary sector or period uses the same product and validated dimension codes. If the measure or unit is ambiguous, offer matching choices. The MCP client can request countries as a varying axis. It should never silently substitute the national series or fill all unspecified axes with TOTAL.

**Guardrails.** Validate a dynamic list of dimension pins against the bound structure. The main metabase alone lists 79 products with eight non-time dimensions. Do not copy the INS seven-slot limit. Support monthly, quarterly, annual and other source periods without lossy normalization. Start with a proposed 200-row default, 1,000-row maximum and a serialized byte limit, for example 256 KiB. Enforce estimated scan, memory, time and concurrency limits independently. Return a pinned keyset cursor with every partial response. Overflow returns a refinement suggestion or export option, never silent truncation. Validate cursor signature, filters, authorization and release on every page.

**Availability contract.** Distinguish published, stale, queued, loading, held, unavailable, outside approved scope, invalid selection and a valid empty result. Never present an unloaded product as zero observations. On a cold product, return status and source. If demand prioritization is needed, use an authenticated, deduplicated request recorded in the application-owned database. A scheduler may consume that request under existing policy. A read tool should never become an unbounded write or upstream extraction mechanism.

## 7. Rates, reliability and release conditions

- **Discover changes twice daily.** Check after the [Eurostat publication windows](https://ec.europa.eu/eurostat/web/user-guides/data-browser/api-data-access/api-getting-started/catalogue-api) using Europe/Brussels, with jitter and catch-up. Use full inventories to find additions and changes. Reuse unchanged products and dependencies. A hash can confirm unchanged content after a fetch. Periodically recheck stable products to catch missed metadata signals. Coalesce repeated scheduled work. Keep distinct captured revisions.
- **Rebudget from evidence.** The original 40-attempt cap with 21 routine calls leaves 19 attempts per day. At that rate 7,771 main files alone would require 409 days, before retries, structures and revisions. It cannot be the full-mirror plan. Nine metadata reads daily can remain an initial baseline. Replace the scheduled chart calls with changed-product capture once full-product parity is proven. From the 31 December listing, 2,662 main products had a latest structure or data timestamp in the preceding 30 calendar days, including 649 with that timestamp on 10 December. This is a snapshot of distinct products, not a change log or request forecast.
- **Budget by capacity.** At 250 or 500 successful *backfill* files per day after servicing changes, the main inventory alone takes at least 32 or 16 days respectively. These are arithmetic scenarios, not permitted rates, commitments or upper bounds. Track throughput by files, bytes, decoded cells and load time. Reserve capacity for high-value updates, retries and slow backfill. Do not set a completion date until a multi-window pilot demonstrates positive net drain.
- **Respect upstream rules.** The [fair-use guidance](https://ec.europa.eu/eurostat/web/user-guides/data-browser/api-data-access/api-detailed-guidelines/asynchronous-api) recommends serial requests and bulk where available. Budget over daily, seven-day and 30-day windows. Honor Retry-After, back off with jitter, pause on throttling and avoid fresh launches during a cooldown. The uncached SDMX thresholds concern potential cells. They do not determine the size or availability of a published file. For fallback calls distinguish an extraction-too-large error, a [Statistics deferred warning](https://ec.europa.eu/eurostat/web/user-guides/data-browser/api-data-access/api-detailed-guidelines/api-statistics) and a keyed SDMX asynchronous job.
- **Protect capacity.** Bound transfer, decompression, disk, parsing and staging separately. Pause backfill when verified raw backlog, storage headroom, database replication lag or WAL growth breaches the agreed budget. Stop poison payloads in review after bounded retries. Observe oldest waiting work, attempt counts, source revisions behind, raw-to-published lag, rejected or incomplete products, MCP latency, response size and stale reads.
- **Control reuse.** Check [Eurostat reuse conditions](https://ec.europa.eu/eurostat/help/copyright-notice) per source, country, intended use and output. Provider and country exceptions require review. Apply rights and privacy policy to data retrieval, publication, API/MCP, exports and caches. Preserve attribution, modification disclosures and source links. Do not infer publication rights solely from a successful download.

## 8. First implementation and decisions

**Build one vertical slice on disposable infrastructure.** Establish the catalogue and register all inventory candidates. Reacquire the six whole pilot products through the real worker. Rehearse a largest-class product, a monthly or daily product, a real revision and a separate Comext partition sample. Keep the two comparison paths as independent controls. Do not require a finished data model before preserving authorized originals.

| Gate | Evidence before expansion |
| --- | --- |
| Custody and correctness | Replay without upstream access. Reconcile all coordinates, periods, flags, missing states, duplicate groups, part digests and raw-to-production counts. Preserve actual revisions with old and current reads. |
| Reliability | Simulate lost lease, worker crash, update during fetch, malformed file, out-of-order commit, repeated manifest, mid-load interruption and uncertain activation. No missed work or partial exposure. |
| Capacity | Compare packed PostgreSQL, simple rows and a ClickHouse candidate on representative data. Record bytes per series and observation, index sizes, wall time, WAL, peak memory, restore cost and p95 for narrow, cross-country and wide reads. Require at least one tested recovery path and explicit operating headroom. |
| MCP | Demonstrate a non-chart query, multi-axis disambiguation, a flagged missing result, a paged read while a new revision publishes and a rights-restricted result. Proposed target of p95 under 1 second for a bounded warm series read, measured at agreed concurrency. |
| Rollout | Approve rights, capacity, retention, workers, freshness targets and rollback. Enable catalogue, then staged product coverage. Display loaded versus eligible products, row-weighted coverage for main products, and Comext coverage separately. Maintain a ledger for every held product and partition. |

**Implementation anchors reviewed.** Local scraper reference `2233f0a76` and server reference `b84d19f4`. No running cluster capacity or live release has been verified.

- Use the repository's extraction standard as documented locally in `docs/project/decisions/20261106-extraction-is-good-enough-when-raw-payloads-are-kept.md` and the platform contracts. Register source documents, original archives and member lineage, migration ranges, sync policy, retention classes and monitoring owner.
- In the scraper reuse `src/extraction-kit/queue/http.ts` and `queue/core.ts`. In `capture/process-fetch-result.ts`, prefer the transactional `completionMarker` over the best-effort `successLedger` for the acceptance record. The ordinary bounded reader still gathers a Buffer. Adapt or extend the shared verified file path in `object-storage/owned-file.ts` for direct HTTP after review. Its current input is CDP-specific.
- Implement domain loading in `src/sources/eurostat/prod/`. Reuse `src/sources/unified/promote.ts` with transactional success receipts and commit verification for the final switch. Keep large chunk writes outside that short transaction. Manifest polling is a proposed Eurostat decision. The shared trigger model is still open in `docs/platform/loading/architecture.md`.
- In the server use a separate `src/modules/eurostat/` and shared read contracts. INS `shell/mcp/series.ts` demonstrates publication pinning. INS `shell/dataset-requests/repo.ts` records user requests, not extraction jobs. The companies ClickHouse reader shows isolated, bounded production access.
- Preserve the catalogue, ranking, search and release checks in the [go-live plan](launch-plan.md). The existing browser prototype remains independent of this design.

**Decision now.** Approve the queue and replay architecture for a disposable rehearsal, make the full eligible corpus the coverage target, and defer database sizing and scheduling to the measured capacity gate. Full MCP coverage may be phased, but it should only be claimed when every eligible product has passed both publication and API checks.
