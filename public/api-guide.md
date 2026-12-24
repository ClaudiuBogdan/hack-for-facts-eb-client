# API and URL Navigation Guide for AI Agents

Base URL: https://transparenta.eu

This guide documents how to access major resources and parameters programmatically or via URL patterns. It complements the machine‑readable JSON parameter files under `/ai/` and is referenced by `llms.txt`.

## MCP and API discovery

- [Connect to Transparenta MCP](https://transparenta.eu/connect/mcp) using the public Streamable HTTP endpoint `https://transparenta.eu/mcp`. Run the MCP initialization and `tools/list` steps in your client to get the supported tool schemas.
- [API catalog](https://transparenta.eu/.well-known/api-catalog) links the MCP server card, the public GraphQL endpoint, and the sitemap API schema.
- [Public discovery API schema](https://transparenta.eu/ai/openapi.json) documents the sitemap and readiness endpoints. Public GraphQL queries use `POST https://api.transparenta.eu/api/v1/graphql` with a JSON `query` and optional `variables`.

## Entities

For [municipal comparisons](https://transparenta.eu/.well-known/agent-skills/compare-municipal-spending/SKILL.md), keep the complete `get_budget_entity_snapshot` link. The [city hall alone](https://transparenta.eu/entities/4267117?year=2024&report_type=DETAILED) and [the principal creditor including funded institutions](https://transparenta.eu/entities/4267117?year=2024&report_type=PRINCIPAL_AGGREGATED) can have very different spending figures. Cite the reporting period, scope and unit together. The publisher link leads to the Ministry of Finance reports portal.

Open `/entities/{cui}` for a public institution. The [entity parameter schema](https://transparenta.eu/ai/entities-parameters.json) gives the supported year range and all accepted filters.

- Use `period=YEAR`, `period=QUARTER&quarter=Q1` or `period=MONTH&month=03` with the selected `year`.
- The default budget view is `main-info`. Other views include `contracts`, `commitments`, `ins`, `public-enterprises`, `pnrr` and `profile`.
- Use `normalization=total` or `normalization=per_capita` with `currency=RON`, `EUR` or `USD`. Legacy `percent_gdp` links redirect to `total` and keep the selected currency.
- Markdown covers the budget view. For `?view=contracts`, a request with `Accept: text/markdown` returns HTML. The explicit `.md?view=contracts` address returns 404.
- Compare the [2024 budget in HTML](https://transparenta.eu/entities/4267117?year=2024) with [its Markdown tables](https://transparenta.eu/entities/4267117.md?year=2024). Check the period and any partial-year label.

## Parliamentary records

Follow a [bill](https://transparenta.eu/parlament/proiecte/21971) to its [votes](https://transparenta.eu/parlament/proiecte/21971/voturi), then follow the chamber and vote ID in the [record link](https://transparenta.eu/parlament/voturi/camera/cdep%3A37078). These are HTML pages. Read the subject before treating a vote as the final decision.

## Public institutions

`/public-institutions` ranks institutions by expenses or income. The URL can specify a reporting period, a measure, filters, and the sort order. [Parameter schema](https://transparenta.eu/ai/entities-analytics-parameters.json)

- `get_institutions_ranking` reads the displayed selection, reporting coverage, and up to 25 rows from the first public page. It marks a result as truncated when more rows are on screen. Each returned row includes a link to the institution's budget page.
- `set_institutions_view` changes the side, year, total or per-inhabitant measure, report type, or sort order. It returns the new address and opens the first page.

The institution link carries the year and measure where the budget page supports them. That page shows the institution's budget on its own reporting basis. Use `/public-institutions?view=line-items` to open the breakdown.

## Budget Explorer
- Without an explorer option, `/budget-explorer` redirects to `/national-budget`. A valid `year` becomes `an`, and the redirect drops `accountCategory`. For example, `/budget-explorer?year=2024` goes to `/national-budget?an=2024`.
- To open the explorer, include at least one of `view`, `primary`, `depth`, `transferFilter`, `search`, `filter`, `treemapPrimary` or `treemapPath`.
- Purpose: Explore budget composition across categories and years
- Parameters:
  - `view` (`overview` | `treemap` | `sankey` | `list`)
  - `primary` (`fn` | `ec`), `depth` (`chapter` | `subchapter` | `paragraph`)
  - `filter` (object): includes `report_period`, `account_category`, `normalization`, `report_type`
- Parameter schema: https://transparenta.eu/ai/budget-explorer-parameters.json
- Example: `/budget-explorer?view=treemap&primary=fn`

## Legislation
- Pages: the hub `/legislation` (the main codes first, with the date of the text held for each), the finder `/legislation/search`, the changes `/legislation/changes` (what changed in which act, by which act, and when it applies; upcoming changes first) and the counts `/legislation/analytics`. All answer in HTML.
- Finder: `/legislation/search`
  - `q`: a citation (`Legea 98/2016`), a name (`Codul civil`) or words from the text
  - `stare` (one status: `in-vigoare` | `modificat` | `abrogat-partial` | `abrogat` | `suspendat` | `iesit-din-vigoare` | `necunoscut`) or `historical=true` (every status); with neither, repealed and out-of-force acts are left out
  - `tip` (act types, comma-joined), `an` (`2015`, `2015-2020`, `2015-`, `-2010`), `domeniu`, `categorie`, `sanctiuni=true` (the last three from automated summaries)
  - With filters and no `q` the page lists the acts, most cited first; pages after the first are for signed-in visitors.
  - Parameter schema, with every filter's values: https://transparenta.eu/ai/legislation-search-parameters.json
  - The results are read in the browser: use the page's WebMCP tools below, or open the address the tool returns.
- Act: `/legislation/acts/{actId}` (a number of at most ten digits; a missing act is a 404, a zero-padded id redirects)
  - `doc`: one edition of this act (an id that is not this act's is refused, and the default edition is shown); `nod`: a provision path in that edition. A page with `doc` or `nod` is a view of the act and is not indexed; the bare address is.
  - Example: `/legislation/acts/72159` (Legea nr. 98/2016)
  - The head names the act by its citation (an act whose citation has no number, by its type and year; the 16 codes and laws the hub lists, by their everyday name with the citation beside it, the Constitution by its name alone) and describes it from its facts: type, issuer, status, entry into force, the Monitorul Oficial issue. A served subject follows the act's name: always in the title, in the Romanian description (cut at a word if needed), and in the English one when it fits; a listed code shows its everyday name instead. An act that does not apply always says so.
- What the facts mean:
  - The act's status is derived from the links between acts and the Portal's own marks (none when unknown): "in force" means no repeal is known, not that this was checked. When the act page gives a date after which repeals and amendments may be missing, that limit applies to the status, the text and the links: quote it with them. Entry into force, the Monitorul Oficial publication and the edition's date are separate facts.
  - A Portal Legislativ consolidation is unofficial and informative. An edition is dated by its text („Text din …"), never called current: the Portal can list newer consolidations that the site does not hold, and the act page counts them.
  - The summaries („Pe scurt") are generated by AI from the act's text: an explanatory layer, not the law and not legal advice. The law's text is on the page and at legislatie.just.ro.
  - Acts are public, but the site serves no personal numeric code (CNP), and private persons' names appear only as the source prints them in an act. Legislation is not a way to look people up.
- Browser WebMCP tools, registered once the page has loaded where the browser offers `document.modelContext`:
  - on `/legislation/search`: `search_legislation` sets `q` and the filters (filters not given are turned off) and returns the address; `get_legislation_results` reads the answer on screen: the act a citation names, at most 25 rows with matched provisions and their `?doc=&nod=` links, the engine and the totals; `loading` while a question is read, and a filtered list's first page only
  - on `/legislation/acts/{actId}`: `get_legal_act` reads the act, its reported status, its publication, the edition on screen and at most 25 editions, linking on the site only the editions whose text is held here (the others to their Portal page), the count of newer editions without text here, and the API's notices about the text (for example that the Portal lists newer versions than the site holds); `get_act_provision` takes `{"article": "8^1"}` or `{"nod": "1.10"}` and returns the provision's label, the headings above it, a link pinned to the edition and the provision, and at most 2,000 characters of its text as the page renders it, without the Portal's amendment notes. It quotes only the edition the page has rendered for the address (nothing under a refused `doc`), and lists the places, by `nod`, when an article number appears more than once
  - Example inputs: `search_legislation {"q": "Legea 98/2016"}`; `search_legislation {"status": "in-vigoare", "types": ["lege"], "yearFrom": 2015, "yearTo": 2020}`
  - Example task: "On transparenta.eu, find Legea nr. 98/2016, open the edition the site shows, and quote article 2 with a link to that edition." A good answer names the act at `/legislation/acts/72159`, the edition by its kind and the date of its text (and as an unofficial consolidation when it is one), quotes the words the page shows, and links with `doc` and `nod`.

## Procurement

Open `/procurement/analytics` with `dupa=inregistrari` for the records list. Use `tip=directe`, `tip=contracte` or `tip=acorduri` for direct purchases, standalone awards or framework agreements. Set the buyer's fiscal code with `cumparator`, the supplier's with `furnizor`, and the period with `perioada` (a year or a range such as `2024-01..2024-06`). Use `ordine=data` for newest first or `ordine=valoare` for largest first where amounts are listed.

### Browser tools

- `select_procurement_records` changes the visible list and opens page one. Pass `type` as `direct-purchases`, `contract-awards` or `framework-agreements`. Optional inputs are `buyerCui`, `supplierCui`, `year` or the pair `fromMonth` and `toMonth` in YYYY-MM format, and `order` as `value` or `newest`. Omitted filters are cleared. Framework agreements use newest first. The tool returns the new address.
- `get_procurement_records` returns the first public page with up to 25 records, including the scope, period, data cutoff and amount basis. It gives a record URL when available and marks suppliers whose names are withheld. For later pages it returns `later-page-not-returned`.
- `get_procurement_record` reads the visible record on `/procurement/contract-awards/{recordId}` or `/procurement/direct-acquisitions/{id}`. It gives the dates, parties, amount basis and SEAP source when available. It keeps an awarded value, a framework ceiling and a counted, corrected or excluded direct purchase value distinct. Each amount has `isPayment: false`. A consortium's award amount covers the whole contract.
- `get_company_public_money` on `/companies/{cui}` gives the newest records with their kind and record link.

### Example tasks

- “Find the largest direct purchase listed for the institution with CUI 4305857 in 2025 and give its SEAP source.” The list input is `{"type":"direct-purchases","buyerCui":"4305857","year":2025}`. A complete answer opens the record and cites its date, outcome, counted value in lei excluding VAT, and source. Report a withheld supplier as such.
- “Open a linked SEAP contract from the latest public-money records on this company page and explain what the amount measures.” A complete answer cites the record and source, gives the amount and its basis, and distinguishes an award from a ceiling. Payment requires separate evidence.

## Data Formats
- JSON & CSV exports are exposed by the backend API; client links use the same filters encoded in URLs. Use the parameters above and refer to the `/ai/*.json` schema files for valid ranges and enum values.

## Notes
- Year range: see each `parameters.json` for current min/max
- All parameters are optional unless stated; defaults are provided by the UI
- For canonical patterns refer to the metadata in `<head>` and `llms.txt`
