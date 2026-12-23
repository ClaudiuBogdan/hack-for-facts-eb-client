# Group editor redesign: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/entities/group` and „Modifică grupul" get the landing's search, made for choosing several, with the group in a panel beside it.

**Architecture:** Two new components in `src/features/entity-groups/components/`: a picker (search and dropdown) and a panel (the group). `GroupEditor` keeps the draft's rules, its announcements and its focus rules, and lays the two out. The page and the window („Modifică grupul") use it as today.

**Tech stack:** React 19, Base UI 1.8 `Combobox`, Radix Dialog (shadcn), TanStack Query and Router, Lingui, Tailwind v4, Vitest, Playwright (`integration`).

**Spec:** `docs/superpowers/specs/2026-12-22-group-editor-design.md`, above all its section „The redesign". The approved prototype is the reference for layout, classes and texts: `src/development/prototypes/entities/group-editor.new-*` and its RATIONALE. Copy from it; it stays in the repository, and nothing outside `src/development/` imports from it.

## Global constraints

- Approved to build (owner, 23 Dec, 19:47Z). Nothing is pushed.
- No file under `src/features/landing/` changes. The only shared files that change are `src/components/entities/EntitySearch/*` (Task 3).
- `/entities/$cui` and its files do not change.
- Every read passes the query's abort signal (the prototype drops it; do not copy that), and names come from `useDraftMembers`, one read per list under the group page's own key.
- Everything printed or announced that may hold a pasted number goes through `withoutPersonalCodes`, as today.
- The search sends the same analytics events as today, with the same properties (`useEntitySearch.ts`), and nothing more.
- Texts: Lingui macros with Romanian source. `messages.po` changes only in Task 3.
- One set of buttons and one count in the DOM at every width: placed by CSS, not drawn twice. (The prototype draws them twice; do not copy that.)
- No radius above 8 px, no pill, no gradient in what is rebuilt (DESIGN.md).
- The repository is public: no 13-digit runs; no real or valid personal code in tests, use the mask mock of `group-editor.test.tsx`.
- Commits: subject at most 50 characters, no attribution trailers, only the task's own paths, through the lock.

## Review focus

1. **A press on a row in the window:** the list is drawn inside the dialog, so the press is not one outside it and raises no „Renunți la modificări?". Task 2.
2. **Escape in the window** with the list open, with text and no list, with neither: closes the list, empties the text, leaves (and asks, if changed). Task 2.
3. **A slow or late answer:** a press or Enter while the list is of an older text does nothing. Task 1.
4. **A full group (100):** a press on a new result adds nothing and says the limit; a press on a chosen one still takes it out. Task 2.
5. **Backspace in the empty field** never takes an institution out. Task 1.

---

### Task 1: The picker and the panel

**Files**
- Create in `src/features/entity-groups/`: `lib/institution-place.ts` + `.test.ts`, `components/institution-picker.tsx` + `.test.tsx`, `components/group-panel.tsx` + `.test.tsx`
- Modify: `hooks/use-draft-members.ts` (a row carries its place)

**Interfaces — produces**
```ts
// lib/institution-place.ts
export type InstitutionPlace = { readonly isUat: boolean; readonly locality: string | null; readonly county: string | null }
export function placeText(place: InstitutionPlace): string | null

// hooks/use-draft-members.ts: DraftRow loses `county`, gains
readonly place: InstitutionPlace | null
// lib/group-draft.ts: DraftMember `county` gives way to `place: InstitutionPlace | null` (null for a pasted code), so a pick's row is complete at once

// components/institution-picker.tsx
type InstitutionPickerProps = {
  readonly chosen: ReadonlySet<string>
  readonly inputRef: RefObject<HTMLInputElement | null>
  readonly onAdd: (entity: EntitySearchNode) => void
  readonly onRemove: (entity: EntitySearchNode) => void
  /** True when the paste was a list and was taken over. */
  readonly onPasteText: (text: string) => boolean
  readonly portalContainer?: HTMLElement | null
  readonly autoFocus?: boolean
  readonly scrollToTopOnFocus?: boolean
}

// components/group-panel.tsx: the prototype's GroupPanel, with refs in place of its own focus rules
```

If `DraftMember` changes, every maker of one changes with it (`edit-group-sheet.tsx`, `group-editor.tsx`, tests); keep the old editor working until Task 2.

- [ ] **`placeText`, tests first** (county names as `countyOf` writes them):

| isUat | locality | county | text |
|---|---|---|---|
| true | MUNICIPIUL CLUJ-NAPOCA | CLUJ | Primărie · Jud. Cluj |
| false | MUNICIPIUL CLUJ-NAPOCA | CLUJ | Cluj-Napoca · Jud. Cluj |
| false | JUDETUL CLUJ | CLUJ | Jud. Cluj |
| false | ORAȘ TÂRGU NEAMȚ | NEAMȚ | Târgu Neamț · Jud. Neamț |
| true | SECTORUL 5 | MUNICIPIUL BUCUREȘTI | Primărie · București |
| false | SECTORUL 5 | MUNICIPIUL BUCUREȘTI | Sectorul 5 · București |
| false | null | CLUJ | Jud. Cluj |
| false | null | null | null |

- [ ] **The picker, tests first** (`searchGroupInstitutions` mocked, `useDebouncedValue` as identity, as in `group-editor.test.tsx`):
  - asks `searchGroupInstitutions(text, 8, signal)` from three characters on (`MIN_QUERY_CHARS`); one character shows „Încă 2 caractere pentru a căuta.", two „Încă un caracter pentru a căuta."
  - a press on a result calls `onAdd` once; the list is still open, the field has the focus and its whole text is selected
  - options carry `aria-selected`; a press on a chosen one calls `onRemove`, not `onAdd`
  - Enter with no row chosen adds the first result; when the first is already in the group it does nothing
  - while the shown list belongs to an older text, a press and Enter call nothing
  - Up from the first row returns to the field and does not go round to the last
  - Escape closes the list and keeps the text; the next one empties the text
  - Backspace in the empty field calls nothing
  - a paste with `onPasteText` true leaves the field as it was; with false it goes into the field
  - failed and empty searches show the landing's sentences („Căutarea nu a răspuns.", „Niciun rezultat pentru …")
  - a name has at most two lines (`line-clamp-2`), and the matched letters are in `mark`
  - `scrollToTopOnFocus` scrolls on focus and not on a press in a focused field; `autoFocus` focuses at mount with no keyboard ring
- [ ] **The panel, tests first:** the region „Instituțiile din grup"; the name field „Numele grupului (opțional)", at most 80 characters, its placeholder the automatic title from two institutions on; one place to fill at one institution, two at none, none at two; a press on one calls `onFill`; „Șterge tot" only from two rows; „Am șters tot." with „Pune-le înapoi" while it is offered; the names retry line; each ✕ named „Scoate <name>".
- [ ] **Run** the new tests and `src/features/entity-groups`: all pass. **Commit:** `feat(entities): picker and panel for groups`

Notes: „Șterge tot" is `t({ message: 'Șterge tot', context: 'group editor' })`, since its English is „Delete all" and the filters' is „Clear all". The dropdown keeps what the prototype found out: `onOpenChange` cancels a close whose reason is `item-press`; `onInputValueChange` takes only `input-change` and `clear-press`.

### Task 2: The editor, the page and the window

**Files**
- Modify: `components/group-editor.tsx`, `components/new-group-page.tsx`, their tests
- Rename: `components/edit-group-sheet.tsx` → `components/edit-group-dialog.tsx` (+ test), with its import in `group-page.tsx`

**Interfaces**
- Consumes: Task 1.
- Produces: `GroupEditor({ draft, members, onChange, layout: 'page' | 'dialog', intro?, portalContainer?, autoFocus?, children })`; `intro` stands above the search (the page's title and sentence), `children` are the buttons.

- [ ] **`GroupEditor`:** picker, hint and notices on the left; panel with the buttons at its foot on the right; one column below the breakpoint. Below 768 px the buttons are the bar at the bottom of the screen (today's classes for the page, room for the site's own bar included; at the foot of the window in the dialog), with the count or what is still missing beside them. Keep every rule the current file and its tests state for: announcements, codes left out and the box that names them, the limit and its overflow text, `unchangedByPaste`, „Pune-le înapoi" and when it ends, where the focus goes after ✕, after deleting all, after putting back and after the retry.
- [ ] **`NewGroupPage`:** `RuledFrame`, title and sentence as `intro`, classes from the prototype. Its address rules do not change.
- [ ] **The window:** `Dialog` in place of `Sheet`; the list drawn inside it (`portalContainer`); the field takes the focus on a wide screen and not on a phone; Escape as in the spec, in place of `leaveSearch`. `DiscardQuestion`, `useBlocker`, `returnToOwnStep`, `GroupEditing`, `EditGroupButton` stay as they are.
- [ ] **Tests:** change what the spec changes, keep the rest. A test may go only when the spec ends the behaviour it states; list each one in the report with the reason. Add the five of „Review focus" that belong here, and one that finds a single „Arată grupul" and a single „Vezi bugetul" link in the DOM.
- [ ] **Look at it** on http://127.0.0.1:3007 (`/entities/group`, `/entities/group/4270740-4305857`) at 1280, 1024, 768, 390 and 360 px, light and dark (`ui-theme` in localStorage and cookie), Romanian and `?lang=en`: pictures in the report's folder.
- [ ] **Run** `src/features/entity-groups` and `src/routes` tests: all pass. **Commit:** `feat(entities): the group editor's new design`

### Task 3: Browser tests, texts and the shared field

**Files**
- Modify: `tests/integration/group-editor.spec.ts`; `src/locales/{en,ro}/messages.po` and what `yarn i18n:compile` writes; `src/components/entities/EntitySearch/{index.tsx,useEntitySearch.ts,SearchResultItems.tsx}` and their tests

- [ ] **Browser tests:** fit the helpers to the new rows (the CUI has no „CUI" before it) and „Șterge tot"; keep every scenario; add: two results chosen from one search, with the list open and the group growing beside it; a chosen one pressed again; the Escape ladder in the window; on a phone „Gata" returns to the group.
- [ ] **The shared field:** remove `source` (and `EntitySearchSource`), `renderResultIcon`, `wrapResultNames` and only their tests. `renderResultTrailing` stays (`buget-entity-selector-gate.tsx`), and so do the translated texts, the long name's „…" and the arrow keys' scroll.
- [ ] **Texts:** entries for this plan's messages only, `ro` and `en` filled, stale references and unused entries of this feature removed, no duplicate id; then `yarn i18n:compile`. English:

| Romanian | English |
|---|---|
| Șterge tot (context „group editor") | Delete all |
| Am șters tot. | Everything was deleted. |
| Alege prima instituție / Alege a doua instituție | Choose the first institution / Choose the second institution |
| Un grup are cel puțin două instituții. | A group has at least two institutions. |
| Nicio instituție în grup | No institutions in the group |
| # instituție / instituții / de instituții în grup | # institution / institutions in the group |
| Nume sau CUI. | Name or CUI. |
| Niciun rezultat pentru <0>…</0>. <1>Încearcă numele complet sau CUI-ul.</1> | No results for <0>…</0>. <1>Try the full name or the CUI.</1> |

- [ ] **Run** the units of both folders, `src/lib/act-catalogs.test.ts` and the parts test, then `group-editor.spec.ts` and `entity-group.spec.ts` on their own port: all pass. **Commit:** `test(entities): the new group editor end to end`

## After the tasks

Two independent reviews of the whole change (Opus, high): one for behaviour, focus and screen readers, one for the address, history, data and shared code. Then the full check, the units, a build with the weight of the two routes against dev, the browser tests and the extract comparison; then the owner sees it on the preview before anything is pushed.
