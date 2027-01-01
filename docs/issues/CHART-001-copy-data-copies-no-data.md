# CHART-001: „Copiază datele” on a chart copies no data

**Status:** open, filed 2026-12-31 17:32 UTC. **Type:** defect. **Priority:** P2. Filed by client-entity-groups. Read in the code, not tried in a browser.

## Problem

On a chart's page, ⋮ → „Copiază datele” says „Chart copied” and puts a JSON text on the clipboard. The series are kept in a JavaScript
`Map`, and `JSON.stringify` writes a `Map` as `{}` (`copyChart` in `src/components/charts/hooks/useCopyPaste.ts`): the text holds the
chart's settings and `"data":{}`. Nothing in the site reads this text back.

## Fix

Copy what the menu promises, in a form a spreadsheet takes: one row per period, one column per series, the unit in the heading, an empty
cell where there is no value (never 0). The page has all of it.

Closure: pasted into a spreadsheet, the copy shows the chart's periods and amounts.
