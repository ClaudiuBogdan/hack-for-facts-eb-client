# ENT-007: The growth choice does nothing on commitments and spoils the change on old links

**Status:** open, filed 2026-12-31 17:20 UTC. **Type:** defect. **Priority:** P2. **Related:** ENT-001. Filed by client-entity-groups.

## Problem

- **A box without effect.** On `/entities/<cui>?view=commitments`, „Afișează creșterea (%)” does not stay ticked: the page passes the
  choice on, and neither route writes it to the address (`handleStateChange` in `entities.$cui.lazy.tsx` and `primarie/$cui/index.lazy.tsx`).
- **A growth of a growth.** An address with `show_period_growth=true` turns the yearly series into percentages before the cards read
  them (`toAnalyticsSeries`), and the cards calculate a change once more (`toTrendValues`). On dev, 2026-12-31, Cluj-Napoca, 2025:
  revenue −132,26% YoY where the change is −28,21%.

`toTrendValues` also takes the point before in the answer, not the period before: after a month without figures it compares with an
older one. The group page looks for the period by its name (`trendAt`), which is right.

## Fix

First the cards: the change comes from the amounts, for the period just before, whatever the chart shows. Then the box: write the choice
to the address, or take the box out (the owner's choice). In this order: a box that works would show the wrong change to more readers.

The cards' part is being repaired by client-seo-ssr (31 December 2026): the group page's rule moves to a shared file and both pages use it.

Closure: the cards show the same change with and without `show_period_growth`; the box works or is gone.
