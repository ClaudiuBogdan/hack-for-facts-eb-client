# Group editor: rationale

Implemented at `/entities/group` and in „Modifică grupul" on the group page; this prototype stays as the reference.

`/development/entities/group-editor`, 22 Dec 2026. A prototype for the owner to decide on; no production file changed.

**Problem.** `/entities/group/<CUIs>` is live and no page links to it. Readers know names, seldom CUIs.

**One editor, two places.** `GroupEditor` changes a draft (a list and a name) and reads no figure. The figures are read once, when the reader asks for the group.

- `creare`: what `/entities/group` (404 today) would show. The draft is in the address (`?cuis=`, `&name=`, written with `replace`); the action opens the real `/entities/group/<CUIs>`.
- `modifica`: „Modifică grupul" in the heading of „Instituțiile din grup" opens the same editor in a sheet over the group page. „Arată grupul" writes the address as a step in the history, so Back returns to the group before the change. „Renunță", Escape and a click outside drop the draft.
- `intrare`: one more quiet link in the control row of `/public-institutions`.

**Pasting.** Two or more codes make a list. In a text that also has words (a table with names beside codes) only numbers of five digits or more count, so „Școala 12 Sector 3" or „2024-2025" in a sentence stays an ordinary paste. Numbers that cannot be a code are named with the unknown ones; words are ignored.

**Names.** A pick keeps its name. Each pasted list is one read of its own, so adding an institution never blanks a name on the screen. A code the read does not return leaves the list and is named in one line; the next change to the list drops it from the address too.

**Order.** Newest first while the page is open. The address is sorted, so after a reload the list is in the address's order.

**Phone.** The page's count and action are a sticky bar in the flow, down to the bottom of the screen. Its empty foot is where the site's own bar comes and goes, so no row shows there, and at the end of the page the bar stands under the last row. The button says „Vezi bugetul" there, so the count fits beside it.

**The entry link, „Creează un grup" / „Create a group", costs a line at 360 px at today's spacing.** Measured in Chromium. The room is 320 px; „Filtre", „Întrebări", the new link and the copy icon have a line of their own there. The width each form needs, and what happens:

| Form | Romanian | Romanian, one filter on | English | English, one filter on |
|---|---|---|---|---|
| Today, no link | 188 px, one line | 216 px, one line | 205 px, one line | 233 px, one line |
| With the link, 20 px between controls | 343 px, wraps | 371 px, wraps | 349 px, wraps | 377 px, wraps |
| With the link, 12 px on a phone | 319 px, one line | 347 px, wraps | 325 px, wraps | 353 px, wraps |

What wraps is the copy icon, and with a filter on often the new link too; the row grows from 132 to 180 px. So 12 px saves the line only in Romanian with no filter on, by 1 px. At 1280 px, where today's row is one line, the link sends the four controls to a second line in English, and in Romanian when a filter is on.

**Not in this version.**

- Ready-made groups (owner: none for now).
- „Adaugă într-un grup" on an institution's page (that page must not change).
- Turning a filtered `/public-institutions` ranking into a group.
- The editor in place of the „prea puține instituții" page.

**At implementation.** Use the group page's identity read (`groupIdentityQueryOptions`) with `territory { countyName }` added; the prototype has a read of its own. The search matches the words of the official name: „primaria apahida" finds nothing, „comuna Apahida" does, and „cluj-napoca" lists a culture house first. The shared field also has two English texts of its own („Searching…", „No entities found"), seen in Romanian too.

## The redesign of 23 December 2026 (`creare-nou`, `modifica-nou`)

Approved by the owner on 23 December and built in `src/features/entity-groups`; this prototype stays as the reference. The owner, about the live one: „I don't like the search component and
dropdown. I prefer the new search like in the landing page search and dropdown. We want a better design".

- **The landing's search, for choosing several.** Its field, dropdown, row, marks and messages come from `search-field` and `search-parts`; no
  shared file changes. `LandingSearch` itself opens a page and closes after a press, so the picker is its own, on Base UI's `Combobox` with
  `multiple`: a press adds and the list stays, a press on a chosen row takes it out. After a pick the text is selected, so the next name typed
  replaces it. The search behind it is still `searchGroupInstitutions` (owner, 22 Dec).
- **The group is a panel like the landing's list of institutions,** beside the search, so the list of results never covers it. A chosen row
  is the result row: name, place, CUI at the right. The group's name is the panel's title, written in place.
- **Two places to fill.** Until a group has two institutions the missing ones are drawn as empty places; a press on one goes to the search.
  They say the rule of two where it applies.
- **„Modifică grupul" is a window** as tall as what it holds, with the same two halves, in place of the tall side sheet. The whole screen on a phone.
- **Phone.** One column. The results cover the group there, so their foot says how many are in and has „Gata". The page's action stays in the
  bar at the bottom.
- **„Șterge tot" / „Delete all"** in place of „Golește" (owner, 23 December).

At implementation: the sheet's question „Renunți la modificări?" and its Back and Forward rules move to the window unchanged; Escape closes the
list, then empties the text, then asks; the identity read is the page's own (`groupIdentityQueryOptions`); check the route's weight; the
options only the editor uses on `EntitySearchInput` can go.
