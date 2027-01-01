# ENT-008: The institution page offers a Contact view that is always empty

**Status:** open, filed 2026-12-31 17:20 UTC. **Type:** defect. **Priority:** P3. Filed by client-entity-groups.

## Problem

The view menu of `/entities/<cui>` always offers „Contact”. The page behind it always says that the profile was not collected:
`getEntityProfile` (`src/lib/api/entities.ts`) returns nothing, because the API has no such read. Seen on dev, 2026-12-31.

## Fix

Take the entry out of the menu until there is something to show; the old address (`view=profile`) keeps answering as today. Or show the
address the institutions' list gives, which the page already reads, with its source named. The owner chooses.

Closure: no menu entry leads to a view that can never have content.
