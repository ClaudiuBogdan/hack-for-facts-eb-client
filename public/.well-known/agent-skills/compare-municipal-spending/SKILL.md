---
name: compare-municipal-spending
description: Compare Romanian municipalities' reported spending through Transparenta.eu when the user asks about public budgets and needs sources.
---

# Compare municipal spending

1. Connect your MCP client to [Transparenta.eu](https://transparenta.eu/connect/mcp) at `https://transparenta.eu/mcp`. Use `tools/list` to check the available tools and inputs.
2. Resolve the names and fiscal codes (CUIs) of the municipalities with `search_reference_public_entities`. Confirm that each result is the municipality the user meant before comparing figures.
3. Confirm the scope and the year, and ask when the question leaves one of them out. For the municipality's own execution use `EXECUTION_DETAILED`. For the principal creditor including funded institutions use `EXECUTION_AGG_PRINCIPAL`. Call `get_budget_entity_snapshot` for each year and municipality with that same explicit report type. Example for Bucharest city hall alone, `{"cui":"4267117","year":2024,"reportType":"EXECUTION_DETAILED"}`.
4. Read execution spending from `item.execution.totalExpense`. Keep commitments separate. Check year, report type, main creditor and currency. If `meta.executionRowsRead` exceeds one, the displayed row is a sample. Never present it as a total. A missing row is not zero. Flag incomplete coverage and compare only like periods and scopes.
5. Cite the exact returned `link` for each amount, keeping all query parameters. A year-only link can select a different scope. Include the period, scope and unit beside each figure. Credit `meta.executionSource.publisher` and label its URL as the reports portal. Transparenta.eu is an independent presentation of the data.

## Without MCP

1. Confirm the scope and the year, and ask when the question leaves one of them out.
2. For each municipality read `https://transparenta.eu/entities/{cui}.md?year={year}&report_type=DETAILED` for city hall alone, or `report_type=PRINCIPAL_AGGREGATED` for the total with the institutions it funds. Use the same scope and year for all of them.
3. Check `period`, `currency` and `report_type` in the header of the answer, then take spending from its budget execution table. A missing table is not zero. Flag a partial year.
4. Cite the `url` in the header, with all its parameters, or `evolution_url`, where the header has it, for the evolution table. Credit the Ministry of Finance, named under the sources.

## What the totals cover

- Do not add up the totals of several institutions to say what a town, a county or the state spent: money that one public budget passes to another can be in both, so it would be counted twice. For a town, give its city hall's total and name the scope; the total with the institutions it funds can hold such money twice too. For the state, use the [national budget](https://transparenta.eu/national-budget) page, which leaves these transfers out.
- On an institution's page and in its Markdown, an amount per inhabitant is divided by people with a registered domicile (INS), not by residents. Name that base beside the figure.
