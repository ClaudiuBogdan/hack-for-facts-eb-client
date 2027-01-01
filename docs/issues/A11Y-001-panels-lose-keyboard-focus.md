# A11Y-001: A closed panel does not give the keyboard focus back

**Status:** fixed on dev (7ca2a7796, 31 December 2026), not yet on production. Filed 2026-12-31 18:17 UTC. **Type:** defect.
**Priority:** P2: no figure is wrong, but a reader who uses the keyboard or a screen reader starts again from the top of the page.
**Related:** `src/components/ui/sheet.tsx`, `src/components/ui/dialog.tsx`, TEST-002. Filed by client-entity-groups, fixed by
client-dev-polish.

## Problem

On dev, 2026-12-31, `/ngos/registry`: focus „Filtre”, press Enter, then Escape. The focus is on `<body>`, not on „Filtre”.

Radix hands the focus back to the dialog's own trigger, and cancels the browser's return to the element focused before
(`onCloseAutoFocus` in `@radix-ui/react-dialog`). A panel opened by a plain button (`open` held by the page, no
`SheetTrigger`) has no trigger, so nobody gets the focus. In the code, 32 files use a sheet this way: filters of parliament,
PNRR, private companies and the NGO register, details of maps and budgets, sources of the figures. Some dialogs return it
themselves, each with its own `onCloseAutoFocus`.

## Fix

Once, in the shared `SheetContent` and `DialogContent` (`src/components/ui/use-return-focus.ts`, 679cfa10f): the element that had the
focus when the panel opened gets it back on close. A page that places the focus itself is left alone; when the opener is gone,
nothing is forced.

Checked by keyboard on dev, 2026-12-31 20:38 UTC: „Filtre” on `/ngos/registry`; „Analiză” from a budget row's menu on `/entities/4305857` (the
focus returns to the row's icon); the group window on `/entities/group/…`, which places the focus itself and behaves as before.
