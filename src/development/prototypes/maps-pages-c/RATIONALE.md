# Maps pages, direction C: one hub with item pages (prototype rationale, 8 Dec 2026)

`/development/maps-pages-c/pages?v=c` builds direction C of the R13 audit (`review/R13-maps-pages-audit.md` §10 C): the
two lists as **one hub** whose tab is the address, each tab a compact table with its actions always shown and, on the
data-series tab, the unsaved drafts; the data-series page as a **full-width tool** with one sticky bar, one primary
action, „Detalii” in a side sheet and the filled values first. Mock data only, shaped like the API
(`AdvancedMapAnalyticsMapSummary`, `AdvancedMapDatasetSummary` with `referenceCount`, the UAT directory: the 3,186 UATs of
`public/assets/geojson/uat.json`, compacted into `uats.fixture.json`). No request leaves the page.

## How to move around

The switch at the top (dev only; `chrome=0` hides it) moves between the screens and the states. One prototype page plays
four routes, so the path is a search value here (`s=`); every other key is the page's own, as it would be on the real
route.

| `s=` | Real address | Keys of its own |
|---|---|---|
| `maps` (default) | `/maps/editor` | `q` filter, `sort=name`, `n` rows shown |
| `series` | `/maps/datasets` | `scope=public`, `q`, `sort`, `n` |
| `series-new&draftId=…` | `/maps/datasets/new?draftId=…` | `vq` search, `county`, `filled=0/1`, `valuesView=map`, `details=1` |
| `series-edit&id=s-asistenta` | `/maps/datasets/$id` | the same, plus `from=<mapId>` (came from a map) |
| `map&id=m-metro` | `/maps/editor/$mapId` (its head only) | |
| `map-missing`, `series-missing` | an unknown id on either | |

Demo keys: `state=empty|loading|error|many`; on the series page `dirty=1` (three changed values), `invalid=1` (two values
that are not numbers), `leave=1` (the leave dialog open), `fail=1` (the save fails). „telefon 360 ↗” opens the current
screen in a 360 × 780 window; „reia datele” undoes this session's deletes, copies and saves.

Screenshots: `scratchpad/r13/proto-c-<screen>-1280.png` and `…-360.png`.

## Routes: the path is the tab

The audit sketched `?tab=harti|serii`. I made **the path the tab** instead: `/maps/editor` and `/maps/datasets` both
mount the same `MapsHub`, which reads its tab from the matched route (`Route.id`), and the two tabs are plain links
between the two paths. Why:

- Both addresses already exist and are linked from outside (the INS page, the challenge pages, the public viewer's
  copy, bookmarks, the editor's own back link). With the path as the tab nothing redirects, and no address shows the same
  view as another (`/maps/editor?tab=serii` and `/maps/datasets` would).
- The tab is still in the address, so a reload or a shared link opens the same tab (R13-I16, DESIGN principle 11).
- The page's own state is in search params: the series scope (`scope=public`), the filter (`q`), the sort and how many
  rows are shown. Each route's `validateSearch` accepts the hub's keys; the hub's links carry `lang` (R13-I9).
- The document title follows the tab: „Hărți · Transparenta.eu”, „Serii de date · Transparenta.eu” (§2: every maps page
  is „Transparenta.eu” today).

A later `/maps` (the hub's own address) could redirect to `/maps/editor`; not needed now.

## The hub

**The head is the switch (R13-C1, R13-I21, R13-M1).** One line: the two tab names *are* the page title, in title size,
with their counts („Hărți 6 · Serii de date 3”); the active one is the H1 (a link inside a heading), the other is muted
and underlines on hover. At the right, the tab's one primary action: „Hartă nouă” or „Serie nouă” (only „+” below 640 px,
with the name as its accessible name). No subtitle, no icon before the title. It takes the place of today's H1 + subtitle
+ footer link, so the way to the other list is always in the same place, empty list included (R13-M3).

**A compact table, rows are links (R13-C2, R13-I6).** Name, visibility mark, versions or values, „folosită în”, modified,
actions. The title is the row's link and its `::after` covers the row, so the whole row opens the item; the action
buttons sit above it (no button inside a link). Versions say „7 versiuni”, values „214 din 3.186”, use „2 hărți”: no bare
numbers. Dates read „azi, 14:10”, „5 dec.”, „14 oct. 2025”, no seconds, full date in the tooltip (R13-M7). Below 768 px the
row is the title (up to two lines) and one meta line with the same facts, and only „⋯” (44 px) at the right.

**Actions always visible (R13-C2).** Two buttons per row: the most useful secondary action as an icon (maps: open the
public map, only when public; series: „Folosește într-o hartă nouă”) and „⋯” with everything else. Maps gain what the
list lacked (R13-I5): Redenumește, Publică / Fă-o privată, Creează o copie, „Copie dintr-o versiune mai veche…”, Șterge.
Series: Folosește într-o hartă nouă, Creează o copie, Vizibilitate ▸ (three choices), Șterge.

**Status marks (R13-I19, owner 26 Nov).** A coloured shape and a plain name: Privată (grey disc), Nelistată (green ring),
Publică (green disc), from the status tokens; the name is foreground text, so no green text on white.

**Series scope.** „Ale mele 3 | Publice 12” under the head (was the tabs „Seriile mele de date / Explorator public”, the
second vague, R13-I16). Public series show their unit instead of a visibility; their row opens the public series page,
their menu offers „Vezi valorile”, „Folosește într-o hartă nouă” and „Creează o copie a ta”.

**Unsaved drafts (R13-C4 c).** Above my series, a quiet strip „● Ciorne nesalvate · doar în acest browser”: one row per
local draft or unsaved copy, with its values, its age and its source („copie a „…””), „Continuă” and a bin. A draft
appears only once something is typed into it, so a bare „Serie nouă” leaves nothing behind.

**Deletes (R13-I20, the owner's rule).** Confirm only what holds something (a map with versions, a series with values or
used in maps, a draft with values), saying what it holds in one sentence: „„Rata șomajului…” are 3 versiuni.” A map with
no version and an empty draft go at once. Every delete ends with the notice „… a fost ștearsă.” and „Anulează” (8 s).
In the real page the DELETE is sent when the notice closes, so undo needs no restore endpoint and there is no
„Se șterge…” state to show.

**States.** Loading: the feature's dots with a label, inside the page (head and tabs stay). Error: a sentence and
„Încearcă din nou” inside the tab; the public scope fails on its own, never as „no public series” (R13-I13). Empty: one
line saying what the thing is and the action (for series also „Importă dintr-un fișier”). Many: past eight rows a filter
field appears (owner's list rule), the name and date heads sort, and 20 rows show with „Arată încă 20” (R13-I14: the
API's pages are 20 long).

## The data-series page

**One bar (R13-I4, R13-C1, R13-C3).** 56 px, sticky, the page's only head:
`[‹ Serii de date] | Title (H1)  ● Privată · în 2 hărți · ● Modificări nesalvate     ↶ ↷ | ▤ ⤒ ⤓ 🕘  ⋯  [Salvează]`

- Back goes to the list, or to the map you came from („‹ <the map's title>”, `from=`), so editing a series from the map editor is
  a round trip in one tab (R13-C1).
- The title is the series' own name (was „Editează seria de date”); pressing it opens „Detalii”. A new series reads
  „Serie nouă” in muted text until it has a name.
- The line under it says the facts once: visibility, „în N hărți” (replaces the false „Acest set de date este publicat”
  banner, R13-I2) and the save state as a mark: „Ciornă”, „Nesalvată · doar în acest browser”, „Modificări nesalvate”,
  „Se salvează…”, „Nu s-a salvat” (R13-M15: visible at every width).
- Icon actions with tooltips and names: undo and redo (they now sit in the bar, so they work on the Map tab and for the
  details too; Ctrl/⌘+Z, ⇧Z, R13-M10), Detalii, Importă, Exportă ▾ (CSV, JSON, „Copiază rândurile afișate (N)”, R13-M5),
  „Versiuni în acest browser” (was „Instantanee”, beside Save as a peer, R13-M11). „⋯”: Folosește într-o hartă nouă,
  Creează o copie (out of Export, R13-M11), Deschide pagina publică, Șterge seria / Renunță la ciornă.
- **Save is the one primary** and appears once (no floating rainbow pill, no H1 repeating it). When there is nothing to
  save it reads „✓ Salvată”, disabled: the reason is the label. Ctrl/⌘+S saves.
- Below 768 px the bar keeps back, title, „⋯” and Save; everything else is in „⋯”. When there is nothing to save the
  button goes and the line under the title says „Salvată”, so the title keeps the room. 56 px instead of 167 (R13-C3).

**Values first.** Under the bar a filter row (sticky from 768 px): Tabel | Hartă, search (named, R13-I19), county (a
native select with a name: the touch picker for free, R13-I19 critical), „Doar completate 214” (was „Doar editate”,
which meant this, R13-M5), and, when there are any, „● 2 valori greșite · arată”, which scrolls to the first and puts
the cursor in it (R13-I17).

- A saved series opens with **„Doar completate” on** (its 214 values, not 3,186 rows of which 2,972 are empty);
  a new one with it off. Both lists are by name, Romanian order, on both pages (R13-I3). `filled=0/1` overrides.
- The switch keeps the rows it showed when turned on, so clearing a value does not pull the row from under the
  cursor. If the search finds nothing among the filled rows, one button searches all 3,186.
- **Columns (R13-M4):** UAT (name, then its kind in small muted text), Județ, Valoare, Notă, SIRUTA last. CUI is gone
  from the grid (it is in the note dialog's line). The unit is said **once**, in the value column's head
  („Valoare (lei/locuitor)”), and in the phone list's head.
- **Phone (R13-C3):** one row per UAT, 64 px: name; kind · county · SIRUTA; a 112 px value field (16 px text, no zoom)
  and a 44 px note button. Nothing sideways, nothing cut.
- **Typing:** each field keeps its text and hands it up when left or on Enter (Enter goes to the next row, ⇧Enter to the
  previous, Esc drops the typing). „12,5”, „12.5” and „1.234,5” are read as numbers and shown as „12,5” (R13-I15); text
  that is not a number marks the row and its field, with „Nu e un număr.” as its description. Each value field is named
  „Valoare pentru Victoria, Iași” (R13-I19).
- **Notes** (was „Payload” / „Fără payload” on every row, R13-I11): an icon per row, muted and wordless when empty
  (named „Adaugă o notă pentru Victoria, Iași”), with the note's first words beside it when there is one. The dialog is titled „Notă · Victoria”, its line „Comună · Iași · SIRUTA
  100004” (R13-M13), with Text | Link | Markdown, „Aplică” and „Șterge nota”.
- The page scrolls as one (window virtualizer), no box inside the page (R13-M17); the grid's head sticks under the
  filters.

**„Detalii” in a side sheet.** Titlu (obligatoriu), Unitate, Descriere, Cine o vede (three choices, each with one line
of what it means), Text despre serie (Markdown), and at the foot „Folosită în 2 hărți · creată 3 nov.” and the public
page. Changes apply as typed (the draft is the source), „Gata” only closes; undo takes back a field's edit as one step.
At 360 px the sheet is the full width (the shadcn default, 75 %, would be 270 px).

**The required title (R13-I17, R13-I11).** There is no title field on the page, so Save on an untitled series opens
„Detalii” with the title marked: „Scrie un titlu: după el găsești seria în liste și în hărți.” No English toast. Wrong
values: Save says „Corectează cele 2 valori greșite înainte să salvezi.” and goes to the first.

**Never lose a new series (R13-C4).** Every edit of a new series is kept in this browser at once and the draft is
listed in the hub, so leaving loses nothing: a new series never asks „Pleci fără să salvezi?”, it says on the way out
„Ciorna „…” rămâne în acest browser, în Serii de date.” What is saved is compared with *nothing* for a new series, so a
draft restored after a reload still reads „Nesalvată” (R13-C4 a). A saved series with changes asks when you leave (back,
„Folosește într-o hartă nouă”, the router's back; the real page also on tab close, `enableBeforeUnload` only while
dirty): „Ai 3 modificări nesalvate la „…”. Hărțile care o folosesc arată încă valorile salvate.” with Rămâi /
Pleacă fără să salvezi / Salvează și pleacă.

**After a save.** A new series becomes `/maps/datasets/$id` (replace) with „Seria „…” e salvată. [Folosește într-o
hartă]”. A saved series used in maps: „Salvată. Cele 2 hărți care o folosesc arată deja valorile noi.” A failed save
keeps the work and says so, with „Încearcă din nou” (never „Failed to fetch”).

**Import (R13-I8, R13-I11, R13-M14).** „Importă valori”: Lipește | Din fișier, one line per UAT (SIRUTA or name, Tab or
„;”, value), Inter not mono in the box. As you paste: „11 rânduri recunoscute · 2 rânduri nerecunoscute”, and the second opens
the reasons per line („3 UAT-uri se numesc „Victoria”: adaugă județul…”). „Înlocuiește valorile pe care le ai deja”.
The button says how many: „Importă 11 valori”, and the notice after it has „Anulează”. The real file reader loads
SheetJS only when a file is chosen.

**Loading and errors.** The bar is drawn at once (title from the list); the values area shows the dots while the UAT
list loads. A failed load keeps the bar and says the unsaved work is still in this browser.

## The map editor's head (navigation only)

A 48 px row above the panel's tabs: „‹ Hărți” back to the hub, then the map's visibility mark and, when public, an icon
to the public map (R13-C1; today the public address is only a copy field in Settings). In the panel's series list,
„⋯ › Editează seria” opens the series in **this tab** with `from=<mapId>`; its back link reads „‹ <map title>” and returns
here (today: a new tab). „Toate seriile tale de date” under the list goes to the hub's series tab. The editor itself is a
sketch; its header is the real `MapAnalyticsEditorHeader`.

## Not found

The site's 404 scene (`ErrorScene` + `PageCharacter`), with the way back to the right list as the primary button („Mergi
la Hărți” / „Mergi la Serii de date”) and „Înapoi” when there is history. „Nu găsim seria de date. Poate a fost
ștearsă, sau linkul e greșit ori duce la seria altcuiva. Seriile tale, și ciornele, sunt toate în listă.” (Today:
home only.)

## Rejected

- **`?tab=` on both routes** (the audit's sketch): two addresses for one view; the path already is a tab.
- **A docked „Detalii” panel at ≥ 1280 px** beside the grid: it takes 380 px from the values all the time to show five
  fields that change rarely; the sheet opens from the title, the bar and Save's title check.
- **Search that ignores „Doar completate”** (empty matches listed after filled ones): one control, two meanings. Kept the
  switch strict and offered „Caută în toate cele 3.186” when the filled rows have no match.
- **A leave dialog for new series.** Nothing is lost (the draft is kept and listed), so asking would be a confirmation
  that protects nothing (owner: confirmations only for deleting what has content).
- **Save morphing into „Folosește într-o hartă” once saved:** a second click on Save would start a map.
- **Tabs above the title** (H1 „Hărți”, then a tab row „Hărțile mele · Serii de date”): says „Hărți” twice and costs a
  row; the tabs became the title.
- **A table element with a responsive collapse:** `display` changes strip table semantics in some browsers; the rows are
  a list whose cells say what they are („3 versiuni”, „2 hărți”), and the column heads are buttons for sorting.

## Open questions

1. **„Hartă nouă” still creates a server map at once** (R13-I5). The prototype adds the map to the list as „Hartă fără
   titlu”. Better: open the editor on a local map and create it on the first save, as the series do. Needs the editor's
   owner.
2. **What a map shows after its series is deleted.** The confirmation says „acolo nu se va mai vedea”; the server's
   behaviour (the old text spoke of keeping referenced series) should be checked before the words are final.
3. **Undo of a delete by delaying the DELETE** until the notice closes: a tab closed in those 8 s keeps the item. Fine
   for us, or does the API want a soft delete?
4. **Drafts of a saved series' changes.** The prototype keeps only new series and copies as drafts; unsaved changes to a
   saved series are guarded by the leave dialog. Keeping those locally too would remove the last dialog but brings a
   conflict case (the server copy changed meanwhile).
5. **Whether the title-tabs read as tabs to everyone.** The muted second title with its count is a link; if testers miss
   it, fall back to a tab row under a plain H1.
6. **„1.234” is read as one thousand two hundred thirty-four thousandths** (1,234): a dot alone is taken as the
   decimal mark, so a pasted English decimal works. A Romanian thousands separator without decimals („1.234” meaning
   1234) is then misread. Today the server refuses commas outright; which reading wins needs a decision (and maybe a
   hint under the field when a value has a dot and exactly three digits after it).
7. **„Doar completate” on by default for saved series** hides the empty rows; adding a value to a new UAT is then two
   steps (search, then „Caută în toate”). The alternative is to search all rows always.
