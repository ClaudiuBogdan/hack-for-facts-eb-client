---
name: compare-municipal-spending
description: Compare Romanian municipalities' reported spending through Transparenta.eu when the user asks about public budgets and needs sources.
---

# Compare municipal spending

1. Connect your MCP client to [Transparenta.eu](https://transparenta.eu/connect/mcp) at `https://transparenta.eu/mcp`. Use `tools/list` to check the available tools and inputs.
2. Resolve the names and fiscal codes (CUIs) of the municipalities with `search_reference_public_entities`. Confirm that each result is the municipality the user meant before comparing figures.
3. Confirm the scope. For the municipality's own execution use `EXECUTION_DETAILED`. For the principal creditor including funded institutions use `EXECUTION_AGG_PRINCIPAL`. Ask if unclear. Call `get_budget_entity_snapshot` for each year and municipality with that same explicit report type. Example for Bucharest city hall alone, `{"cui":"4267117","year":2024,"reportType":"EXECUTION_DETAILED"}`.
4. Read execution spending from `item.execution.totalExpense`. Keep commitments separate. Check year, report type, main creditor and currency. If `meta.executionRowsRead` exceeds one, the displayed row is a sample. Never present it as a total. A missing row is not zero. Flag incomplete coverage and compare only like periods and scopes.
5. Cite the exact returned `link` for each amount, keeping all query parameters. A year-only link can select a different scope. Include the period, scope and unit beside each figure. Credit `meta.executionSource.publisher` and label its URL as the reports portal. Transparenta.eu is an independent presentation of the data.
