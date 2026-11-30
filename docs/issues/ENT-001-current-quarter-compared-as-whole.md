# ENT-001: The entity page compares the current quarter with a whole one

**Status:** open, deferred until after go-live by the owner (filed 2026-11-29 09:33 UTC; decision logged 2026-11-29 20:27 UTC). **Priority:** P2: a figure on a public page is wrong in size and sign, but only for the quarter
in progress. **Related:** QA SEO-036 (client-seo-ssr's tracker), `src/components/entities/partial-year.ts`,
`EntityFinancialSummary`, `EntityFinancialTrends`, the entity page's `toTrendValues`. Filed by client-entity-analytics at root's
request (refactor-architecture, 29 November 2026).

## Decision

The owner's answer, relayed to this session by root (refactor-architecture), from a question client-dev-polish put to the owner:
**"Leave for after go-live".** The quarter view keeps its current comparison badge for the launch. The fix below is
taken up after go-live. Logged 2026-11-29 20:27 UTC.

## What happens

The KPI cards on `/entities/<cui>` compare the selected period with the one before it: YoY for a year, QoQ for a quarter, MoM for
a month. A year not yet over is now marked „(parțial)” and gets no comparison (SEO-036, owner's choice: mark it and hide the
badge). The same rule does not cover quarters, so the quarter in progress, which holds only the months reported so far, is
compared with a whole quarter.

On Chronos dev, 29 November 2026, `/entities/4267117?year=2026&period=QUARTER&quarter=Q4` (Municipiul București):

| Card | Badge |
|---|---|
| Venituri | −68,26% QoQ |
| Cheltuieli | −65,93% QoQ |
| Venituri − Cheltuieli | −168,85% QoQ |

Q3 2026, a whole quarter, reads −2,61% / −2,24% / −16,37% QoQ. The chart's quarter view draws Q4 as a whole quarter too: no
dashed bar and no „(parțial)” on its tick.

## Months

A month the API serves is whole: `month=09` reads −4,74% / −7,14% / +159,55% MoM, like any other. So the MoM badge has no partial
case.

A month the API does not serve yet is a different fault. `?year=2026&period=MONTH&month=10` (and `month=11`) renders the error
page („Pagina s-a rupt”) in the server HTML, on Chronos dev as well as locally. It is reported to root apart from this issue.

## The chart's growth view

The same false change is left in the year view's growth mode. With `show_period_growth=true`, `EntityFinancialTrends` draws
each period's change from the one before (`entities-redesign.ts`, the growth series), so the 2026 bar is partial 2026 against
whole 2025. The bar is dashed and its tick says „(parțial)” (SEO-036's chart design), but the percentage itself is still
misleading. Found by Codex's review of the SEO-036 change, 29 November 2026. A fix would drop or mark a partial period's growth
point, with the owner's word on which.

## What a fix needs

- **The rule:** when is a quarter partial? The current UTC quarter, and any later one, as `isPartialYear` does for years? Or the
  quarters past the last month the API reports? The API gives no last month today (see `partial-year.ts`), so the first is the
  client-only rule.
- **The words:** „T4 2026 (parțial)” would reuse the id `{label} (parțial)`. The chart's quarter tick and tooltip would follow the
  year's design: dashed bars and the mark on a second line.
- **The badge:** hidden, as for the year, unless the owner wants a same-months comparison. That needs reads the page does not make
  today, so it would be an API request to root first (root: after launch).

## Closure

- The quarter in progress is marked partial on the KPI cards and in the chart, and no card compares it with a whole quarter.
- The growth view shows no partial period's change against a whole one as if it were a like-for-like change.
- A unit test pins the rule at a quarter's edges (the last day of a quarter, the first day of the next), as the year's tests do.
