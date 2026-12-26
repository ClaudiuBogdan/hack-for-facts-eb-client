# Create and change a group of institutions (design, 22 Dec 2026)

Status: Live. The first version since 23 Dec 2026, about 15:00Z; the redesign (last section) since 24 Dec 2026, about 09:15Z, approved by the owner for dev, then production.
Extends `2026-12-05-entity-groups-design.md` (the group page). Prototype: `src/development/prototypes/entities/group-editor.*`
(`/development/entities/group-editor`, variants `creare`, `modifica`, `intrare`), with its `group-editor.RATIONALE.md`.

## Intent

`/entities/group/<CUIs>` is live and no page links to it: a reader has to write the CUIs by hand. Readers know names,
seldom CUIs. They need a way to put a group together, and to change one they are looking at.

## Decisions (owner, 22 Dec, question dialog)

- **The prototype's form** ("Approve"): one editor, used as a page at `/entities/group` and in a sheet behind „Modifică
  grupul" on the group page. It works on a draft; the figures are read once, when the reader asks for the group.
- **Search** ("Main search in the editor"): only the group editor uses the site's main search, limited to institutions;
  each result is checked against the public institutions list. The shared search field gets one optional setting; every
  other page keeps its search as it is.
- **Entry** ("Yes, text only, no icon"): a quiet „Creează un grup" link on `/public-institutions`, in the row with „Filtre"
  and „Întrebări", with slightly smaller spacing on phones.

Carried over from 5 Dec: at most `MAX_GROUP_MEMBERS` (100) institutions, a name of at most 80 characters, no ready-made
groups, pages of this family kept out of the index and out of the sitemap.

## What the reader gets

1. **`/entities/group`** (404 today): title „Grup nou de instituții", one sentence, the editor, „Vezi bugetul grupului" („Vezi
   bugetul" on a phone, in a bar at the bottom of the screen). The draft is in the address (`?cuis=` sorted and dashed,
   `&name=`), so a reload or a shared link keeps it.
2. **The editor:** search by name or CUI; a paste of two or more codes adds them all; the list, newest first, each with a ✕;
   „Golește"; an optional name. Under two institutions the action is off and says why. Codes that are no public
   institution are named in one line, as on the group page.
3. **„Modifică grupul"**, in the heading of „Instituțiile din grup": the same editor in a sheet (right side; from the bottom on
   a phone). „Arată grupul" changes the address as a step in the history, and keeps the year, the report and the other
   choices. „Renunță", Escape and a click outside change nothing.
4. **„Creează un grup"** on `/public-institutions`.

## Search, checked on the dev API (22 Dec)

The shared field matches the words of the official name only. Main search (`searchEntities`, `docTypes: ['organization']`)
against it, first answer:

| Typed | Shared field | Main search |
|---|---|---|
| primaria apahida | nothing | Comuna Apahida |
| florești cluj | nothing | Comuna Floresti, Cluj |
| cluj-napoca | eight others, without the city | Municipiul Cluj-Napoca |
| spitalul judetean cluj | nothing | Spitalul Clinic Judetean de Urgenta Cluj |

All 71 distinct institutions found by twelve such searches were on the public institutions list. The search and then the list
took 0.1 to 0.25 s together. Known limit: „consiliul judetean cluj" does not find „Judetul Cluj" in either search.

## Approaches

- **The editor asks the main search, then the public list for those codes (chosen).** The list decides what can be added and
  gives the locality and the county, so the rows look like the shared field's. If the main search cannot answer, the
  shared field's own search is asked instead.
- **Main search results shown as they come.** One read less, but its county names are spelled in several ways and nothing
  would confirm a result before it is added.
- **A new search field for the editor.** No shared change, but a second copy of keyboard, focus and phone behaviour.

## Not in this version

Ready-made groups; „Adaugă într-un grup" on an institution's page (that page must not change); a filtered
`/public-institutions` ranking turned into a group; the editor in place of the „prea puține instituții" page.

## Added on 23 December

Improvements the owner chose after the final reviews:

- **The shared field speaks the page's language.** „Se caută…", „Nicio instituție găsită pentru …" and „Căutarea nu a răspuns. Încearcă
  din nou." on every page that has it; a long name ends in „…".
- **A long list is not lost by one press.** After „Golește" the place of the list offers „Pune-le înapoi" until an institution is added
  (a pasted code that is none does not count); a newer name stays. A changed sheet asks „Renunți la modificări?" before every way
  out: „Renunță", ✕, Escape, a press outside, Back, Forward and links. „Arată grupul" never asks, nor does closing the tab, or a Back that
  leaves the site. Back and Forward are undone by the sheet itself: the router's own undoing is one step forward, whatever was pressed.
- **A plus sign in the editor's results**, a check mark for an institution already in the group. Other pages keep the icon for
  opening a page.
- **Two lines for a long name in the editor's results** (page and sheet), then „…"; the other pages keep one line.
- **No data notice on `/entities/group`,** which shows no figure. A group's own page keeps it.
- **The arrow keys keep the selected result in view** on every page with the shared field: the list scrolls just enough to show it.

Known limits:

- **A page that reloads itself loses the sheet's changes, without a question.** When a script of the page fails to download, the site
  loads the page again once (`src/lib/chunk-recovery.ts`); the open sheet and what was changed in it are gone. The group page still
  downloads scripts after „Modifică grupul" appears, so one failed answer is enough. `/entities/group` keeps its list in the address.
- A Back that leaves the site, and closing the tab, do not ask.

## The redesign (23 December, approved by the owner)

The owner, about the live editor: „I don't like the search component and dropdown. I prefer the new search like in the landing page search
and dropdown. We want a better design." Then, on the prototype: „I would use "delete all" or "sterge tot" instead of goleste", and „Yes, build it".
Prototype: `src/development/prototypes/entities/group-editor.new-*` (`?v=creare-nou`, `?v=modifica-nou`), with the last section of its
RATIONALE. It decides the layout, the look and the texts. Everything this document says above still holds, except:

- **The search is the landing's,** made for choosing several: its field, dropdown, row, marks and messages. A press on a result adds it and the
  list stays open; a press on a chosen one takes it out. After a press the text is selected, so the next name typed replaces it. Enter with no
  row chosen adds the first result, never takes one out. The search behind it stays `searchGroupInstitutions`.
- **A result and a chosen institution are the same row:** the name (two lines at most in the results), „Primărie · Jud. Cluj" for a place's own
  institution or „Cluj-Napoca · Jud. Cluj" for any other, the CUI at the right, then + or ✓ in the results and ✕ in the group.
- **The group is a panel beside the search** from 1024 px on the page and 768 px in the window, under it below that. Its title is the group's
  name, written in place; its foot has the buttons. The list scrolls inside the panel on a wide screen, so the buttons stay in view.
- **Two places to fill:** while a group has under two institutions, the missing ones are empty places that lead to the search.
- **„Modifică grupul" is a window** as tall as what it holds, the whole screen on a phone, in place of the side sheet. Its question before changes
  are dropped, and its rules for Back, Forward, links and focus, stay as they are. Escape closes the list, then empties the text, then leaves.
- **On a phone** the results cover the group, so their foot says how many are in it and has „Gata".
- **„Șterge tot" / „Delete all"** in place of „Golește".

### Approaches

- **A picker of the editor's own, on Base UI's `Combobox` with `multiple`, drawn with what the landing's search exports (chosen).** No file of the
  landing changes. It tells a screen reader which results are chosen.
- **A „choose" mode inside `LandingSearch`.** One component, but its rows are links, it closes after a press, takes ⌘K and is used on some fifteen
  pages of other sessions.
- **The old shared field with the landing's look.** Changes four other places nobody asked to change, and still covers the group.

The three options of the shared field that only the editor used (`source`, `renderResultIcon`, `wrapResultNames`) go away with it.

### Added while building it

- A search nobody answered can be asked again: Enter, or „Încearcă din nou" in the list. It never asks by itself.
- A text with a personal code is not searched for: the list says there is no result, with the code masked.
- The group's page no longer hides itself for a moment after loading, while the breakdown waits for the names of the categories. A window open at that time lost letters.

Known limits: Safari, a real phone and a real screen reader were not tried. When the scripts with the categories' names cannot be downloaded, the page reloads once and then says so, as every page of the site does.
