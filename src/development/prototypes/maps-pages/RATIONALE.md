# Maps pages, merged and polished (prototype rationale, 8 Dec 2026)

`/development/maps-pages/pages?v=merged` is the design the four real pages are rebuilt from: `/maps/editor`,
`/maps/datasets`, `/maps/datasets/new?draftId=…`, `/maps/datasets/$id`, plus the map editor's head for navigation.
It is prototype C (`maps-pages-c/`, kept as it was) with the pieces of prototype A (`maps-pages-a/`, kept) that the lead
chose, the lead's settled questions 1–7, and one polish pass. Audit ids are from `review/R13-maps-pages-audit.md`; the
decisions are in `proposals/R13-maps-pages-ux-request.md`, „Decisions after the two prototypes”.

Mock data only, shaped like the API (`AdvancedMapAnalyticsMapSummary`, `AdvancedMapDatasetSummary` with
`referenceCount`, the 3,186-row UAT directory compacted into `uats.fixture.json`). No request leaves the page.

## How to move around

The switch at the top is the prototype's, not the design (`chrome=0` hides it). One prototype page plays every route, so
the path is a search value here (`s=`); every other key is the page's own, as on the real route.

| `s=` | Real address | Keys of its own |
|---|---|---|
| `maps` (default) | `/maps/editor` | `q`, `sort=name`, `n` |
| `series` | `/maps/datasets` | `scope=public`, `q`, `sort`, `n` |
| `series-new&draftId=…` | `/maps/datasets/new?draftId=…` | `vq` search, `county`, `filled=0/1`, `valuesView=map`, `details=1` |
| `series-edit&id=s-asistenta` | `/maps/datasets/$id` | the same, plus `from=<mapId>` (opened from a map) |
| `map&id=m-metro` | `/maps/editor/$mapId` (its head only) | |
| `map-missing`, `series-missing` | an unknown id | |

Demo keys: `state=empty|loading|error|many`; on the series page `dirty=1`, `invalid=1`, `leave=1`, `fail=1`.
**„telefon 360”** (`telefon=1`, from A) shows the current address in a 360 × 780 frame, so breakpoints, portals and touch
sizes are the phone's own. „reia datele” undoes this session's deletes, copies and saves.

Useful fixtures: `s-asistenta` (private, used by two private maps: the in-use dialog), `s-biblioteci` (public, used by
two public maps: „Privată” locked), `s-vot` (unlisted, used by none: the confirm-then-undo delete), drafts `d-somaj` and a
copy. Screenshots: `scratchpad/r13/polish-<screen>-1280.png`, `-360.png`, and `-1280-dark.png` / `-360-dark.png` for
the main four.

## Files

- `pages.prototype.tsx` the definition; `pages.shell.tsx` the screen router, the phone frame, the held-delete flush.
- `pages.nav.tsx` the stand-in router (`useGo`, `ScreenLink`, `usePatchSearch`) and the dev switch.
- `pages.hub.tsx` both lists (one hub), rows, menus, drafts strip, delete confirmation.
- `pages.series.tsx` the series page: bar, leave/delete/save flows. `pages.grid.tsx` the filters and the values list.
- `pages.dialogs.tsx` Detalii sheet, note, import, local versions, leave, delete, **in-use** dialogs.
- `pages.map.tsx` the map editor's head (sketch around the real `MapAnalyticsEditorHeader`) and the 404 scenes.
- `pages.parts.tsx` status marks, dot loader, icon button, dates, the touch-size constants.
- **`pages.number.ts`** the value-reading rule, pure, with **`pages.number.test.ts`** (vitest).
- **`pages.held-delete.ts`** delete with undo (decision 2). `pages.store.tsx` the fake server and browser storage.
- `pages.model.ts` fixtures and formatting.

## The design, choice by choice

### Shell and navigation (R13-C1, R13-I21, R13-M1, R13-M3) — from C, both authors agreed

- **Four routes, the path is the tab.** `/maps/editor` and `/maps/datasets` mount one hub; the two tab names are the
  page title („Hărți · Serii de date”), the active one inside the H1 with `aria-current="page"`, the other a link
  (decision 7). Both lists live in `max-w-6xl px-4 sm:px-6`; the series page is full width with its own padding.
- **The tab's one primary** at the right: „Hartă nouă” / „Serie nouă” (a 44 px „+” with its name below 640 px).
- **Every item page has its way back first**: „‹ Serii de date”, or „‹ <map title>” when the series was opened from a
  map (`from=`); the map editor's head row has „‹ Hărți”, its visibility mark, the public map, and „Toate seriile tale
  de date” under its series. A series opened from a map opens in the same tab (today: a new tab).
- **404 scenes** say what is missing and lead to the right list („Mergi la Hărți” / „Mergi la Serii de date”), with
  „Înapoi” when there is history (today: home only).

### The lists (R13-C2, R13-I5, R13-I6, R13-I13, R13-I14, R13-I16, R13-I19, R13-M7) — from C

- Compact tables whose **rows are links** (the title's `::after` covers the row; no button inside a link), **actions
  always visible**: one icon for the most useful secondary (maps: public map; series: „Folosește într-o hartă nouă”) and
  „⋯” with the rest. Below 768 px: title (two lines) and one meta line, and only „⋯”.
- Facts say what they are: „7 versiuni”, „214 din 3.186”, „2 hărți”; dates „azi, 14:10”, „5 dec.”, the full date in
  the tooltip. Status marks are a shape and a plain name (owner, 26 Nov): Privată (grey disc), Nelistată (ring),
  Publică (green disc).
- Maps menu: Deschide harta publică · Redenumește · Publică / Fă-o privată · Creează o copie · Copie dintr-o versiune
  mai veche… · Șterge. Series menu: Folosește într-o hartă nouă · Creează o copie · Vizibilitate ▸ · Șterge.
- Series scope „Ale mele | Publice” in the address (`scope=public`); the public scope fails on its own (R13-I13).
- Loading: the dot loader with a label, under a head that still works. Error: one sentence and „Încearcă din nou”.
  Empty: what the thing is, and the action. Many: past 8 rows a filter field, sortable name and date, 20 rows and
  „Arată încă 20” (R13-I14).
- **Unsaved drafts** („Ciorne nesalvate · doar în acest browser”) above my series, each with „Continuă” and a bin
  (R13-C4 c). A draft is listed only once something is typed into it.

### Deletes (R13-I20)

- **From A: a series that maps use cannot be deleted**, so „Șterge” opens „Seria e folosită în 2 hărți” with the maps
  as links („„…” se poate șterge după ce o scoți din aceste hărți.”), instead of a delete the server then refuses. On the
  series page a map link from there still asks first when there are unsaved changes.
- Otherwise C's rule: confirm only what holds something („„…” are 37 de valori.”), go at once when it holds nothing, and
  every delete ends with „… a fost ștearsă. Anulează” for 8 s.
- **Decision 2, `pages.held-delete.ts`:** the item leaves the list at once; the DELETE is held while the notice shows
  and sent when it closes or is dismissed, or at once when the page is left (`pagehide`; a route change off the hub).
  The series page's own delete moves to the list and hands its hold over (moving to the list does not send it).

### Visibility

- **From A: „Privată” is disabled, with its reason in words, when a public map uses the series** („O hartă publică o
  folosește, deci nu poate fi privată.”), both in Detalii and in the row's Vizibilitate submenu (as a line under the
  choices: a tooltip on a disabled item cannot be reached on touch).

### The series page (R13-C3, R13-I2, R13-I3, R13-I4, R13-I11, R13-I15, R13-I17, R13-M4, R13-M5, R13-M10, R13-M11, R13-M15) — from C

- **One two-line bar, 56 px, sticky:** back · the series' title as H1 (it opens Detalii) and one line under it with
  visibility · „în N hărți” · the save state; then undo, redo, Detalii, Importă, Exportă ▾, „Versiuni în acest browser”,
  „⋯” (Folosește într-o hartă nouă, Creează o copie, Deschide pagina publică, Șterge seria / Renunță la ciornă) and
  **Save, the one primary** („✓ Salvată” disabled when clean; Ctrl/⌘+S). No floating pill, no false „este publicat”
  banner. Below 768 px: back, title, „⋯” and Save only. This is why C was the base: A's Detalii strip took grid height.
- **Detalii in a side sheet** (full width on a phone): Titlu (obligatoriu), Unitate, Descriere, Cine o vede (three
  choices with one line each), Text despre serie. Saving untitled opens it with the title marked.
- **Values first:** filters (Tabel | Hartă, search, county with a name, „Doar completate N”), then one row per UAT in
  Romanian name order on both pages. Grid columns UAT · Județ · Valoare (unit once, in the head) · Notă · SIRUTA last.
  On a phone one row per UAT: name, „county · SIRUTA”, a value field and a 44 px note button; nothing sideways.
- **From A: „1 valoare nu e număr · arată-mi”** (was C's „2 valori greșite · arată”), scrolling to the first and
  putting the cursor in it; the save refusal says the same words („Nu se poate salva: 2 valori nu sunt numere.”,
  action „Arată-mi”).
- Notes: a muted icon when empty, the note's first words when set; dialog „Notă · Victoria”, Text | Link | Markdown.
- Import „Importă valori”: Lipește | Din fișier; recognised and unrecognised lines, with the reasons per line
  (R13-I11, R13-M14: Inter, not mono, in the box); the file reader loads SheetJS only when a file is chosen (R13-I8).
- **Typing** (C): each field keeps its text and hands it up on blur or Enter (Enter → next row, ⇧Enter → previous, Esc
  drops the typing), so a keystroke redraws one row (R13-I1); every value field is named „Valoare pentru Victoria,
  Iași” (R13-I19). Undo/redo sit in the bar, so they also work on the Map view and for Detalii (Ctrl/⌘+Z, ⇧Z, R13-M10).
- **After a save** (C): a new series becomes `/maps/datasets/$id` (replace) with „Seria „…” e salvată. [Folosește
  într-o hartă]”; a used one says „Salvată. Cele 2 hărți care o folosesc arată deja valorile noi.”; a failed save keeps
  the work and offers „Încearcă din nou”, never „Failed to fetch”.
- C's remaining audit answers hold unchanged: the dot loader, not a spinner (R13-M8); the map tab frames the whole
  country (R13-M12, a placeholder here); the note dialog says the codes once (R13-M13); the page scrolls as one with a
  window virtualizer, no box inside the page (R13-M17). C's `maps-pages-c/RATIONALE.md` has the longer reasoning.
- **Type scale:** the hub's H1 is the DESIGN page title (`text-2xl font-semibold tracking-tight`, `text-xl` below
  640 px). The series page's H1 is `text-lg` in a 56 px tool bar, the size of a section title: a deliberate exception for
  a tool surface (the owner's „compact heads”), so the values keep the height.

## Settled questions (lead, 8 Dec) and where they live

1. **A new series never asks before leaving.** Every edit is kept in this browser and listed under „Ciorne nesalvate”;
   leaving says where it stays. A saved series with changes asks (Rămâi / Pleacă fără să salvezi / Salvează și
   pleacă) on every in-app way out (back, the in-use map links, „Folosește într-o hartă nouă”), and **`beforeunload`
   warns** while it has changes (`warnOnUnload` in `pages.series.tsx`; never for a new series).
2. **Delete + undo by holding the DELETE** (above, `pages.held-delete.ts`).
3. **Counts on the switch only from lists already answered.** The active list's count shows; the other tab's (and
   „Publice”) only after that list was seen in this visit (`store.markSeen` / `hasSeen`, the stand-in for a cached
   query). Never a request for a count. „Ale mele” no longer repeats the head's count.
4. **„Hartă nouă” creates the map at once** (unchanged; „Folosește într-o hartă nouă” creates it with the series).
5. **Reading a number: `readNumber` in `pages.number.ts`, tested.** „,” is the decimal mark; „.” groups thousands
   when every dot is followed by exactly three digits and the first group is 1–3 digits, not 0 („1.234” → 1234,
   „1.234.567” → 1234567, „1.234,5” → 1234,5); otherwise one dot is a decimal mark („12.5” → 12,5, „0.125” → 0,125).
   Spaces group thousands; a leading sign (also „−”) is allowed. Refused: „1,234.5”, „1.234.5”, „12,5,3”, „5,”, „1e5”,
   text. The field shows the understood value on blur, ungrouped and with every digit typed (no rounding), and the API
   gets `api` („1234.5”), a decimal string, never a float round trip. Pinned edge beyond the decision's words:
   **„1234.567” is read as 1234,567** (its first group has four digits, so it is not a grouped number); flip it in
   `GROUPED` if the lead reads the rule literally. The import preview shows the first three lines as understood.
6. **„Doar completate” on by default for a saved series with values** (not for a new series or a draft: those open on
   all rows, where the next value is typed). Searching under it always offers „Caută „…” în toate cele 3.186”,
   keeping the search (C offered it only at zero matches and cleared the search).
7. **Title-as-tabs** with the underline on the active one and on hover for the other; links with
   `aria-current="page"`; the H1 is a real box (C's `display: contents` H1 can lose its heading role).

## Polish pass (what changed and why)

- **Hub column heads** were 4 px left of their cells (head `px-3`, rows `pr-2`): aligned.
- **Ages**: „acum 22 ore” → „acum 22 de ore” (the plural rule from 20 on, also for minutes).
- **„● Privată · ● Salvată”** were two identical grey discs: the saved state is now a check.
- **Phone meta lines** wrapped with a dot stranded at the line end: each separator travels with its fact.
- **UAT kind** („Comună”) shown only when it is not a commune: the phone line no longer cuts the SIRUTA code, and the
  grid lost 2,800 repeats of one word.
- **Touch targets ≥ 44 px on a phone**, measured by a sweep: menu items (`MENU_TOUCH`), dialog buttons (`TOUCH`),
  one-line fields in Detalii, note and import toggles, filters, the county select, the back link, the „nerecunoscute”
  toggle, the overwrite checkbox, the map head's „Toate seriile tale de date”. The series title's target is its
  `::after` over title and status line (44 px+ without making the bar taller).
- **The shared Dialog's close „×”** is 16 px with the English name „Close”: hidden on these dialogs (each has its own
  Anulează / Închide, and Esc).
- **County select** cut „Toate județele” at 360: wider; now named and with a focus ring, `color-scheme: dark` in dark mode.
- **Focus rings** added to the hand-made buttons (scope, view and dialog toggles, select, invalid link, title button).
- **Contrast**: inactive toggle labels `foreground/75` instead of `muted-foreground` on the toggles (R13-I19).
- **First-person names** („Ce serii arăt”, „Cum arăt valorile”) → „Seriile tale sau cele publice”, „Vezi valorile ca
  tabel sau pe hartă” (one form of address, tu).
- **The search-under-filter strip** said the count the footer already says: now only the action.
- **Map editor head** listed the same two series for every map, so a public map showed a private series, against the
  lock rule: maps now carry `seriesIds` and the head, the in-use list, the „Privată” lock and every „folosită în N”
  come from that one relation; public series in a map offer „Vezi valorile”, not „Editează”.
- **Prototype-only text removed from the UI** (audit ids in the map-tab placeholder).
- The empty note button has a tooltip („Adaugă o notă”), like the filled one.
- **The row's Vizibilitate submenu** opened sideways off a 360 px screen: on a phone the three choices (and the lock
  reason) sit in the menu itself under „Cine o vede”; the submenu stays from 768 px.
- **The phone status line** clipped „Nesalvată” beside Save: while there is something to save, the save state takes
  the line and the visibility mark waits in Detalii (it returns once saved).
- **Search strip wording** uses the decided „Caută „…” în toate cele 3.186” in both places it appears.
- Dark mode: radios and the import checkbox take the dark scheme, like the select.
- The phone frame was checked: the iframe renders, the switch is hidden inside it, navigation inside keeps `cadru`, the
  outer chips move it (`polish-0-phone-frame-1280.png`). The harness's own header still shows inside the frame.
- Radio and checkbox use `accent-primary`; the series title has a hidden description saying it opens Detalii.
- Delete confirmations no longer say „acolo nu se va mai vedea” (a used series never reaches the confirmation now).

## Rejected (kept from C, still holds)

`?tab=` on both routes (two addresses for one view); a docked Detalii panel; a leave dialog for new series; Save turning
into „Folosește într-o hartă”; tabs above the title; a `<table>` that collapses on phones.

## Readings of binding text the lead may flip

1. **„1234.567” is read as 1234,567** (a decimal), not 1234567: the first group has four digits (`GROUPED` in
   `pages.number.ts`; one test).
2. **„Doar completate” is on only for a saved series** with values, as decision 6 says; a local draft with values (or a
   copy) opens on all rows (`filledDefault` in `pages.series.tsx`).
3. **A held delete survives a move between the two hub tabs and the series page's own move to the list**; any other
   route change and `pagehide` send it (`HUB_SCREENS` in `pages.shell.tsx`).

## What the real build must watch

- **Held delete**: the hold must live outside the page component (the series page's delete navigates); send with
  `keepalive`; flush on `pagehide` and on navigating to any route other than the two hub paths. The server may still
  refuse a held DELETE (a map started using the series during the 8 s): put the row back and say so, never „Failed to
  fetch”.
- **In-use list**: the list API gives only `referenceCount`; the maps come from the refusal (`DatasetInUseError`) or a
  new lookup. A public series can be used by other people's maps, which the author cannot open or change: the dialog
  then needs a line for those („și în N hărți ale altor oameni”) and the „Privată” lock applies to them too.
- **Publishing a map that uses a private series** („Publică harta” in the list): the server then has a public map on a
  private series, which the „Privată” lock says cannot be. Decide: refuse with the series named, or make the series
  unlisted with the map's publish (and say so in the notice).
- **Counts**: read them from the TanStack Query cache (`getQueryData`) of the list queries; no count when absent.
- **Numbers**: use `readNumber` as is (and its tests) for typing, paste and file import; send `api`, keep `display`.
- **`beforeunload`** only while a saved series has changes (`enableBeforeUnload` tied to dirty).
- **Shared UI debts seen here**: `Dialog`'s close button („Close”, 16 px); the global `Toaster` sits over the phone
  bottom bar for 8 s (raise its mobile offset above the bar) and its action button („Anulează”) is 24 px tall;
  `DropdownMenuItem` is 32 px on touch; the 404 scene's `SCENE_BUTTON` is 40 px.
- **Lazy loading** (R13-I7, R13-I8): the preview dialog and SheetJS load on use; the UAT directory after the bar.
- `lang` must ride on every link and `navigate` (R13-I9); the prototype carries it in `carried()`.
- The map editor's own header (`MapAnalyticsEditorHeader`) still has 32 px targets on a phone (outside this round).
- **Tab order in the values filters**: from 768 px „Doar completate” is drawn last (`md:order-last`) but comes second in
  the DOM, so Tab reaches it before the search. Build that row so DOM order is visual order at both widths (on a phone
  it shares the first line with Tabel | Hartă).
- Keyboard walk (hub and series bar, 1280): every stop has a visible ring; row links ring the whole row.
