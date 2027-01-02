# Address and API guide for AI agents

Base URL: https://transparenta.eu

The addresses of the main pages, their parameters and what the figures mean. Parameters are optional unless stated. The [parameter index](https://transparenta.eu/ai/index.json) lists the JSON files with the accepted names and values. "Read in the browser" marks data that the server's answer does not hold. A page's own Content-Signal and robots rule come before the general terms in [llms.txt](https://transparenta.eu/llms.txt).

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
- In the header of its Markdown, `url` is the address to cite, with every setting of the figures. Where the header also has `evolution_url`, cite that one for the evolution table.
- Compare the [2024 budget in HTML](https://transparenta.eu/entities/4267117?year=2024) with [its Markdown tables](https://transparenta.eu/entities/4267117.md?year=2024). Check the period and any partial-year label.

For [municipal comparisons](https://transparenta.eu/.well-known/agent-skills/compare-municipal-spending/SKILL.md), keep the complete `get_budget_entity_snapshot` link. The [city hall alone](https://transparenta.eu/entities/4267117?year=2024&report_type=DETAILED) and [the principal creditor including funded institutions](https://transparenta.eu/entities/4267117?year=2024&report_type=PRINCIPAL_AGGREGATED) can have very different spending figures. Cite the reporting period, scope and unit together. The publisher link leads to the Ministry of Finance reports portal.

## Public institutions

`/public-institutions` ranks institutions by expenses or income, each linked to its budget page. That page shows the institution's budget on its own reporting basis. The [map](https://transparenta.eu/map) shows local budgets and is drawn only in a browser. The ranking's address can give a reporting period, a measure, filters, and the sort order. [Parameter schema](https://transparenta.eu/ai/entities-analytics-parameters.json)

- The total of all institutions' expenses is not what the state spent: money that one public budget passes to another (economic titles 51.01 and 51.02) can be in it twice, when it is sent and when it is spent, as it can be in a county's or a category's total. What the state spent is on `/national-budget?an=2024` (the general consolidated budget), another source: never subtract one from the other to find what was counted twice.
- Per inhabitant: by domicile (INS) on `/entities/{cui}`, this ranking and the map; by residents (POP105A) on `/national-budget`. Name the base.

## Budget Explorer

- Without an explorer option, `/budget-explorer` redirects to `/national-budget`. A valid `year` becomes `an`, and the redirect drops `accountCategory`.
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

Open `/procurement/analytics` with `dupa=inregistrari` for the records list. The server's answer holds the first 25 records at most. Later pages need sign-in, so say when you read only the first. If it lists none, open the page in a browser before saying that there are none. A direct purchase links to its own page, and so does an award once its details are available. If the list gives a record no link, say so and cite the filtered list.

- `tip`: `directe` for direct purchases, `contracte` for ordinary contracts and call-offs (orders under a framework agreement), `acorduri` for framework agreements, which are never among the contracts
- `cumparator`: the buyer's fiscal code; `furnizor`: the supplier's
- `perioada`: a year or a range such as `2024-01..2024-06`. Without it the list covers the 12 months up to the last one with enough data. So does a period that lies wholly after that month. Direct purchases are published from 2018; only isolated earlier records can appear. An earlier period is not covered, not zero.
- `valoare`: lei, `1000..5000` or `5000..`, direct purchases only. Add `cumparator` or `judet` (the buyer's county, `CJ`): country-wide the read can fail, which is not zero.
- `ordine`: `data` for newest first, `valoare` for largest first where amounts are listed
- Example: the [largest direct purchases of one institution in 2025](https://transparenta.eu/procurement/analytics?dupa=inregistrari&tip=directe&cumparator=4305857&perioada=2025&ordine=valoare)

A single record is `/procurement/direct-acquisitions/{id}` or `/procurement/contract-awards/{recordId}`, also for a framework agreement, which the list does not link. It opens with its dates, parties, amounts and SEAP source when available. Cite that page for one record, and the filtered list for a total.

What the counts and amounts mean:

- Say from your first sentence what is counted: “90 records of direct purchases”, “80 purchases with a counted value”, “40 supplier groups”. The pages' labels are shorter (“Achiziții”, “Direct purchases”, “Firme”, “Companies”): do not repeat them as the meaning of the number. If the question starts from something the page does not show, correct in the first sentence each of these that applies. It speaks of money paid and the page shows no payment: say so, and name the amount, if one is shown, as the page does (a counted, reported or awarded value, or a ceiling). “The page does not show how much was paid” is not enough: it leaves the payment standing. Say “no payment is shown”. It speaks of a number of firms and the page shows only the number under “Firme”: say that this is a number of supplier groups. A number of firms that the page defines as such stands.
- The number of records is what the list holds for the filters. Some direct purchases in it can be refused, expired, unconfirmed or removed from SEAP (a value range, `valoare`, leaves these out), so it is not a number of purchases made, delivered or paid.
- An amount needs its period, or the date of its record, and what it is: counted, only reported, awarded or a ceiling. A total of direct purchases belongs to the records that carry a counted value. Give their number only when the same answer gives it for those filters. Otherwise say that it is not available: a page of 25 records or a positive price does not show it.
- The number of suppliers beside direct purchases is a number of groups: each disclosed fiscal code once, all undisclosed suppliers together as one, records without a supplier left out. It is not a number of firms. It covers either all listed records or only those with a counted value: when the answer does not say which and it matters, tell the reader that this is not known. Whether the number of records behind the amount is given is a separate matter. Where an answer gives a number of known firms with its own definition, use it as defined. Do not add the numbers of different periods. A list grouped by supplier is another measure.
- A whole answer about direct purchases gives, in its text and where the pages show them: the number of records, and that refused or unconfirmed ones may be among them, unless a value range applies; the counted amount with its period, without VAT; the number of supplier groups, with undisclosed suppliers as one and records without a supplier left out; how many of the listed records you read; the address with its filters; and that none of this proves a payment.
- A missing count is unavailable, not zero. An empty list for a supplier's code does not prove that it sold nothing: an undisclosed supplier matches no code.
- An awarded value, a framework ceiling and a direct purchase value are different things. A ceiling is the most that may be spent. SEAP often does not say whether an awarded value or a ceiling includes VAT: report what the record's page says.
- None of them proves a payment. Payment requires separate evidence.
- A contract won jointly, or one over several lots, is one record. Its award covers the whole contract, not one member's part, and a ranking by firm (`dupa=firma`) credits a joint win to no firm.
- The counted value of direct purchases is in lei, excluding VAT. A reported value that is not counted may have a currency or VAT that is not confirmed: say so, and write no “lei” beside it.
- Report a supplier whose name is withheld as withheld.

## INS statistics

Open `/ins/seturi/{cod}` with an INS Tempo code from the [list of datasets](https://transparenta.eu/ins/seturi), or `/ins/seturi/{cod}.md` for Markdown. A locality's main figures beside its county and the country are at `/ins/teritorii/{siruta}`, for example [Cluj-Napoca](https://transparenta.eu/ins/teritorii/54975).

- Settle three things first: the place (the country, a county or a locality; a county and its municipality can share a name), the year and, for population, residents or people by domicile. Then read the selection table before the figure. Some datasets are listed without figures. Without parameters a dataset opens on one territory, Romania where the dataset has a national figure, and on one category of each dimension, which may not be the total: `CON111B` opens on output, not on GDP.
- `teritoriu`: `cod:RO` for the country, `cod:CJ` for a county or `siruta:54975` for a locality, where the dataset covers it. A place chosen in `clasificari` goes before it.
- `clasificari` and `unitate` hold the categories and the unit chosen on the page. Copy them from its address.
- `frecventa` (`ANNUAL` | `QUARTERLY` | `MONTHLY`), `din` and `pana` (first and last year) set the period. A window outside the years of the chosen series opens the whole series, and one partly outside is cut to them: check the territory and the periods in the answer.
- Examples: [population by domicile in Cluj-Napoca on 1 January 2026](https://transparenta.eu/ins/seturi/POP107D.md?teritoriu=siruta%3A54975&din=2026&pana=2026) and [the registered unemployment rate in Cluj county, month by month](https://transparenta.eu/ins/seturi/SOM103B.md?teritoriu=cod%3ACJ&frecventa=MONTHLY).
- For each figure cite the `url` of the answer that shows it, with its place and years, for Romania too, as in `teritoriu=cod%3ARO&din=2025&pana=2025`. Its `canonical` is the dataset without your selection and can open another figure.
- Name INS as the publisher, with the unit, the period and `source_updated` where the answer has it. INS revises its figures, so a later release can differ.
- [Resident population](https://transparenta.eu/ins/seturi/POP105A.md) counts the people who usually live in Romania. [Population by domicile](https://transparenta.eu/ins/seturi/POP107D.md) counts Romanian citizens with a registered address there, including many who live abroad. INS gives yearly residents only for the country, regions, counties and Bucharest. Other towns and communes have people by domicile, and census residents.

## Legislation

- Pages: the hub `/legislation` (the main codes first), the finder `/legislation/search`, the changes `/legislation/changes` (what changed in which act, by which act and from when, where known) and the counts `/legislation/analytics`. The rows of the finder and of the changes are read in the browser.
- Without a browser the finder lists nothing. Find an act by its citation with the MCP tool `search_legal_acts` or the public GraphQL endpoint, `{"query":"{ legalSearch(q: \"Legea 47/1992\", limit: 5) { acts { act { actId displayCitation issuerSlug status } } caveats } }"}`. Take the act whose citation and issuer are the ones asked for, then open `/legislation/acts/{actId}` for the facts and their limits. If a caveat counts more acts than are listed, ask again with `limit: 25`. In `q` write `OUG 57/2019`, never `Ordonanța de urgență 57/2019` or an issuer, even if a caveat asks for one: that searches by words, without repealed acts. When the caveats say that the citation was not found, the acts listed only match its text: say that the search did not find the act by that citation, which does not prove that it does not exist.
- Finder: `/legislation/search`
  - `q`: a citation (`Legea 98/2016`), a name (`Codul civil`) or words from the text
  - `stare` (one status: `in-vigoare` | `modificat` | `abrogat-partial` | `abrogat` | `suspendat` | `iesit-din-vigoare` | `necunoscut`) or `historical=true` (every status); with neither, repealed and out-of-force acts are left out, unless `q` is exactly one citation with no other filter
  - `tip` (act types, comma-joined), `an` (`2015`, `2015-2020`, `2015-`, `-2010`), `domeniu`, `categorie`, `sanctiuni=true` (the last three from automated summaries)
  - With filters and no `q` the page lists the acts, most cited first; pages after the first are for signed-in visitors.
  - [Parameter schema](https://transparenta.eu/ai/legislation-search-parameters.json), with every filter's values
- Act: `/legislation/acts/{actId}`, for example `/legislation/acts/72159` (Legea nr. 98/2016)
  - The server's answer holds, where known, the act's type, issuer, status, entry into force, Monitorul Oficial issue, the dates of its text versions, the number of links to other acts, and an AI summary. The articles are read in the browser. Without one, follow the page's link to the act at the Portal Legislativ (legislatie.just.ro).
  - `doc`: one edition of this act (an id that is not this act's is refused, and the default edition is shown); `nod`: a provision path in that edition. A page with `doc` or `nod` is a view of the act and is not indexed. The bare address may be: its own robots rule decides.
- What the facts mean:
  - The act's status comes from legal texts, the Portal's own marks or the links between acts, and can be unknown or missing: "in force" means no repeal is known, not that this was checked. When the act page gives a date after which repeals and amendments may be missing, that limit applies to the status, the text and the links: quote it with them. Entry into force, the Monitorul Oficial publication and the edition's date are separate facts.
  - A Portal Legislativ consolidation is unofficial and informative. An edition is dated by its text („Text din …"), never called current: the Portal can list newer consolidations that the site does not hold. The act page can say so, with their number.
  - The summaries („Pe scurt") are generated by AI from the act's text: an explanatory layer, not the law and not legal advice.
  - Acts are public, and an act or its AI summary can name people as the source does. The site serves no personal numeric code (CNP). Legislation is not a way to look people up.

## Parliamentary records

Follow a [bill](https://transparenta.eu/parlament/proiecte/21971) to its [votes](https://transparenta.eu/parlament/proiecte/21971/voturi), then follow the chamber and vote ID in the [record link](https://transparenta.eu/parlament/voturi/camera/cdep%3A37078). Read the subject before treating a vote as the final decision.

- Search by number or by words with `q`: [bill 555/2025](https://transparenta.eu/parlament/proiecte?q=555%2F2025) and [its votes in the Chamber of Deputies](https://transparenta.eu/parlament/voturi?q=555%2F2025); both chambers' are on the bill's page. The server's answer holds the first page of results; without filters, so do `/parlament/grupuri`, `/parlament/comisii`, `/parlament/agenda` and `/parlament/stenograme`. A bill's own address has the site's number, not the bill's.
- A group's members, the names in a vote and a member's activity are read in the browser: an empty list is not “none”. MCP samples a member's activity.

## Courts

A court's page is `/justice/courts/{code}`. Its code is in the links of `/justice/analytics?judet=CJ`.

## Elections

- A place is `/alegeri/loc/{siruta}`, by its SIRUTA code, for example [Cluj-Napoca](https://transparenta.eu/alegeri/loc/54975). The server's answer gives each ballot's link and, where this is known, who received the most votes in that place, with the day and, for a president, the round. The first of a first round is not yet elected, and the first list of a council need not have a majority.
- A contest is `/alegeri/contest/{contestKey}`, with the votes reported for it, where available, for example [mayor of Cluj-Napoca, 9 June 2024](https://transparenta.eu/alegeri/contest/ro%3Alocal%3A2024%3A2024-06-09%3Amayor%3Auat%3A54975).

## Browser tools

For an agent inside a browser that offers `document.modelContext` (WebMCP). The tools are registered once the page has loaded. They act on the page on screen, and each describes its own inputs and results.

- `/entities/{cui}`: `get_entity_summary`, `get_entity_budget_evolution`, `set_entity_view`, `search_entities`, `open_entity`
- `/companies/{cui}`: `get_company_summary`, `get_company_financials`, `get_company_public_money`, `show_company_payments`
- `/public-institutions`: `get_institutions_ranking`, `set_institutions_view`
- `/procurement/analytics`: `select_procurement_records`, `get_procurement_records`
- `/procurement/contract-awards/{recordId}` and `/procurement/direct-acquisitions/{id}`: `get_procurement_record`
- `/legislation/search`: `search_legislation`, `get_legislation_results`
- `/legislation/acts/{actId}`: `get_legal_act` and, where the page offers it, `get_act_provision`
