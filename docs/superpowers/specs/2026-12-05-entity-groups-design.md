# Group of public institutions page (design, 5 Dec 2026)

Status: Live since December 2026; its editor has a design of its own (`2026-12-22-group-editor-design.md`). Corrected against the code on 31 December 2026.

A new page in the entities section that shows the combined budget of an arbitrary list of public institutions, named
by their CUIs in the address. Worktree `client-entity-groups`, branch `feat/entity-groups-20261205`.

## Intent

The owner, 5 Dec: "a new page in the entities (public institutions) where we can create an arbitrary group of
institutions, by providing the cui array in the url. We can use it to calculate for example metropolitan areas,
bucharest with sectors, etc. We need a dedicated page for the group [and] reuse when possible ui elements from
entities/:cui page."

## Decisions (owner, 5 Dec, question dialog)

- **Address:** `/entities/group/<CUIs joined by dashes>`, e.g.
  `/entities/group/4204038-4267117-4316422-4340730-4420465-4433953-4505359`. The owner chose this over the app's
  comma-list query form and over repeated keys. Each member is read with `canonicalEntityCui`; the canonical address
  has the CUIs sorted ascending with duplicates dropped; any other spelling redirects to it; one CUI redirects to
  `/entities/$cui`; no valid code at all is a 404. Codes that are no CUI are dropped by the redirect, without a word.
- **Name:** optional `?name=` (plain text, 80 characters at most), shown as the page title above the automatic line
  („Grup de 7 instituții publice"). Without it the title is automatic.
- **Report kind:** one kind for the whole group. Opens on the principal aggregate, with the entity page's switch to
  detailed. A member with no report of the chosen kind stays in the members list, marked as such.
- **Transfers:** (first version: no control, one info marker with a short note.) Today the page has the entity page's transfers line:
  „Exclude transferurile" takes them out of the expenses card and the expense breakdown. Income, balance, members, evolution and
  map keep the whole amounts, and nothing on them says so yet. Later the same day the owner approved, in the client-dev-polish
  session, the form for `/entities/$cui`: two short lines in its info card (a report line with „Arată doar primăria"
  and a transfers line with „Exclude transferurile"); excluding changes the expenses card and the breakdown, never the
  balance or the trend. That session will offer a figures hook taking a CUI list and the two lines as components.
  The group page ships with its note and takes those lines once they are on dev (owner, after the prototype review:
  "Note now, the two lines later"); the prototype's strip variant is superseded.
- **Size:** one client constant, 100 to start.
- **First version:** the budget view only (with the map, see below). The structure leaves room for more views later (owner: "we may decide to
  add custom views if we want to in the future").
- **Search and sharing:** noindex, no sitemap entry, canonical on the normalised address, the site's generic share
  image. No JSON-LD, Markdown twin or agent tools in the first version.
- **Ready-made groups:** none for now.
- **Next step approved:** a prototype on a `/development` page with Bucharest City Hall and its six sectors on real
  dev data. No production code before the owner approves the prototype.
- **Map (owner, on reviewing the prototype):** "I want you to also implement the map, as we have groups in the
  advanced map that we could reuse for this usecase". The page gets the entity page's map section, with the group
  drawn through the advanced map's own group support (`MapGroupSchema`: member SIRUTA codes under one label). Only
  members with a territory on the UAT map appear; the others are named in one line under it.
- **Map form (owner, on seeing the map):** "Own values + group outline": every locality coloured by its own value,
  neighbours included, with the group's outline on top, in every measure. The map never shows a group total, so it
  cannot disagree with the page (as one unit, Bucharest showed 13.39 bn against the page's 23.61 bn: the City Hall,
  SIRUTA 179132, has no shape on the UAT map). Needs the shared change below.
- **Prototype approved (owner, same dialog):** "Approve, write the plan". Covered: members above the chart (first
  eight, then „Arată toate"), the report-kind pill, the combined population from the API's per-inhabitant figure, a
  map only for members with a territory, a click on a locality opening its page. Plan:
  `docs/superpowers/plans/2026-12-05-entity-groups.md`.
- **Loading (owner, same review):** the members' names, then the yearly series (key figures and chart) and the newest whole year
  are read on the server, with the entity page's time limit; breakdown, members' amounts, population and map load in the browser.

Calls made by the implementer, open to correction: an unknown CUI or a company is left out and named in a notice; a
malformed code is dropped by the redirect to the canonical address, with no notice; fewer than two valid members, or
more than the cap, gives a message page and never a partial sum; the members list is ordered by spending; every money
read is built from the confirmed members (the identity read's CUIs), never from the address's list (see "Rules found
in the data").

## What the page shows (budget view)

1. Header: the name (or the automatic title), the member count, the combined population, the period and report-kind
   controls of the entity page.
2. Key figures: income, expenses, balance for the period (`EntityFinancialSummary`).
3. The note on what the sum means, behind a marker.
4. Members: each with its name, population, amount, share and a link to `/entities/$cui`; the first eight, the rest
   behind „Arată toate".
5. Evolution chart and its table (`EntityFinancialTrends`, `EntityFinancialTrendsTable`), then the report-kind and
   per-inhabitant pills.
6. Map: the entity page's map card and its map-kind pills, fitted to the members and with the group's outline.
   It starts (borders, code, figures) 400px before it comes on screen, as on the entity page (owner, 26 December 2026).
7. Breakdown: treemap and grouped lines (`BudgetTreemap`, `ChallengeEntityGroupedLineItems`).
8. Evolution by category (`ChallengeEntityCategoryEvolution`, after it takes a list).

Procurement, commitments, INS, public enterprises, PNRR and contact are reached through each member's own page.

## Data (dev API, checked 5 Dec 2026 with Bucharest City Hall 4267117 and sectors 4505359, 4204038, 4420465, 4316422, 4433953, 4340730)

| Part | Read | Checked |
|---|---|---|
| Identity of the members | `referencePublicEntities(filter: { cui: { in } }, first: 100)` | one read; at most 100 rows whatever `first` says; a company or an unknown CUI is simply absent |
| Key figures and evolution | `executionAnalytics` with `entity_cuis`, one input per series | 10 series in 0.6 s; total, per inhabitant, EUR, real prices, quarter and month all answer |
| Breakdown | `aggregatedLineItems` with `entity_cuis`, `limit: 100000` | 1,679 rows in 0.2 s; rows sum to the series total in every mode above and with `expense_types` |
| Members with amounts | `entityAnalytics` with `entity_cuis` | one read; a member with no report of the chosen kind is not returned, so the list starts from the identity read |
| Reports | `budgetReports` with `entityCui: { in }` | answers for the list |

Not available for a list: `budgetEntitySummary`, `budgetTimeseries`, `budgetCommitmentSummary` and
`budgetCommitmentTimeseries` take one CUI. Commitments for a group need an API change (asked through root when
wanted) or one read per member (50 aliases a request).

## Rules found in the data

- **Always send one report kind.** 2025 expenses of the group: 23.61 bn lei on principal-aggregate reports, 14.38 bn
  on detailed ones, 37.99 bn with no kind sent (the API adds both).
- **The plain sum equals the members' pages.** 2025: income 23.62 bn, expenses 23.61 bn, the same as the seven single
  pages added up.
- **Transfers.** Codes 51.01 and 51.02 hold 1.48 bn of those expenses (City Hall 0.85, sectors 0.63), mostly a city
  hall funding its own institutions (City Hall's 51.01.01, 0.59 bn, equals its own income line 43.09). The data names
  no recipient, so money between two members cannot be isolated. Excluding the codes moves expenses only (the income
  prefixes match nothing here), so a balance computed after the exclusion would rise from +0.01 to +1.49 bn: the
  balance always stays on the full figures.
- **Population is the API's, never a sum of member rows.** Per inhabitant the API divides by the combined territory:
  2,124,150 for this group in 2025 (2,143,578 in 2024; the members' rows add up to twice that); a county council with
  one of its communes uses the county's population; two separate communes use their sum. The page divides the group's
  expenses by its expenses per inhabitant and rounds (`combinedPopulation`); without both, it says no population.
- **The members' amounts are asked in total, in both measures.** Asked per inhabitant, `entityAnalytics` returns only the bodies
  with a population of their own (town halls, county councils): a school or a hospital would read as one without a report, and the
  others would share 100%. The same row carries the amount per inhabitant (checked on 31 December 2026).
- **A parent with its own subordinate.** On the principal aggregate the subordinate has no report and adds nothing; on
  detailed reports both are counted. Whether a parent's transfer line funds that subordinate cannot be read from the
  data.
- **Bad input is silent in the API.** Unknown, company and malformed CUIs are ignored by the totals, so the page
  checks identities itself and says what it left out.
- **Reads use the confirmed members only.** Silent is not harmless: per inhabitant, the API refuses the whole scope
  when one CUI in `entity_cuis` is unknown („Population anchors are unavailable for the complete selected scope",
  checked 5 Dec with `4267117-4505359-999999991`), and it sums a reporting CUI that has no reference row while the page
  calls it left out. So every money read sends the identity read's CUIs, sorted; the server reads the identity first,
  then the key figures for those members, within the same time limit.

## Approaches

- **A new small page composed from the entity page's parts (chosen).** The single-entity component (3,600 lines, also
  `/primarie/$cui`) is tied to one CUI in its SSR placeholders, default report kind, main-creditor inference, map and
  connected views. Leaving it alone keeps `/entities/$cui` exactly as it is.
- **A CUI list on the existing component.** Reuses everything, but every single-CUI assumption above would need a
  branch, on the page the brief says must not change.
- **Send groups to `/public-institutions` with an `entity_cuis` filter.** That page already sums a selection, but it is
  a filter page with a ranking, not an institution-style page with an evolution chart and members.

## Shared changes expected at implementation (root is told before each)

- A new route file under `src/routes/` and its entry in the generated route tree.
- `ChallengeEntityCategoryEvolution` and the budget-line analytics take one `entityCui` and already send
  `entity_cuis: [cui]`: accept a list, single-entity behaviour unchanged.
- The figures hook and the two transfers lines from client-dev-polish, reused as they are, when they are on dev.
- The reads keep passing the query's abort signal in production (root, 5 Dec); only the prototype drops it.
- Map outline: an optional `outlineGroupWorkspaceId` on `MapAnalyticsWorkspace` and `MapAnalyticsPublicPreviewCard`,
  read only where the workspace picks whose outline to draw; no change when absent. Root agreed (5 Dec): made on this
  branch after client-maps-editor's workspace fixes are on dev, its diff shown to that session before the pre-push.

## Left to the builder

Component layout, the group header's exact form (it follows the entity header decision of 29 Nov: whole name, large
title, one-line bar on scroll), loading, empty and error states, tests, Lingui texts in both catalogues.
