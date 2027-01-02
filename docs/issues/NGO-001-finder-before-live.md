# NGO-001: What the NGO finder needs before it goes live

**Status:** open, filed 2 January 2027. **Type:** release. **Priority:** P2. **Related:** `src/features/ngos/registry/finder/`,
`docs/design/ngos/design.md` (section 20), A11Y-001. The points were found in readings of 31 December 2026.

## State

The finder on `/ngos/registry`, with its filters, the user's own list and the six groups, is on dev for signed-in users with the permission.
It is not on production: main has none of its code, and production's API did not know the finder on 30 December 2026.

## Before live

1. The owner tries it on dev, signed in, and says whether it may go live with its texts.
2. Words: "Peste 10 mil." also finds exactly 10 million; "Cel puțin 10 mil." says what it does (`INCOME_BOUNDS`).
3. Words: with a list where only some rows have a label, "În listă" means the rows without one, and the headline reads as if it were the whole
   list (`relationPhrase`).
4. Code: the same list imported again with a label in other capitals drops the chosen filter. Compare labels the way the import groups them.
5. Code: with no organisation found, "Listă / Hartă" stay on the county tab and change nothing. Show them only when there is something to
   count, as the ordinary register does.
6. Production's API serves the finder before the website offers it.

Left as they are unless the owner says otherwise: a locality is searched as a part of the name, so "Iași" also finds Filiași; an error of a
download can appear after the selection has changed.

## Closure

The finder answers on production for a user with the permission, and the page is unchanged for everybody else.
