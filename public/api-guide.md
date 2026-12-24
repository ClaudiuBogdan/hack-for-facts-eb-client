# Address and API guide for AI agents

Base URL: https://transparenta.eu

The addresses of the main pages, their parameters and what the figures mean. Parameters are optional unless stated. The [parameter index](https://transparenta.eu/ai/index.json) lists the JSON files with the accepted names and values. "Read in the browser" marks data that the server's answer does not hold.

## MCP and API discovery

- [Connect to Transparenta MCP](https://transparenta.eu/connect/mcp) using the public Streamable HTTP endpoint `https://transparenta.eu/mcp`. Run the MCP initialization and `tools/list` steps in your client to get the supported tool schemas.
- [API catalog](https://transparenta.eu/.well-known/api-catalog) links the MCP server card, the public GraphQL endpoint, and the sitemap API schema.
- [Public discovery API schema](https://transparenta.eu/ai/openapi.json) documents the sitemap and readiness endpoints.
- Public GraphQL queries use `POST https://api.transparenta.eu/api/v1/graphql` with a JSON `query` and optional `variables`, for example `{"query":"{ entity(cui: \"4267117\") { organization { name } } }"}`. The endpoint refuses schema introspection. For tools that describe their inputs, use MCP.

## Entities

Open `/entities/{cui}` for a public institution. The [entity parameter schema](https://transparenta.eu/ai/entities-parameters.json) gives the supported year range and all accepted filters.

- Use `period=YEAR`, `period=QUARTER&quarter=Q1` or `period=MONTH&month=03` with the selected `year`.
- The default budget view is `main-info`. Other views include `contracts`, `commitments`, `ins`, `public-enterprises`, `pnrr` and `profile`.
- Use `normalization=total` or `normalization=per_capita` with `currency=RON`, `EUR` or `USD`. Legacy `percent_gdp` links redirect to `total` and keep the selected currency.
- Markdown covers the budget view. For `?view=contracts`, a request with `Accept: text/markdown` returns HTML. The explicit `.md?view=contracts` address returns 404.
- The contracts of `?view=contracts` are read in the browser. For an institution's purchases, open the [procurement list](#procurement) with its code in `cumparator`.
- Compare the [2024 budget in HTML](https://transparenta.eu/entities/4267117?year=2024) with [its Markdown tables](https://transparenta.eu/entities/4267117.md?year=2024). Check the period and any partial-year label.

For [municipal comparisons](https://transparenta.eu/.well-known/agent-skills/compare-municipal-spending/SKILL.md), keep the complete `get_budget_entity_snapshot` link. The [city hall alone](https://transparenta.eu/entities/4267117?year=2024&report_type=DETAILED) and [the principal creditor including funded institutions](https://transparenta.eu/entities/4267117?year=2024&report_type=PRINCIPAL_AGGREGATED) can have very different spending figures. Cite the reporting period, scope and unit together. The publisher link leads to the Ministry of Finance reports portal.

## Public institutions

`/public-institutions` ranks institutions by expenses or income, each linked to its budget page. That page shows the institution's budget on its own reporting basis. The address can give a reporting period, a measure, filters, and the sort order. [Parameter schema](https://transparenta.eu/ai/entities-analytics-parameters.json)

## Budget Explorer

- Without an explorer option, `/budget-explorer` redirects to `/national-budget`. A valid `year` becomes `an`, and the redirect drops `accountCategory`. For example, `/budget-explorer?year=2024` goes to `/national-budget?an=2024`.
- To open the explorer, include at least one of `view`, `primary`, `depth`, `transferFilter`, `search`, `filter`, `treemapPrimary` or `treemapPath`. For example, `/budget-explorer?view=treemap&primary=fn`.
- `view` (`overview` | `treemap` | `sankey` | `list`)
- `primary` (`fn` | `ec`), `depth` (`chapter` | `subchapter` | `paragraph`)
- `filter` (object): includes `report_period`, `account_category`, `normalization`, `report_type`
- [Parameter schema](https://transparenta.eu/ai/budget-explorer-parameters.json)
- The explorer's figures are read in the browser. `/national-budget` has its figures in the server's answer.

## Budget codes

- `/classifications/functional` and `/classifications/economic` list the codes of public budgets: the [functional ones](https://transparenta.eu/classifications/functional) say where revenue comes from and what spending is for, the [economic ones](https://transparenta.eu/classifications/economic) what the money is spent on.
- One code is `/classifications/functional/{code}` or `/classifications/economic/{code}`, with its name and its subcategories: for example [65, Education](https://transparenta.eu/classifications/functional/65) and [10, Personnel expenses](https://transparenta.eu/classifications/economic/10).

## Procurement

Open `/procurement/analytics` with `dupa=inregistrari` for the records list. The server's answer holds the first 25 records. An award or a direct purchase links to its own page.

- `tip`: `directe` for direct purchases, `contracte` for standalone awards, `acorduri` for framework agreements
- `cumparator`: the buyer's fiscal code; `furnizor`: the supplier's
- `perioada`: a year or a range such as `2024-01..2024-06`. Without it the list covers the last 12 months with data.
- `ordine`: `data` for newest first, `valoare` for largest first where amounts are listed
- Example: the [largest direct purchases of one institution in 2025](https://transparenta.eu/procurement/analytics?dupa=inregistrari&tip=directe&cumparator=4305857&perioada=2025&ordine=valoare)

A single record is `/procurement/contract-awards/{recordId}` or `/procurement/direct-acquisitions/{id}`, with its dates, parties, amounts and SEAP source when available.

What the amounts mean:

- An awarded value, a framework ceiling and a direct purchase value are different things. A ceiling is the most that may be spent.
- None of them proves a payment. Payment requires separate evidence.
- The award of a consortium covers the whole contract, not one member's part.
- Direct purchase values are in lei, excluding VAT.
- Report a supplier whose name is withheld as withheld.

## Legislation

- Pages: the hub `/legislation` (the main codes first), the finder `/legislation/search`, the changes `/legislation/changes` (what changed in which act, by which act, and when it applies) and the counts `/legislation/analytics`. The rows of the finder and of the changes are read in the browser.
- Finder: `/legislation/search`
  - `q`: a citation (`Legea 98/2016`), a name (`Codul civil`) or words from the text
  - `stare` (one status: `in-vigoare` | `modificat` | `abrogat-partial` | `abrogat` | `suspendat` | `iesit-din-vigoare` | `necunoscut`) or `historical=true` (every status); with neither, repealed and out-of-force acts are left out
  - `tip` (act types, comma-joined), `an` (`2015`, `2015-2020`, `2015-`, `-2010`), `domeniu`, `categorie`, `sanctiuni=true` (the last three from automated summaries)
  - With filters and no `q` the page lists the acts, most cited first; pages after the first are for signed-in visitors.
  - [Parameter schema](https://transparenta.eu/ai/legislation-search-parameters.json), with every filter's values
- Act: `/legislation/acts/{actId}`, for example `/legislation/acts/72159` (Legea nr. 98/2016)
  - The server's answer holds, where known, the act's type, issuer, status, entry into force, Monitorul Oficial issue, the dates of its text versions, the number of links to other acts, and an AI summary. The articles are read in the browser. Without one, follow the page's link to the act at the Portal Legislativ (legislatie.just.ro).
  - `doc`: one edition of this act (an id that is not this act's is refused, and the default edition is shown); `nod`: a provision path in that edition. A page with `doc` or `nod` is a view of the act and is not indexed; the bare address is.
- What the facts mean:
  - The act's status is derived from the links between acts and the Portal's own marks (none when unknown): "in force" means no repeal is known, not that this was checked. When the act page gives a date after which repeals and amendments may be missing, that limit applies to the status, the text and the links: quote it with them. Entry into force, the Monitorul Oficial publication and the edition's date are separate facts.
  - A Portal Legislativ consolidation is unofficial and informative. An edition is dated by its text („Text din …"), never called current: the Portal can list newer consolidations that the site does not hold, and the act page counts them.
  - The summaries („Pe scurt") are generated by AI from the act's text: an explanatory layer, not the law and not legal advice.
  - Acts are public, and an act or its AI summary can name people as the source does. The site serves no personal numeric code (CNP). Legislation is not a way to look people up.

## Parliamentary records

Follow a [bill](https://transparenta.eu/parlament/proiecte/21971) to its [votes](https://transparenta.eu/parlament/proiecte/21971/voturi), then follow the chamber and vote ID in the [record link](https://transparenta.eu/parlament/voturi/camera/cdep%3A37078). These are HTML pages. Read the subject before treating a vote as the final decision.

- Search by number or by words with `q`: [bill 555/2025](https://transparenta.eu/parlament/proiecte?q=555%2F2025) and [its votes](https://transparenta.eu/parlament/voturi?q=555%2F2025). The server's answer holds the first page of results. A bill's own address has the site's number, not the bill's.

## Elections

- A place is `/alegeri/loc/{siruta}`, by its SIRUTA code, for example [Cluj-Napoca](https://transparenta.eu/alegeri/loc/54975). The server's answer gives each ballot's link and, where this is known, who received the most votes in that place, with the day and, for a president, the round. The first of a first round is not yet elected, and the first list of a council need not have a majority.
- A contest is `/alegeri/contest/{contestKey}`, with the votes of everyone who stood, for example [mayor of Cluj-Napoca, 9 June 2024](https://transparenta.eu/alegeri/contest/ro%3Alocal%3A2024%3A2024-06-09%3Amayor%3Auat%3A54975).

## Browser tools

For an agent inside a browser that offers `document.modelContext` (WebMCP). The tools are registered once the page has loaded. They act on the page on screen, and each describes its own inputs and results.

- `/entities/{cui}`: `get_entity_summary`, `get_entity_budget_evolution`, `set_entity_view`, `search_entities`, `open_entity`
- `/companies/{cui}`: `get_company_summary`, `get_company_financials`, `get_company_public_money`, `show_company_payments`
- `/public-institutions`: `get_institutions_ranking`, `set_institutions_view`
- `/procurement/analytics`: `select_procurement_records`, `get_procurement_records`
- `/procurement/contract-awards/{recordId}` and `/procurement/direct-acquisitions/{id}`: `get_procurement_record`
- `/legislation/search`: `search_legislation`, `get_legislation_results`
- `/legislation/acts/{actId}`: `get_legal_act`, `get_act_provision`
