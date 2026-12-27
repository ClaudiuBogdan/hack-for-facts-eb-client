# Bugetul României pe 2027

This page lets someone who has never read a budget find a topic like „școli”, compare it with a named reference and follow its allocations to the original pages. It also distinguishes a ministry's budget from a spending purpose, and the state budget from consolidated public spending.

## Reading and testing

- Open `/national-budget/2027/proiect?vedere=cine` to follow the threads from institutions to purposes. Switch to `?vedere=ce` to read them in reverse. The two sides describe the same money. The large 507 is rounded to whole billions. The headline, detail views and CSV keep their own precision.
- On a phone, use the two rankings below the diagram. On a keyboard, focus a label and use the arrow keys to explore both sides. Enter opens the breakdown. The server renders the amounts, table and links even if the canvas is unavailable.
- The table follows an explicit `vedere` unless `lista` overrides it. The bare URL preserves the original purpose table. `?lista=rest#tabel` lists the 46 institutions grouped in the diagram.
- Check a wide screen and a laptop. The header, chart and data sections share a centered 80rem column. On shorter screens, the header tightens to leave room for the bottom labels. Only the backgrounds extend beyond the column.
- The four route-local fonts reproduce the original prototype. Keep their [Besley](fonts/Besley-license.txt) and [Sofia Sans](fonts/SofiaSans-license.txt) licenses with the files.
- Try `?linie=d65` and `?linie=i25`. The common amount is 49,193,626,000 lei. The two totals differ. Every row links to the corresponding annex.
- Try `?linie=i35`. Changing the 2026 reference reverses the sign. The forecast published in 2026 is for **2027**. The proposal stays the same.
- Check that the home page and the existing national budget routes fetch no proposal module, catalogue or stylesheet. The proposal has its own lazy route and Tailwind utility sheet. Keep imports, including the snapshot below, inside that boundary. Give any new links to this route both `preload={false}` and `data-no-warmup=""`. The router and the app have separate ways of preloading a link.

## Comparing allocations

- In the table, filter by increases, decreases or a reversal between the two 2026 references. An increase or cut follows the active baseline. The reversal always compares the two 2026 references. The active search and filters travel in the URL.
- Sort by proposed amount, change in lei, percentage or name. For decreases, sorting by change shows the deepest cuts first. A zero denominator has no percentage. The selection summary adds only rows on the selected axis.
- In a detail view, change the baseline or export the institution–purpose rows as CSV. Unpublished amounts, their changes and missing citations stay blank. A positive or negative number is a nominal change.
- The law browser skips the two known IDs of this specific proposal. It still shows enacted editions and forecasts in earlier laws. Do not decide legal status by year alone.

The [21 December page references](api/filing-2027.json) use the SHA-256 of `reper.csv` and 210 keys in the form `cod_ordonator/cod_capitol`. Keep leading zeroes, use an empty component for an aggregate and `/` for the total. `filed` is the integer `proiect_2027_lei` or null for a blank. `url` is `sursa_proiect`. Both downloads distinguish the two proposals from the selected reference. In each detail view, a separate note appears when the 2027 amount changed between 21 and 23 December.

## API data for the proposal

The server and chart use [the API extract](api/api-2027.json) for the 2027 state budget. The page opens from that verified edition with no background totals request. In Sources, the reader can compare the national total and all 55 institution totals with the same edition through `budgetApprovedTotals`. Only this action loads the verifier. It reports agreement, mismatch or unavailability and leaves all displayed amounts unchanged. A catalog change allows one retry against the new snapshot for the same edition. The API's `APPROVED` measure identifies the year column here. The page still describes the 23 December proposal.

Run `node --import tsx scripts/refresh-budget-2027.ts` from the client root to check the extract against the existing API. Use `--write` to refresh it after reviewing a catalog change. The script reads annual state budget credits, converts thousands of lei to lei, and checks all 208 amounts and their source documents against the reviewed edition. The two missing pairs stay blank. A different edition requires a new review. Comparison columns, consolidated figures and source links still come from the frozen files below.

Dev has a separate ID and catalog token for the same annexes. Run `VITE_API_URL=https://dev-api.transparenta.eu node --import tsx scripts/refresh-budget-2027.ts` to verify its source files and amounts against the production extract. Dev cannot overwrite the extract.

## Frozen edition

[Snapshot](api/budget.json) `ro-bs-2027-asumare-20261223-r1` uses the 23 December proposal, SHA-256 `47401a31251fc9c41fc23ba57145c6468d5eab9f8e9da1bb92beba9673230fa4`. Match institution and function codes to `experimental/romania-budget-2027/editions/2026-12-23-asumare/output/reper.csv` in the data repository. The 2026 estimate and consolidated figures come from the original filing and report. The initial 2026 budget and its 2027 forecast remain unchanged. The updated state total follows the annexes, including the lower amount in Annex 3/65/02, title 61, compared with article 40(1).

[Chamber of Deputies, PL-x 825/2026](https://www.cdep.ro/ords/pls/proiecte/upl_pck2015.proiect?nr=825&an=2026) · [Senate, L726](https://www.senat.ro/legis/lista.aspx?nr_cls=L726&an_cls=2026) · [State budget, Annex 1, p. 4](https://www.cdep.ro/proiecte/2026/800/20/5/Anexa%20nr.%201b.pdf#page=4) · [Consolidated budget, report, pp. 16 and 25](https://www.cdep.ro/proiecte/2026/800/20/5/rap125.pdf#page=16) · [Initial 2026 law](https://legislatie.just.ro/Public/DetaliiDocument/308865) · [2026 Finance Ministry XML](https://mfinante.gov.ro/static/10/Mfp/buget2026/xml_BI2026.zip)

The annexes supply nominal annual budget credits, source A. Reconcile each edition column separately across 21 functions, 55 budgets by institution and 133 pairs. Two pairs have no amount in the proposal. Each missing cell and its own link stay blank. A 2026 estimate can still have a 21 December citation when the 2027 proposal amount is absent. Use the supplied PDF pages and XML positions for verification. The data tests check these invariants and recompute the comparisons in lei before rounding.
