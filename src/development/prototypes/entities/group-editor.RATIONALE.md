# Group editor: rationale

`/development/entities/group-editor`, 22 Dec 2026. A prototype for the owner to decide on; no production file changed.

**Problem.** `/entities/group/<CUIs>` is live and no page links to it. Readers know names, seldom CUIs.

**One editor, two places.** `GroupEditor` changes a draft (a list and a name) and reads no figure. The figures are read once, when the reader asks for the group.

- `creare`: what `/entities/group` (404 today) would show. The draft is in the address (`?cuis=`, `&name=`, written with `replace`); the action opens the real `/entities/group/<CUIs>`.
- `modifica`: „Modifică grupul" in the heading of „Instituțiile din grup" opens the same editor in a sheet over the group page. „Arată grupul" writes the address as a step in the history, so Back returns to the group before the change. „Renunță", Escape and a click outside drop the draft.
- `intrare`: one more quiet link in the control row of `/public-institutions`.

**Pasting.** Two or more codes make a list. In a text that also has words (a table with names beside codes) only numbers of five digits or more count, so „Școala 12 Sector 3" or „2024-2025" in a sentence stays an ordinary paste. Numbers that cannot be a code are named with the unknown ones; words are ignored.

**Names.** A pick keeps its name. Each pasted list is one read of its own, so adding an institution never blanks a name on the screen. A code the read does not return leaves the list and is named in one line; the next change to the list drops it from the address too.

**Order.** Newest first while the page is open. The address is sorted, so after a reload the list is in the address's order.

**Phone.** The page's count and action are a sticky bar in the flow, above the site's own bottom bar, so they never cover the last row. When the site's bar hides on scroll, the page shows in the gap under ours; the real route could hide the site's bar instead.

**The entry link costs a line at 360 px.** From the font's own widths (Inter 14 px, not yet measured in a browser), for 320 px of room:

| Row | Today's spacing (20 px) | 12 px on a phone |
|---|---|---|
| Romanian, today | 182 px | 166 px |
| Romanian, with „Grup de instituții" | 331 px: wraps | 307 px: fits |
| English, with „Institution group" | 349 px: wraps | 325 px: wraps |

What wraps is the copy icon, alone on a new line of 44 px. With an active filter the count beside „Filtre" adds about 25 px, so Romanian wraps then at 12 px too.

**Not in this version.**

- Ready-made groups (owner: none for now).
- „Adaugă într-un grup" on an institution's page (that page must not change).
- Turning a filtered `/public-institutions` ranking into a group.
- The editor in place of the „prea puține instituții" page.

**At implementation.** Add `territory { countyName }` to the identity read (the prototype reads the counties apart). The shared search field has two English texts of its own („Searching…", „No entities found"), seen in Romanian too.
