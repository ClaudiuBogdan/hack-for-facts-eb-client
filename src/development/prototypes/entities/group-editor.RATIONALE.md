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
