# Maps pages, direction A: section switch + breadcrumbs (prototype rationale, 8 Dec 2026)

`/development/maps-pages-a/pages?v=a` builds direction A of the R13 audit (§10 A): the four routes stay, one maps head
with a two-item switch „Hărți · Serii de date", and an item bar with the way back on every item page. Mock data shaped
like the API summaries (`AdvancedMapAnalyticsMapSummary`, `AdvancedMapDatasetSummary`, rows by SIRUTA); the 3,186 UATs
are the real list (generated from `public/assets/geojson/uat.json` into `pages.uats.data.ts`). Every title and value is
invented. Nothing reads the API.

The bar on top is the prototype's own switch, not part of the design:

| Search key | Values |
|---|---|
| `screen` | `harti` (default), `serii` (+ `lista=publice`), `serie-noua` (+ `id=` a draft), `serie` (+ `id=`, + `din=<mapId>`), `editor` (+ `id=`), `harta-lipsa`, `serie-lipsa` |
| `stare` | `gol`, `incarcare`, `eroare`, `multe` (none = normal) |
| `telefon=1` | the same address in a 360 × 780 frame (an iframe, so breakpoints and dialogs are the phone's own) |
| `deschis` | a dialog or menu open on load: `meniu`, `sterge`, `in-uz`, `vizibilitate`, `detalii`, `nota`, `import`, `istoric`, `pleci` |
| `q`, `judet`, `completate`, `vedere` | the values grid's filters and view, in the address as they would be on the page (R13-I16) |

Deletes, copies, saves and drafts work as page state until a reload.

## Files

- `pages.prototype.tsx` the definition; `pages.shell.tsx` the dev switch, the phone frame and the screen router.
- `pages.head.tsx` the shared pieces: page column, `SectionHead` (the switch), `ItemBar` + `BackCrumb`, the visibility
  mark, icon actions, the dot loader. These are the parts to promote first.
- `pages.lists.tsx` both lists, their rows, menus, the drafts block, delete confirmations, the "in use" dialog.
- `pages.series.tsx` the series editor (new and saved): bar, details, filters, the virtualised values list, dialogs.
- `pages.map-editor.tsx` the map editor's nav row, in a sketch of today's panel. `pages.missing.tsx` the 404 scenes.
- `pages.store.tsx` page state, search parsing, navigation through the leave guard, delete with undo.
- `pages.data.ts` mock data and formatting.

## The shell

**One column for lists and the series editor.** `max-w-6xl px-4 sm:px-6`, so going from the list to a series and back
moves nothing; the series editor gets its side padding back (R13-I21). The map editor stays full bleed.

**The switch is the title.** „**Hărți** 5   Serii de date 4" at title size: the current section is the page's `h1`,
the other is a link, both with the reader's own counts. The audit sketched a segmented control *beside* a title; that
says the section's name twice and costs a row. Here the head is one row, the section is named once, and the way to the
other list is always where the eye starts (R13-C1, R13-M1, R13-M3; ME-32 goes away because the empty state no longer
carries the link). The subtitles are gone (R13-M1). The primary action sits on the same row: „Hartă nouă" / „Serie
nouă"; on a phone it is a 40 px „+" with a tooltip and an accessible name.

- Counts are mine only (saved maps, saved series); drafts are not counted. While loading, no count, never a „0".
- The shared series are a second level inside „Serii de date": „Ale mele 4 · Publice 12", a small segmented filter in
  the address (`lista=publice`), replacing the tabs „Seriile mele de date / Explorator public" (R13-I16, the vague
  name in §4).

**Item pages: one bar, the way back first.** `‹ Serii de date / <titlu> ◐ Privată` on the left, the tools and Save on
the right, sticky, 56 px. The audit drew a back chevron *and* a breadcrumb root; both lead to the same list, so here
they are one link: „‹ Serii de date" on a wide screen, „‹" (named „Serii de date") on a phone.

- **Opened from a map, the way back leads to the map.** The editor's series menu gains „Editează seria de date", which
  opens the series in the same tab with `din=<mapId>`; the bar then reads `‹ 🗺 Investiții locale 2025 / <titlu>` and
  goes back to that map. This is the real R13-C1 case (the series dialog opens a new tab today); the list is one click
  further, on the switch.
- **The map editor** gets one 48 px row above its tabs, inside the 430 px panel: „‹ Hărți" and, for a public map, an
  icon link „Vezi harta publică" (R13-I6). The title, tabs and sections under it are unchanged; the title is not
  repeated in the row.

## The two lists

- **The row is the link** (the title stretches over the row), and the „⋯" is always visible: 44 px on a phone, 36 px
  from `md` (R13-C2, R13-I6). Keyboard: Tab reaches the title link, then „⋯", both with a ring.
- **Columns from `md`**, one grid with a quiet header row: maps — Titlu · Vizibilitate · Versiuni · Modificată; series —
  Titlu · Vizibilitate · Valori · În hărți · Modificată; public — Titlu · Valori · Modificată. On a phone: title on up to
  two lines and one meta line. The bare version count beside a layers icon becomes a column named „Versiuni" (R13-I6);
  a map with no version reads „nesalvată".
- **Visibility is a shape and a plain name** (owner's status-mark rule, R13-I19): empty ring „Privată", half disc
  „Nelistată", full disc „Publică" in `status-live-fg`, never emerald-600 or a tinted pill.
- **Dates** without seconds: „acum 5 min", „azi, 14:20", „ieri, 09:12", „6 dec.", „21 oct. 2025"; the full date in
  the `title` (R13-M7).
- **Contrast:** the inactive items of the two segmented toggles are `foreground/75` on `muted`, not the 4.34:1
  `muted-foreground` pair (R13-I19).
- **Search** appears above a list longer than 8 rows (filter-panel rule); **„Încarcă încă 20"** with „20 din 53" at
  the foot when there are more than one page (R13-I14).
- **Loading** is the dot loader with a label, under a head that stays usable; an **error** is a line in the list's
  place with „Încearcă din nou", and the head still navigates. Each list fails on its own (R13-I13).

**Map row menu:** Vezi harta publică (when public) · Redenumește · Fă o copie · Copie dintr-o versiune mai veche… (from
2 versions; the dialog lists the versions with date and note, and has „Anulează", R13-M9) · Șterge. Rename and delete
come to the list (R13-I5). „Clonează ultima versiune / instantaneul" become „Fă o copie" and „Copie dintr-o versiune
mai veche", so the menu and the dialog say the same thing and „instantaneu" is left to nothing (R13-M9).

**Series row menu:** Folosește într-o hartă nouă · Fă o copie · Șterge. Public rows: Folosește într-o hartă nouă · Fă
o copie în seriile mele. The public row opens the series read-only, with „Fă o copie" as its one primary.

**Drafts, „Nesalvate — doar în acest browser, până le salvezi"** sit above my series in a dashed frame, each with
„Renunță" and „Continuă" (R13-C4). A new series is kept on its first change, so a „Serie nouă" that is never touched
leaves nothing behind.

**Deletes.** Confirm only when something with content goes (the owner's rule), and every delete gets the undo notice
(8 s, „Anulează"). In the real page the DELETE is sent when the notice closes, so undo needs no restore endpoint.

- A map with versions: „Ștergi harta „X"? Se șterg și cele 4 versiuni ale ei. Linkul public nu va mai funcționa.
  Seriile de date rămân." A map never saved (0 versions) goes at once, with the notice.
- A series used by maps cannot be deleted (the server answers `DatasetInUseError` with the maps): instead of a delete
  that fails, „Seria e folosită în 2 hărți — Scoate-o din aceste hărți, apoi o poți șterge", with the maps as links.
- A series with values and no map: confirm, then the notice. An empty series: at once. A draft with values: confirm.

## The series editor

**The bar** (R13-I4, R13-M11, R13-M15, R13-M10):

```
‹ Serii de date / Cheltuieli de capital pe locuitor, 2025  ● Publică ▾    ↶ ↷ | ⤒ ⤓ ⟲  ⋯   ● 2 modificări nesalvate [Salvează]
```

- **The title is edited in place** in the bar (a field that looks like the heading, dashed outline when empty); it is
  not repeated in Details, and it is the item's own name, never „Creează / Editează seria de date" (R13-I21).
- **Visibility** is the mark itself, a button that opens the three choices with one line each. „Privată" is disabled,
  with the reason, when a public map uses the series (the server refuses that change).
- **Undo / Redo** moved from the table toolbar to the bar, so they work on the Map view and for the title and details
  too; Ctrl/Cmd+Z and Shift+Ctrl/Cmd+Z work outside a text field (R13-M10). One undo step per field typed into; an
  import is one step, and its notice has „Anulează".
- **Import, Export (CSV, JSON), Istoric** are icon buttons with tooltips. „Istoric în acest browser" says what the
  local snapshots are (R13-M5, R13-M11). „Fă o copie" left the Export menu for „⋯" (R13-M11).
- **„⋯"**: Folosește într-o hartă nouă · Fă o copie · Vezi pagina publică (unlisted/public) · Șterge seria (a draft:
  „Renunță la ciornă").
- **One save control** (R13-I4): no floating pill, no rainbow. Clean: a quiet „✓ Salvată azi, 17:00". Dirty: an amber
  dot and „2 modificări nesalvate", then the primary „Salvează"; its tooltip says „Se schimbă și în cele 2 hărți care
  o folosesc" when maps use it. That replaces the false banner „Acest set de date este publicat" (R13-I2). A new
  series: „○ Ciornă, doar în acest browser" + „Salvează".
- **Saving a new series without a title** focuses the title and says, under the bar and inside it (so it is never
  covered): „Dă-i un titlu seriei, apoi salvează." (R13-I11, R13-I17).

**Phone (360):** the bar is one line: „‹", the title, „Salvează" (or a quiet ✓ named „Salvată"), „⋯". Undo, redo,
visibility, import, the two exports and history move into „⋯" on a phone. The unsaved state stays visible on a phone:
„Salvează" is the primary button only when there is something to save, with an amber dot on a saved series (R13-M15).
Visibility also shows in the Details summary line on a phone, where the bar has no room for it.

**Details**: Unitate, Descriere, „Metodă și surse (Markdown, opțional)". Open on a new series; on a saved one, one
summary line („lei/locuitor · în 2 hărți · Cheltuielile de capital…") that opens it. „în N hărți" is the factual
replacement of the banner.

**Values** (R13-C3, R13-I3, R13-M4, R13-M5, R13-I19):

- One list, virtualised against the window (`@tanstack/react-virtual`), all 3,186 UATs in Romanian name order on both
  pages (the edit page's SIRUTA-as-text order goes, R13-I3).
- From `md` a grid: **UAT** (name first, the type when it is not a commune) · Județ · SIRUTA (muted, tabular) ·
  **Valoare (unit in the header)** · Notă. The CUI column and the per-row unit column are gone (R13-M4). Below `md`
  each UAT is a card: name, „Județ · SIRUTA", the value field (16 px text, 40 px tall), and a 44 px note button.
  Nothing is wider than the screen at 360.
- **„Doar completate"** (renamed from „Doar editate", R13-M5) is on by default for a saved series with values, so the
  filled rows come first and are not buried in 3,186 (R13-I3). „316 din 3.186 UAT-uri completate".
- Every value field is named „Valoare pentru Cluj-Napoca, Cluj"; the county select has a name (R13-I19).
- **Comma decimals are accepted** („12,5", „1.234,5"); a value that is not a number gets a red outline and the toolbar
  says „1 valoare nu e număr · arată-mi", which scrolls to it (R13-I15, R13-I17).
- **Notes**: the per-row „Fără payload" button becomes a note icon (outlined „+" when empty, filled with the note in
  its tooltip when set); the dialog „Notă · Cluj-Napoca" says where the note shows (R13-I11, R13-M13).
- A row emptied during this visit stays under „Doar completate" until the page is left, so a row never disappears
  under the cursor.
- Search, county, „Doar completate" and the Table/Map view are in the address (R13-I16).
- „Copiază datele" is gone: Export covers it, and the clipboard version copied only the visible rows (R13-M5).

**Leaving** (R13-C4):

- A saved series with changes asks „Pleci fără să salvezi?" with „Rămâi", „Pleacă fără să salvezi" and „Salvează și
  pleacă"; reload and tab close get the browser's own question while it has changes.
- A new series does **not** ask: it is kept in this browser on every change, so leaving loses nothing; a notice says
  where it is („… rămâne în acest browser, la Serii de date › Nesalvate"). This is my one departure from „keep the leave
  dialog" (§10, last line): a question whose both answers keep the work is a question too many.

## The 404 scenes

The site's 404 scene, with one button to the right list („Vezi hărțile tale" / „Vezi seriile tale"), never home. No
item bar above it: its way back and the scene's button would be two links to the same list, stacked (R13-C1).

## What I rejected

- **A segmented switch next to an H1** (the audit's sketch): two names for one place, one more row.
- **Back chevron + breadcrumb as two targets**: merged.
- **Status text beside the title** (`· Nesalvat` in the sketch): it moved next to Save, the control it is about.
- **Undo/redo in the table toolbar**: they also undo the title and details, and vanished on the Map view.
- **Hover-revealed row actions** (today's `DESIGN_PRINCIPLES.md` §4/§8): fail on touch and keyboard (R13-C2).
- **A „Hărți / Serii de date" link pair in the map editor's row**: the series a map uses are reached from its own
  series section, and the list's switch is one click from „‹ Hărți".
- **Keeping „Copiază datele"** next to Export: a second export that silently drops the filtered-out rows.

## Open questions

1. **„Hartă nouă" still creates a server map at once** (R13-I5). Navigation-wise the prototype keeps today's flow; I
   would create the map on its first save and show „nesalvată" until then. Needs the editor's owner.
2. **Counts on the switch** need the other list's total on each list page (two summary requests, or one count
   endpoint). Drop the counts if that costs a request on every visit.
3. **Undo after a delete** relies on sending the DELETE when the notice closes. If the tab closes within those 8 s the
   delete is lost; acceptable, or send at once and add a restore endpoint?
4. **Search in the lists** filters the loaded page; with more than one page it should be a server search.
5. **A new series that never asks before leaving** (above): is the notice enough, or does the owner want the question?
6. **The Map view's toolbar** and the import's column mapping are unchanged here; only their place in the bar moved.
