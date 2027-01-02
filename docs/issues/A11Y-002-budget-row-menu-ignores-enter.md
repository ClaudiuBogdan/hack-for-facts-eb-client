# A11Y-002: The menu of a budget row does not open with Enter or Space

**Status:** open, filed 2026-12-31 20:38 UTC. **Type:** defect. **Priority:** P2: with a keyboard or a screen reader the menu opens only by the down
arrow, which the button does not say. **Related:** `src/components/common/classification-info-link.tsx`, A11Y-001. Filed by
client-entity-groups.

## Problem

On dev, 2026-12-31, `/entities/4305857`: focus the icon of a row in the budget list and press Enter or Space. No menu appears within a
second, and `aria-expanded` stays `false`. The down arrow opens it („Analiză”, „Informații”).

The icon is a `<div role="button">` with its own `onKeyDown` for the two keys, inside a `DropdownMenuTrigger` that answers them too. Which
of the two leaves the menu closed is not known.

Its name for a screen reader is in English on the Romanian page: "Open functional classification 51" (`titleAttr`).

## Fix

Start from a unit test that presses each key on the icon. A real `<button>` inside the trigger, without key handling of its own, is the
likely repair; the icon sits in a row that opens by itself, so the row must stay closed. The name goes to the catalogue.
