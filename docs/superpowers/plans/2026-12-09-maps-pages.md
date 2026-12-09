# Maps pages (R13) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Implementers never commit: each task ends with a **Report** step; the lead reviews, then commits.

**Goal:** Rebuild `/maps/editor`, `/maps/datasets`, `/maps/datasets/new?draftId=` and `/maps/datasets/$id` (plus the map editor's way in and out) from the approved `maps-pages` prototype, on the real API, with the audit's bugs and performance items fixed.

**Architecture:** A new feature folder `src/features/maps-hub/` holds what the four pages share (search readers, `lang`, titles, status marks, dates, cached counts, the held delete) and the hub: one page component mounted by both list routes, the path being the tab. The data-series page is rebuilt in `src/features/advanced-map-datasets/` on top of the existing draft store, history and local-snapshot hooks (kept; their data rules change), with new view components beside the 1,617-line `dataset-editor-page.tsx`, which is deleted in the last task once nothing imports it. Each task switches a route only when its page is complete, so the app works after every task.

**Tech Stack:** TanStack Start (SSR) + file routes, TanStack Query (`useInfiniteQuery` for series lists), TanStack Virtual (window virtualizer), React 19 **without** the compiler, Lingui 6 (`.po` loaded directly), sonner 2, shadcn/Radix, Tailwind 4, Vitest + Testing Library.

**Spec (read all, in this order):**
- Decisions (binding, incl. the log rulings): `/home/sysadmin/projects/agent-sessions/client-maps-editor-20261205/proposals/R13-maps-pages-ux-request.md`
- Audit (ids R13-C*, I*, M*; §7, §9): `/home/sysadmin/projects/agent-sessions/client-maps-editor-20261205/review/R13-maps-pages-audit.md`
- Prototype: `src/development/prototypes/maps-pages/` — `RATIONALE.md` first, then the `pages.*` files. **Precondition:** the lead ports `maps-pages`, `maps-pages-a` and `maps-pages-c` into this branch before Task 1; until then read them in `src/development/prototypes/maps-pages/`. Screenshots: `/tmp/claude-1000/-home-sysadmin-projects-worktrees-client-maps-editor/c2995a6f-c4b1-4e2f-867e-b046de9d6812/scratchpad/r13/polish-*.png`.
- Rules: `/home/sysadmin/projects/agent-sessions/client-maps-editor-20261205/briefs/COMMON.md`, `AGENTS.md`, `DESIGN.md`, `src/features/advanced-map-analytics/DESIGN_PRINCIPLES.md`.

## Global Constraints

- **Visual source of truth (9 Dec):** the prototype at commit `6042aaf04` (`src/development/prototypes/maps-pages/`, design iterations 1–11 in the request's log). Where a task's text differs from it on layout, labels or which controls show (e.g. drafts under the saved list, no „Folosită în" column, the series bar of undo · redo · Importă · „⋯" · Save), the prototype wins; behaviour rules in the task text still bind. Simplest code that meets the rule (owner: "keep the code clean, avoid complex code").
- Work in `/home/sysadmin/projects/worktrees/client-maps-editor` (branch `feat/maps-editor-20261205`). Edit only the files your task lists, their tests, and the two catalogues `src/locales/{en,ro}/messages.po`. No git writes. No network, dev server, browser or database.
- Tests: `/home/sysadmin/projects/agent-sessions/client-maps-editor-20261205/tools/unit.sh <test files…>`. Type check + lint once at the end of a task: `/home/sysadmin/projects/agent-sessions/client-maps-editor-20261205/tools/check.sh` (must end with 0 errors, 0 warnings). Never `yarn test`, `yarn check`, `vitest`, `tsgo`, `eslint` directly.
- Never import from `src/development/**` (prototypes are dev-only and stay untouched; copy what you need). Never delete a prototype.
- **Catalogues (overrides COMMON.md's "do not edit `src/locales/**`" for this plan):** every new user-facing text is a Lingui macro with an **English** msgid; the implementer adds the entry by hand to both `.po` files in the extract format (`#: <path>:<line>` lines, `msgid`, `msgstr`, blank line), at its alphabetical place by msgid; `en` msgstr = msgid; `ro` msgstr = the prototype's Romanian, verbatim (informal „tu", diacritics, „…" quotes, `…` one character). Before adding, grep `src/locales/en/messages.po` for the same English: reuse it, never add a second entry with the same msgid. No `yarn i18n:extract`, no `--clean`. Plurals: `plural(count, { one: '# value', other: '# values' })` on a **named variable**; the ro msgstr gives `one`, `few` (0 and 2–19) and `other` (20+, with „de"): `{count, plural, one {# valoare} few {# valori} other {# de valori}}`.
- Romanian words: „serie de date" / „serii de date" (never „set de date", „dataset"); „tu" everywhere (never „dvs.", „-ați/-eți/-iți" imperatives).
- **SSR:** `validateSearch` never throws and returns every key it was given (unknown keys such as `lang` pass through); invalid values of a route's own keys are dropped, valid ones returned unchanged. Nothing reads `window`, `document`, storage, `matchMedia`, the query cache's counts or `Date.now()` at module scope or during the first render of a page `/maps/editor/` server-renders (use `useSyncExternalStore` with a server snapshot, or an effect).
- **`lang`:** every `Link`, `navigate`, toast action and `href` on these pages carries `useMapsLangSearch()` (Task 1). No exceptions: post-save replace, 404 buttons, in-use links, back links, „Hartă nouă".
- React 19 runs **without** the compiler: values passed to `memo` rows, the virtualizer or effect deps are `useMemo`/`useCallback`-stable; no object/array literal deps.
- Public repository: no run of 13+ digits anywhere (fixtures use ISO date strings, never epoch milliseconds; SIRUTA/CUI test codes ≤ 6 digits).
- Real data only: no mock rows in the UI. Never show an API's raw message, `Failed to fetch`, a raw enum (`private`) or English to a Romanian reader.
- Design: status = small coloured shape + plain name (`VisibilityMark`, `SaveMark`), never a tinted pill; the dot loader, never `LoadingSpinner`; no gradients; Tailwind utilities only; shadcn first. Below 768 px every target is ≥ 44 px (`TOUCH`, `MENU_TOUCH`, `IconAction` from Task 1).
- Numbers in the series editor follow decision 5 through `readNumber` (Task 8). **A draft row's `valueNumber` holds the display form** (comma decimal, no grouping: „1234,5"), or the author's text when it is not a number. Server/API strings are dot-decimal and are converted only by `apiNumberToDisplay`; they never pass through `readNumber`/`tidyValue`. What is sent to the API is `readNumber(display).api`.
- Errors: no `console.*`; follow the feature's existing reporting path for unexpected failures.

## Review Focus

Inputs the spec implies, no single task's happy-path tests would catch, and most likely to hurt a real author (each has a pinned test in the owning task):

1. **A three-decimal value round trip** — an API value `"1.234"` (one point two three four) must show „1,234", save back as `"1.234"`, export to CSV as „1,234" and re-import as 1,234; an XLSX numeric cell 1.234 likewise. Never 1234. (Task 8, `read-number.test.ts` and `draft.test.ts`.)
2. **Saving with the cursor still in a value field** — Ctrl/⌘+S or „Salvează și pleacă" while a field holds typed text must save that text, not the last committed value. (Task 10, `series-page.test.tsx`.)
3. **A held delete that goes wrong** — refused by the server after the notice (row returns, reason in words), the same item held twice, a route change off the hub (sent), a move between the two hub tabs (not sent), `pagehide` (sent synchronously with `keepalive`). (Task 5.)
4. **Another account in the same browser** — drafts in „Ciorne nesalvate" and the switch counts never show a previous account's items. (Tasks 4 and 7.)
5. **Garbage in the address** — `?n=abc&sort=evil&scope=1&filled=7&details=yes&draftId=123&from=%3Cx%3E&lang=en` renders each page, drops the bad values, keeps `lang`. (Task 1.)

---

## File map

| File | Task | Responsibility |
|---|---|---|
| `src/features/maps-hub/navigation/maps-search.ts` | 1 | search readers, `lang`, hub paths |
| `src/features/maps-hub/utils/maps-format.ts` | 1 | dates, ages, counts, map title |
| `src/features/maps-hub/components/maps-parts.tsx` | 1 | marks, dot loader, icon action, `When`, touch constants |
| `src/features/maps-hub/maps-catalogue.test.ts` | 1 | catalogue and wording guard |
| `src/routes/maps/**` route files | 1, 6, 7, 10 | titles, search, page switch |
| `src/components/ui/dialog.tsx`, `src/components/app/app-toaster.ts`, `app-shell.tsx` | 2 | shared UI debts |
| `src/features/advanced-map-analytics/components/map-editor-head-row.tsx` | 3 | editor's way back |
| `src/lib/api/prepared-delete.ts` | 4 | keepalive DELETE prepared at hold time |
| `src/features/maps-hub/data/*.ts` | 4 | counts, in-use refusal, publish check, „Privată" lock |
| `src/features/maps-hub/held-delete/*.ts` | 5 | delete with undo |
| `src/features/maps-hub/components/*` | 6, 7 | hub, tables, rows, dialogs, drafts strip |
| `src/features/advanced-map-datasets/store/local-drafts.ts` | 7 | list/discard drafts kept in this browser |
| `src/features/advanced-map-datasets/utils/read-number.ts`, `import-rows.ts` | 8 | number rule, import matching |
| `src/features/advanced-map-datasets/components/series-*.tsx` | 9, 10 | the rebuilt series page |

---

### Task 1: Maps foundations (search, `lang`, titles, marks, dates, 404 scenes)

**Files:**
- Create: `src/features/maps-hub/navigation/maps-search.ts`, test `maps-search.test.ts`
- Create: `src/features/maps-hub/utils/maps-format.ts`, test `maps-format.test.ts`
- Create: `src/features/maps-hub/components/maps-parts.tsx`, test `maps-parts.test.tsx`
- Create: `src/features/maps-hub/maps-catalogue.test.ts`
- Modify: `src/routes/maps/editor/index.tsx`, `src/routes/maps/editor/new.tsx`, `src/routes/maps/editor/$mapId.tsx`, `src/routes/maps/datasets/index.tsx`, `src/routes/maps/datasets/new.tsx`, `src/routes/maps/datasets/$datasetId.tsx`; test: create `src/routes/maps/-maps-routes.test.ts`
- Modify: `src/features/advanced-map-analytics/components/maps-state-scenes.tsx` (+ its test), and the two callers' `MapsMissingScene` lines: `map-analytics-editor-page.tsx` (`list="maps"`), `advanced-map-datasets/components/dataset-editor-page.tsx` (`list="series"`)

**Interfaces:**
- Produces (`maps-search.ts`):
  ```ts
  export type MapsLangSearch = { readonly lang?: 'en' }
  export function mapsLangSearch(locale: string | null | undefined): MapsLangSearch   // {lang:'en'} only for 'en'
  export function useMapsLangSearch(): MapsLangSearch                                  // from useLingui().i18n.locale; stable object per locale
  export const MAPS_LIST_PAGE = 20
  export interface MapsHubSearch { readonly q?: string; readonly sort?: 'name'; readonly n?: number }
  export interface SeriesHubSearch extends MapsHubSearch { readonly scope?: 'public' }
  export interface SeriesPageSearch {
    readonly draftId?: string; readonly cloneRef?: string; readonly from?: string; readonly vq?: string; readonly county?: string
    readonly filled?: 0 | 1; readonly valuesView?: 'table' | 'map'; readonly details?: 1; readonly import?: 1
  }
  export function validateMapsHubSearch(raw: Record<string, unknown>): Record<string, unknown> & MapsHubSearch
  export function validateSeriesHubSearch(raw: Record<string, unknown>): Record<string, unknown> & SeriesHubSearch
  export function validateSeriesPageSearch(raw: Record<string, unknown>): Record<string, unknown> & SeriesPageSearch
  export function validateNewMapSearch(raw: Record<string, unknown>): Record<string, unknown> & { readonly cloneRef?: string; readonly state?: unknown }
  export function isMapsHubPath(pathname: string): boolean   // '/maps/editor', '/maps/datasets', with or without trailing slash
  ```
  `n`: an integer ≥ 20 and a multiple of 20, else dropped. `q`, `vq`, `county`, `draftId`, `cloneRef`, `from`: non-empty strings ≤ 200 chars (numbers the router parsed become strings: `draftId=123` → `'123'`), else dropped. Map viewport keys (`mapZoom`, `mapCenter`) pass through untouched.
- Produces (`maps-format.ts`, pure; `now` and `locale` injected; time zone `Europe/Bucharest`):
  ```ts
  export type WhenParts = { readonly kind: 'today' | 'yesterday'; readonly time: string } | { readonly kind: 'date'; readonly date: string }
  export function whenParts(input: { readonly iso: string; readonly now: number; readonly locale: string }): WhenParts
  export function fullDate(input: { readonly iso: string; readonly locale: string }): string
  export type AgeParts = { readonly kind: 'now' } | { readonly kind: 'minutes' | 'hours'; readonly count: number } | { readonly kind: 'when'; readonly when: WhenParts }
  export function ageParts(input: { readonly iso: string; readonly now: number; readonly locale: string }): AgeParts
  export function formatCount(input: { readonly value: number; readonly locale: string }): string
  export function isUntitledMap(title: string): boolean   // '' or the server's default 'Untitled map'
  ```
- Produces (`maps-parts.tsx`): `VisibilityMark({ visibility: 'private' | 'unlisted' | 'public', className? })`, `SaveMark({ state: SaveState, short?, className? })` with `type SaveState = 'draft-empty' | 'draft' | 'saved' | 'dirty' | 'saving' | 'failed'`, `DotLoader({ label, className? })` (`role="status"`), `IconAction` (forwardRef; `label` = accessible name, `tooltip?`; `size-11 md:size-9`), `When({ iso, className? })` (renders `<time dateTime title={fullDate}>` with `whenParts` words translated), `Dot()`, `export const TOUCH = 'h-11 sm:h-9'`, `export const MENU_TOUCH = 'max-md:[&_[role=menuitem]]:min-h-11 max-md:[&_[role=menuitemradio]]:min-h-11'`. Markup, shapes and names exactly as `pages.parts.tsx`.
- Produces (`maps-state-scenes.tsx`): `MapsMissingScene({ title, lede, list? }: { …; readonly list?: 'maps' | 'series' })` — with `list`, the primary button is „Mergi la Hărți" / „Mergi la Serii de date" (to `/maps/editor` / `/maps/datasets`, with `lang`) instead of home; scene buttons get `max-sm:h-11`.
- Produces (`maps-catalogue.test.ts`): `CHECKED_SOURCES: readonly string[]` (path prefixes, starts as `['src/features/maps-hub/']`; later tasks append).

- [ ] **Step 1: Write the failing tests**

```ts
// maps-search.test.ts
it('keeps lang and unknown keys, drops bad values of its own keys', () => {
  expect(validateSeriesHubSearch({ n: 'abc', sort: 'evil', scope: 1, q: '', lang: 'en', mapZoom: 7 }))
    .toEqual({ lang: 'en', mapZoom: 7 })
})
it('never throws', () => {
  for (const raw of [{ draftId: ['x'] }, { from: { a: 1 } }, { filled: 7 }, { details: 'yes' }, { n: -20 }, { n: 30 }])
    expect(() => validateSeriesPageSearch(raw as Record<string, unknown>)).not.toThrow()
})
it('reads a numeric draftId as a string and keeps valid values unchanged', () => {
  expect(validateSeriesPageSearch({ draftId: 123, filled: 0, valuesView: 'map', details: 1, from: 'm1' }))
    .toEqual({ draftId: '123', filled: 0, valuesView: 'map', details: 1, from: 'm1' })
})
it('carries lang only for English', () => {
  expect(mapsLangSearch('en')).toEqual({ lang: 'en' }); expect(mapsLangSearch('ro')).toEqual({})
})
it('knows the two hub paths', () => {
  expect(['/maps/editor', '/maps/editor/', '/maps/datasets/'].every(isMapsHubPath)).toBe(true)
  expect(['/maps/editor/abc', '/maps/datasets/new', '/'].some(isMapsHubPath)).toBe(false)
})
// maps-format.test.ts (now = Date.parse('2026-12-08T16:00:00Z'))
it('says today and yesterday in Bucharest time, no seconds', () => {
  expect(whenParts({ iso: '2026-12-08T12:10:00Z', now, locale: 'ro' })).toEqual({ kind: 'today', time: '14:10' })
  expect(whenParts({ iso: '2026-12-07T08:40:00Z', now, locale: 'ro' })).toEqual({ kind: 'yesterday', time: '10:40' })
  expect(whenParts({ iso: '2026-12-02T17:05:00Z', now, locale: 'ro' })).toEqual({ kind: 'date', date: '2 dec.' })
  expect(whenParts({ iso: '2025-10-14T09:03:00Z', now, locale: 'ro' }).kind).toBe('date') // with the year
})
it('formats counts in the reader’s locale', () => { expect(formatCount({ value: 3186, locale: 'ro' })).toBe('3.186') })
it('treats the server default as untitled', () => { expect(isUntitledMap('Untitled map')).toBe(true); expect(isUntitledMap(' ')).toBe(true) })
// maps-parts.test.tsx
it('names visibility in words with a decorative shape', () => {
  render(<VisibilityMark visibility="unlisted" />)
  expect(screen.getByText('Unlisted')).toBeInTheDocument()   // source text; ro via catalogue
})
// -maps-routes.test.ts
it.each([['/maps/editor/', 'Maps – Transparenta.eu'], ['/maps/datasets/', 'Data series – Transparenta.eu'],
  ['/maps/datasets/new', 'New data series – Transparenta.eu'], ['/maps/datasets/$datasetId', 'Data series – Transparenta.eu'],
  ['/maps/editor/$mapId', 'Map – Transparenta.eu'], ['/maps/editor/new', 'New map – Transparenta.eu']])
  ('%s has its own title', async (_path, title) => { /* call Route.options.head({ match: { context: { locale: 'en' } } }) */ })
const GARBAGE = { n: 'abc', sort: 'evil', scope: 1, filled: 7, details: 'yes', draftId: 123, from: '<x>', q: ['a'], lang: 'en' }
it.each(MAPS_ROUTES)('%s: validateSearch survives garbage and keeps lang', (_path, route) => {
  const out = route.options.validateSearch(GARBAGE)
  expect(out.lang).toBe('en')
  expect(out).not.toHaveProperty('n'); expect(out).not.toHaveProperty('sort'); expect(out).not.toHaveProperty('filled'); expect(out).not.toHaveProperty('q')
})
// maps-state-scenes.test.tsx
it('leads a missing series to the series list, keeping lang', () => { /* list="series" → link href '/maps/datasets?lang=en' when locale en */ })
// maps-catalogue.test.ts
it('each checked msgid appears once per catalogue, with ro and en text, ro plurals one/few/other')
it('ro text of checked entries uses „tu" and „serie de date"')   // /\b(dvs|dumneavoastră|ați)\b|\p{L}+(ați|eți|iți)\b|set(uri)? de date|dataset/iu
it('every literal t`…` in the checked sources has an en entry')  // identifiers `${name}` → `{name}`; skip templates with other expressions
```

- [ ] **Step 2: Run** `tools/unit.sh src/features/maps-hub/navigation/maps-search.test.ts src/features/maps-hub/utils/maps-format.test.ts src/features/maps-hub/components/maps-parts.test.tsx src/features/maps-hub/maps-catalogue.test.ts src/routes/maps/-maps-routes.test.ts src/features/advanced-map-analytics/components/maps-state-scenes.test.tsx` — Expected: FAIL (modules missing; scenes still home-only).

- [ ] **Step 3: Implement.** Routes: replace the `z.object` validators in `editor/new.tsx` and `datasets/new.tsx` with the readers; add `validateSearch` to the other four maps routes; add `head: ({ match }) => ({ meta: [{ title: translatorFor(match.context.locale)._(msg`…`) }] })` (pattern of `src/routes/entity-analytics.tsx`), keeping each route's existing `ssr` and `loader`. Titles (en → ro): „Maps – Transparenta.eu" → „Hărți – Transparenta.eu"; „Data series – Transparenta.eu" → „Serii de date – Transparenta.eu"; „New data series – Transparenta.eu" → „Serie nouă – Transparenta.eu"; „Map – Transparenta.eu" → „Hartă – Transparenta.eu"; „New map – Transparenta.eu" → „Hartă nouă – Transparenta.eu". Scenes: words from `pages.map.tsx` `MissingScene` (title/lede stay the callers'; the missing-series lede becomes „Poate a fost ștearsă, sau linkul e greșit ori duce la seria altcuiva. Seriile tale, și ciornele, sunt toate în listă."; the missing-map lede „Poate a fost ștearsă, sau linkul e greșit ori duce la harta altcuiva. Hărțile tale sunt toate în listă.").

- [ ] **Step 4: Run** the Step 2 command, plus `src/features/advanced-map-analytics/components/map-analytics-editor-page.test.tsx src/features/advanced-map-datasets/components/dataset-editor-page.test.tsx src/routes/maps/editor/-new.lazy.test.tsx` — Expected: PASS.
- [ ] **Step 5: Run** `tools/check.sh` — Expected: clean.
- [ ] **Step 6: Report** (COMMON.md format; list every catalogue entry added).

---

### Task 2: Shared UI debts (dialog close, toasts over the phone dock)

**Decision:** the shared `Dialog` close is fixed where it lives (translated name, 44 px target on phones), because its English name and 16 px target are a site-wide bug; on the maps dialogs that have their own visible „Anulează"/„Închide", it is hidden with `hideCloseButton` (Tasks 6–10), as the prototype does. Menus stay a maps-local fix (`MENU_TOUCH`), not a change to every dropdown on the site.

**Files:**
- Modify: `src/components/ui/dialog.tsx`; test: create `src/components/ui/dialog.test.tsx`
- Create: `src/components/app/app-toaster.ts`, test `app-toaster.test.ts`; Modify: `src/components/app/app-shell.tsx` (the `<Toaster />` and its wrapper `div`)

**Interfaces:**
- Produces: `export const APP_TOASTER_PROPS: Pick<ToasterProps, 'offset' | 'mobileOffset' | 'toastOptions'>` and `export const APP_TOAST_OFFSET_CLASS: string`.

- [ ] **Step 1: Write the failing tests**

```ts
it('the close button is translated and 44 px on phones', () => {
  render(<Dialog open><DialogContent><DialogTitle>x</DialogTitle></DialogContent></Dialog>)
  const close = screen.getByRole('button', { name: 'Close' })        // msgid "Close" exists, ro „Închide"
  expect(close.className).toMatch(/max-md:size-11/)
})
it('toasts clear the phone dock below 768 px, at every width sonner calls mobile', () => {
  expect(APP_TOASTER_PROPS.offset).toEqual({ bottom: 'var(--app-toast-bottom)' })
  expect(APP_TOASTER_PROPS.mobileOffset).toEqual({ bottom: 'var(--app-toast-bottom)' })
  expect(APP_TOAST_OFFSET_CLASS).toBe('[--app-toast-bottom:calc(env(safe-area-inset-bottom)_+_4.5rem)] md:[--app-toast-bottom:24px]')
  expect(APP_TOASTER_PROPS.toastOptions?.classNames?.actionButton).toMatch(/max-md:!h-11/)
})
```
- [ ] **Step 2: Run** `tools/unit.sh src/components/ui/dialog.test.tsx src/components/app/app-toaster.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.** `dialog.tsx`: `<span className="sr-only">{t`Close`}</span>`; close classes gain `inline-flex items-center justify-center max-md:right-1 max-md:top-1 max-md:size-11` (icon stays 16 px). Sonner's own mobile breakpoint is 600 px while the dock shows below 768 px, so both `offset` and `mobileOffset` read the CSS variable that `APP_TOAST_OFFSET_CLASS` sets on the Toaster's wrapper in `app-shell.tsx`.
- [ ] **Step 4: Run** Step 2 plus the dialog users' tests: `src/features/map-viewer/components/map-viewer-about-dialog.test.tsx src/features/advanced-map-analytics/components/map-analytics-about-dialog.test.tsx src/components/maps/advanced-map-analytics/advanced-map-analytics-bins-modal.test.tsx` — Expected: PASS.
- [ ] **Step 5: Run** `tools/check.sh`.
- [ ] **Step 6: Report** (say that the lead must check live at 360 and 700 px that a toast sits above the dock).

---

### Task 3: The map editor's way in and out (R13-C1)

Out of scope: the editor's internals and `MapAnalyticsEditorHeader`'s 32 px targets.

**Files:**
- Create: `src/features/advanced-map-analytics/components/map-editor-head-row.tsx`, test `map-editor-head-row.test.tsx`
- Modify: `src/features/advanced-map-analytics/components/map-analytics-workspace.tsx` — add the prop and render it as the panel's first child, just before `<div className={cn("flex-1 space-y-0 px-5 py-2"` (anchor; the file has other uncommitted edits, so find it by text)
- Modify: `src/features/advanced-map-analytics/components/map-analytics-editor-page.tsx` (+ test)
- Modify: `src/features/advanced-map-analytics/components/uploaded-map-dataset-browser.tsx` (+ test)
- Modify: `src/routes/maps/editor/new.lazy.tsx` (+ `-new.lazy.test.tsx`): the navigate to `/maps/editor/$mapId` after creating keeps `lang`

**Interfaces:**
- Consumes: `useMapsLangSearch`, `VisibilityMark`, `IconAction` (Task 1).
- Produces: `MapEditorHeadRow({ visibility, publicId, title }: { readonly visibility: 'private' | 'public'; readonly publicId: string | null; readonly title: string })`; `MapAnalyticsWorkspaceProps.panelHead?: ReactNode`.

- [ ] **Step 1: Write the failing tests**

```ts
it('leads back to Hărți and opens the public map when public', () => {
  render(<MapEditorHeadRow visibility="public" publicId="Xk3pQm81Ra" title="Metro" />)  // with lang=en router
  expect(screen.getByRole('link', { name: 'Back to Maps' })).toHaveAttribute('href', '/maps/editor?lang=en')
  expect(screen.getByRole('link', { name: 'Open the public map “Metro”' })).toHaveAttribute('href', '/maps/public/Xk3pQm81Ra?lang=en')
})
it('has no public link for a private map', () => { /* queryByRole('link', { name: /public map/ }) is null */ })
// uploaded-map-dataset-browser.test.tsx
it('opens a series to edit in this tab, remembering the map', () => {
  // useParams → { mapId: 'm1' }; click "Edit dataset"
  expect(window.open).not.toHaveBeenCalled()
  expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ to: '/maps/datasets/$datasetId', params: { datasetId: 'd1' }, search: expect.objectContaining({ from: 'm1' }) }))
})
it('links to all of your data series', () => { /* link 'All your data series' → /maps/datasets */ })
```
- [ ] **Step 2: Run** `tools/unit.sh src/features/advanced-map-analytics/components/map-editor-head-row.test.tsx src/features/advanced-map-analytics/components/uploaded-map-dataset-browser.test.tsx src/routes/maps/editor/-new.lazy.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement.** Row markup and words from `pages.map.tsx` `MapHeadScreen` (first row only: „‹ Hărți", spacer, `VisibilityMark`, public-map `IconAction` as a `Link` with `target="_blank"`); the editor page passes it with the map detail it already holds. Browser: `handleEditDataset` and the copy navigate in this tab (`useParams({ strict: false }).mapId` → `from`, plus `lang`), removing `openInNewTab`; „Toate seriile tale de date" link under the list (`min-h-11 md:min-h-8`). The map editor's existing blocker still asks before leaving with unsaved map changes.
- [ ] **Step 4: Run** Step 2 plus `src/features/advanced-map-analytics/components/map-analytics-editor-page.test.tsx src/features/advanced-map-analytics/components/map-analytics-workspace-mobile-controls.test.tsx` — Expected: PASS.
- [ ] **Step 5: Run** `tools/check.sh`. - [ ] **Step 6: Report.**

---

### Task 4: Data layer (totals, cached counts, prepared deletes, refusals, publish check)

**Amended 9 Dec after its reviews (server facts checked on the server's `origin/dev`) — as built:**
- `readDatasetInUse` returns `{ mapIds } | null` (ids only). `findPrivateSeriesInMap({ mapId, lastSnapshotId })` reads the saved version and the author's series summaries, matches by `datasetId` and by `datasetPublicId`, and is called after a refused publish. `clearPrivateLocks()` exists. `PreparedDelete.send()` resolves on a 404 and retries once on a 401.
- The server never sends `referenceCount`; a 403 public-write gate answers before the 400s below.

Server facts this task encodes (server checkout, read-only):
- `DELETE /api/v1/advanced-map-datasets/:id` refuses with **HTTP 400** `{ ok:false, error:'DatasetInUseError', message, details:{ referencingMaps:[{ mapId, title, snapshotId }] } }`; there is **one entry per map and saved version**, the maps are **anyone's** (no owner filter), and **any** saved version counts, so a series with `referenceCount: 0` (the current versions) can still be refused.
- `PATCH …/:id` to `private` refuses with the same `error` and **no** `details` when a public map uses it.
- `PATCH /api/v1/advanced-map-analytics/maps/:id` with `visibility:'public'` refuses with 400 `InvalidInputError` „Public maps can reference only unlisted or public uploaded datasets" — no series named; checked against the map's last version.
- Dataset lists page by `limit` (default 20, max 100) / `offset`, ordered by `updated_at desc`, with `pageInfo.totalCount`. The maps list is one array.

**Files:**
- Create: `src/lib/api/prepared-delete.ts`, test `prepared-delete.test.ts`
- Modify: `src/features/advanced-map-datasets/api/advanced-map-datasets-api.ts` (+ test), `src/features/advanced-map-analytics/api/advanced-map-analytics-api.ts` (+ test)
- Modify: `src/features/advanced-map-datasets/hooks/use-advanced-map-datasets.ts`, `src/features/advanced-map-analytics/hooks/use-advanced-map-analytics.ts` (+ `use-advanced-map-analytics.test.tsx`)
- Create: `src/features/maps-hub/data/hub-counts.ts`, `dataset-in-use.ts`, `map-publish-check.ts`, `private-lock.ts`, each with a test

**Interfaces:**
- Produces:
  ```ts
  // prepared-delete.ts — the request is resolved (bearer included) when the hold starts; send() calls fetch synchronously
  export interface PreparedDelete { readonly send: () => Promise<void> }
  export function prepareDelete(input: { readonly url: string; readonly toError: (status: number, payload: unknown, rawText: string) => Error }): Promise<PreparedDelete>
  // datasets api
  AdvancedMapDatasetsApiError.type?: string            // the envelope's `error` when it is an identifier (e.g. 'DatasetInUseError')
  export function prepareAdvancedMapDatasetDelete(datasetId: string): Promise<PreparedDelete>
  // maps api
  export function prepareAdvancedMapAnalyticsMapDelete(mapId: string): Promise<PreparedDelete>
  // queries (old list options stay: the map editor's dialogs use them)
  export const SERIES_LIST_PAGE_SIZE = 100
  advancedMapDatasetsKeys.ownerPages(userId: string) / .publicPages()
  export function advancedMapDatasetsOwnerPagesQueryOptions(userId: string)   // infiniteQueryOptions, pages: AdvancedMapDatasetConnection
  export function advancedMapDatasetsPublicPagesQueryOptions()
  export function advancedMapAnalyticsMapsQueryOptions(userId: string)        // the key/gcTime 0/staleTime the hook already uses
  export function advancedMapAnalyticsMapQueryOptions(mapId: string, userId: string)
  // hub-counts.ts
  export function useCachedHubCounts(): { readonly maps: number | null; readonly series: number | null; readonly publicSeries: number | null }
  // dataset-in-use.ts
  export interface DatasetInUse { readonly maps: readonly { readonly mapId: string; readonly title: string }[] }
  export function isDatasetInUseError(error: unknown): boolean
  export function readDatasetInUse(error: unknown): DatasetInUse | null   // deduped by mapId, first title kept
  // map-publish-check.ts
  export function findPrivateSeriesInMap(input: { readonly queryClient: QueryClient; readonly mapId: string; readonly userId: string }): Promise<readonly { readonly id: string; readonly title: string }[]>
  // private-lock.ts (this visit only)
  export function markPrivateRefused(datasetId: string): void
  export function usePrivateLocked(datasetId: string | null): boolean
  ```

- [ ] **Step 1: Write the failing tests**

```ts
it('send() starts the DELETE in the same task, with keepalive', async () => {
  const prepared = await prepareDelete({ url: '/api/v1/advanced-map-datasets/d1', toError })
  const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{"ok":true}'))
  void prepared.send()
  expect(fetchSpy).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ method: 'DELETE', keepalive: true }))  // no await before this line
})
it('keeps the refusal type and maps', async () => {
  // 400 {ok:false,error:'DatasetInUseError',message:'…',details:{referencingMaps:[{mapId:'m1',title:'A',snapshotId:'s1'},{mapId:'m1',title:'A',snapshotId:'s2'},{mapId:'m2',title:'B',snapshotId:null}]}}
  expect(isDatasetInUseError(error)).toBe(true)
  expect(readDatasetInUse(error)).toEqual({ maps: [{ mapId: 'm1', title: 'A' }, { mapId: 'm2', title: 'B' }] })
})
it('a PATCH refusal to go private is in use without maps', () => { expect(readDatasetInUse(patchError)).toEqual({ maps: [] }) })
it('counts only from the cache, per account, never fetching', () => {
  const fetchSpy = vi.spyOn(globalThis, 'fetch')
  signInAs('u1'); expect(renderCounts(new QueryClient())).toEqual({ maps: null, series: null, publicSeries: null })
  const client = new QueryClient()
  client.setQueryData(advancedMapDatasetsKeys.ownerPages('u1'), { pages: [connection({ totalCount: 37 })], pageParams: [0] })
  expect(renderCounts(client).series).toBe(37)
  signInAs('u2'); expect(renderCounts(client).series).toBeNull()
  expect(fetchSpy).not.toHaveBeenCalled()
})
it('names the private series of a map before publishing', async () => {
  // map detail lastSnapshot.config.series = [{type:'uploaded-map-dataset', datasetId:'d1'}, {type:'uploaded-map-dataset', datasetPublicId:'p'}, {type:'line-items'}]
  // d1 detail visibility 'private', title 'Asistență'
  await expect(findPrivateSeriesInMap({ queryClient, mapId: 'm1', userId: 'u1' })).resolves.toEqual([{ id: 'd1', title: 'Asistență' }])
})
it('locks Privată once refused, this visit only', () => { markPrivateRefused('d1'); /* usePrivateLocked('d1') true, ('d2') false */ })
```
- [ ] **Step 2: Run** `tools/unit.sh src/lib/api/prepared-delete.test.ts src/features/maps-hub/data/hub-counts.test.ts src/features/maps-hub/data/dataset-in-use.test.ts src/features/maps-hub/data/map-publish-check.test.ts src/features/maps-hub/data/private-lock.test.ts src/features/advanced-map-datasets/api/advanced-map-datasets-api.test.ts src/features/advanced-map-analytics/api/advanced-map-analytics-api.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.** `prepareDelete` uses `resolveApiRequest(url, { method: 'DELETE' }, { required: true, owner: authStore.getOwner() ?? undefined })` (throws `ApiAuthRequiredError` when signed out) and keeps `{url, init}`; `send` = `fetch(url, { ...init, keepalive: true })` then the status/payload handling the feature's `ownerRequest` does, via `toError` (reuse each API module's `buildApiError`). Counts: subscribe to the query cache (`useSyncExternalStore` on `queryClient.getQueryCache().subscribe`, server snapshot all-null); maps = cached list length; series/public = `pages[0].pageInfo.totalCount`. Do **not** change the maps list's `gcTime: 0` (it came with the per-account fix): the maps count therefore shows only on the maps tab. `findPrivateSeriesInMap` checks only `datasetId` references (a `datasetPublicId` reference is the server's to refuse); if its own reads fail it rejects, and the caller (Task 6) then goes on with the PATCH and lets the server answer.
- [ ] **Step 4: Run** Step 2 plus `src/features/advanced-map-analytics/hooks/use-advanced-map-analytics.test.tsx src/features/advanced-map-analytics/components/uploaded-map-dataset-dialog.test.tsx` — Expected: PASS.
- [ ] **Step 5: Run** `tools/check.sh`. - [ ] **Step 6: Report.**

---

### Task 5: Held delete (decision 2)

**Amended 9 Dec after the Task 4 reviews — these lines win over anything below that disagrees:**
- The notice's timer is not a ceiling (sonner pauses it on hover and while the page is hidden), so held deletes are also sent on `visibilitychange` to `hidden`, the last reliable event on phones. Cost, accepted: undo is lost after a tab switch. Test: `document.visibilityState = 'hidden'` + `visibilitychange` sends once; back to `visible` sends nothing more.
- `PreparedDelete.send()` already resolves on a 404 (the item is gone) and retries once on a 401 with a fresh bearer (Task 4). A rejection is one of: a typed API error, `ApiAuthRequiredError`, an `AbortError` or a network `TypeError`. All of them mean "not deleted" here: the key leaves the set and `onFailed(error)` runs. `onFailed` is always called with the error object, never a message.
- Every send started by a flush (`pagehide`, `visibilitychange`, a route change) has its rejection handled: no unhandled rejection. Test it with a rejecting `send` on `pagehide`.
- `HoldDeleteInput.send` may throw synchronously (a storage removal): treat it as a rejection.

**Files:**
- Create: `src/features/maps-hub/held-delete/held-delete.ts`, test `held-delete.test.ts`
- Create: `src/features/maps-hub/held-delete/use-held-delete-flush.ts`, test `use-held-delete-flush.test.tsx`

**Interfaces:**
- Consumes: `PreparedDelete` (Task 4), `isMapsHubPath` (Task 1).
- Produces:
  ```ts
  export const HELD_DELETE_MS = 8000
  export type HeldKey = `map:${string}` | `series:${string}` | `draft:${string}`
  export interface HoldDeleteInput {
    readonly key: HeldKey
    readonly notice: string            // translated: „Seria „…” a fost ștearsă."
    readonly undoLabel: string         // translated „Anulează"
    readonly send: () => Promise<void> // starts its request synchronously (PreparedDelete.send, or a storage removal)
    readonly onSent?: () => void       // e.g. invalidate the list, remove the detail query
    readonly onFailed: (error: unknown) => void   // the row is already back; say why
  }
  export function holdDelete(input: HoldDeleteInput): void     // a key already held is ignored
  export function flushHeldDeletes(): void                     // sends all now, closes their notices
  export function useHeldDeleteKeys(): ReadonlySet<HeldKey>    // rows to hide; server snapshot = empty set
  export function useHeldDeleteFlush(): void                   // installs once per app: pagehide + router onBeforeNavigate off the hub paths
  ```
- [ ] **Step 1: Write the failing tests** (mock `sonner`; fake timers)

```ts
it('hides the item at once and sends when the notice closes', async () => {
  holdDelete(input); expect(heldKeys()).toContain('series:d1'); expect(send).not.toHaveBeenCalled()
  lastToast().onAutoClose(); expect(send).toHaveBeenCalledTimes(1)
})
it('undo releases it: a dismiss after the click sends nothing', () => { lastToast().action.onClick(); lastToast().onDismiss(); expect(send).not.toHaveBeenCalled(); expect(heldKeys()).not.toContain('series:d1') })
it('ignores a second hold of the same key', () => { holdDelete(input); holdDelete(input); expect(toast).toHaveBeenCalledTimes(1) })
it('a refused send puts the row back and reports', async () => { send.mockRejectedValue(refusal); lastToast().onAutoClose(); await flush(); expect(heldKeys()).not.toContain('series:d1'); expect(onFailed).toHaveBeenCalledWith(refusal) })
it('pagehide sends synchronously', () => { holdDelete(input); window.dispatchEvent(new Event('pagehide')); expect(send).toHaveBeenCalledTimes(1) })
it('a route change off the hub sends; between the two hub paths it does not', () => {
  fakeRouter.emit('onBeforeNavigate', { toLocation: { pathname: '/maps/datasets' } }); expect(send).not.toHaveBeenCalled()
  fakeRouter.emit('onBeforeNavigate', { toLocation: { pathname: '/maps/editor/m1' } }); expect(send).toHaveBeenCalledTimes(1)
})
it('installs its listeners once however many pages call it', () => { /* two renders → one addEventListener('pagehide') */ })
```
- [ ] **Step 2: Run** `tools/unit.sh src/features/maps-hub/held-delete/held-delete.test.ts src/features/maps-hub/held-delete/use-held-delete-flush.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement** from `pages.held-delete.ts`: module-level `Map` of holds plus a subscriber set for `useHeldDeleteKeys` (`useSyncExternalStore`); a key leaves the set on undo, on refusal, and after `onSent`; `useHeldDeleteFlush` uses `useRouter()` and a module flag so the subscription lives for the app, not the page (the series page navigates away right after holding).
- [ ] **Step 4: Run** Step 2 — Expected: PASS. - [ ] **Step 5: Run** `tools/check.sh`. - [ ] **Step 6: Report.**

---

### Task 6: The hub and the maps tab (`/maps/editor`)

**Amended 9 Dec after the Task 4 reviews — these lines win over anything below that disagrees:**
- After Task 5: a held delete's `onSent` first removes the item from every cached list page (`setQueryData` on the infinite list, by id) and only then invalidates, so the row never shows again while the refetch is in flight.
- The publish check runs **after** the server's refusal, not before the PATCH. „Publică harta" sends the PATCH. On a 400 whose `type` is `InvalidInputError`, call `findPrivateSeriesInMap({ mapId, lastSnapshotId })` (new signature, Task 4; no `queryClient`, no `userId`): a non-empty result names the series in the toast with the „fă-o nelistată" advice; an empty result or a rejection gives the general wording „Harta nu poate fi publicată: folosește o serie de date care nu e publică sau nu mai e disponibilă." A **403** has its own wording („Contul tău nu poate publica hărți.") and never runs the check. Tests: the PATCH is sent first; a 403 makes no further request; a 400 names the series; a 400 with nothing found gives the general wording.
- After a map's visibility change or delete succeeds, call `clearPrivateLocks()` (Task 4).
- Flatten list pages with a dedupe by id (offset paging can repeat a row after an edit elsewhere).
- A failed delete's `onFailed` words the error by kind (typed API error, sign-in needed, interrupted/network) — never `error.message` — and invalidates the list, because an interrupted request may still have deleted the map.

Implements `pages.hub.tsx` (head, shared table pieces, „Hărți" tab, rename, versions) on the real API. Rows are links (`::after` over the row; no button inside the link), actions always visible; phone layout and words as the prototype. „Creează o copie" and „Copie dintr-o versiune mai veche…" keep today's flow (clone handoff → `/maps/editor/new?cloneRef=`, which opens the copy). „Hartă nouă" keeps creating the map at once (decision 4).

**Files:**
- Create in `src/features/maps-hub/`: `components/maps-hub-page.tsx`, `components/maps-hub-head.tsx`, `components/maps-table.tsx` (TableFrame, Row, Cell, PhoneMeta, SortHeader, MoreFooter, ListSearch, ListError, EmptyState, `ROW_LINK`), `components/maps-tab.tsx`, `components/map-row.tsx`, `components/map-rename-dialog.tsx`, `components/map-versions-dialog.tsx`, `components/confirm-delete-dialog.tsx`, `hooks/use-list-controls.ts`; tests `maps-hub-page.test.tsx`, `maps-tab.test.tsx`, `use-list-controls.test.ts`
- Modify: `src/routes/maps/editor/index.lazy.tsx` → `<MapsHubPage tab="maps" />`
- Delete: `src/features/advanced-map-analytics/components/map-analytics-list-page.tsx` and its test

**Interfaces:**
- Consumes: Tasks 1, 4, 5 (`useCachedHubCounts`, `findPrivateSeriesInMap`, `prepareAdvancedMapAnalyticsMapDelete`, `holdDelete`, `useHeldDeleteKeys`, `useHeldDeleteFlush`, `advancedMapAnalyticsMapsQueryOptions`).
- Produces:
  ```ts
  export function MapsHubPage({ tab }: { readonly tab: 'maps' | 'series' }): JSX.Element   // 'series' body arrives in Task 7
  export function useListControls<T extends { readonly title: string; readonly updatedAt: string }>(items: readonly T[], search: MapsHubSearch):
    { readonly query: string; readonly sort: 'updated' | 'name'; readonly shown: number; readonly matched: readonly T[]; readonly visible: readonly T[] }
  export function ConfirmDeleteDialog(props: { readonly open: boolean; readonly question: string; readonly detail: string; readonly action: string; readonly onCancel: () => void; readonly onConfirm: () => void }): JSX.Element
  ```
- Head: the active tab is the H1 (a real box, `aria-current="page"` on its link), counts from `useCachedHubCounts()` minus held keys of that kind, the tab's one primary („Hartă nouă" / „Serie nouă", a 44 px „+" below 640 px). Signed out: today's `MapsSignInScene` texts; list failure: `ListError` (one sentence, „Încearcă din nou").

- [ ] **Step 1: Write the failing tests**

```ts
it('the head is the switch: active tab in the H1, the other a link, both with lang', () => {
  // route /maps/editor?lang=en
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Maps')
  expect(screen.getByRole('link', { name: /Maps/ })).toHaveAttribute('aria-current', 'page')
  expect(screen.getByRole('link', { name: /Data series/ })).toHaveAttribute('href', '/maps/datasets?lang=en')
})
it('rows are links to the editor with lang; actions are visible buttons', () => { /* link name = title → /maps/editor/m1?lang=en; button 'Actions for “…”' */ })
it('shows „Hartă fără titlu" for the server default title', () => {})
it('past 8 rows offers search; past 20 shows „Arată încă 20" and grows n in the address', () => {})
it('sorts by name with the Romanian collation', () => { expect(useListControls(['Șomaj','Sate','Zone'].map(…), { sort: 'name' }).visible.map(t)).toEqual(['Sate','Șomaj','Zone']) })
it('deletes with undo: the row leaves at once and the DELETE waits', () => { /* confirm when versions > 0; held key 'map:m1'; prepareAdvancedMapAnalyticsMapDelete called, send not yet */ })
it('refuses to publish a map with a private series and names it', async () => {
  // findPrivateSeriesInMap → [{id:'d1', title:'Asistență'}]; select "Publish the map"
  expect(updateMap).not.toHaveBeenCalled()
  expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('Asistență'), expect.objectContaining({ action: expect.anything() }))
})
it('a server refusal to publish says why in words', async () => { /* PATCH 400 InvalidInputError → fixed sentence, never the API message */ })
it('versions dialog says the visibility in words, not the raw enum', () => { /* stateAtSave 'private' → 'Private' */ })
it('loading shows the dot loader under a working head', () => {})
```
- [ ] **Step 2: Run** `tools/unit.sh src/features/maps-hub/components/maps-hub-page.test.tsx src/features/maps-hub/components/maps-tab.test.tsx src/features/maps-hub/hooks/use-list-controls.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** from `pages.hub.tsx` (`Hub`, `HubTab`, shared table pieces, `MapsTab`, `MapRow`, `RenameDialog`, `VersionsDialog`, the delete `AlertDialog` → `ConfirmDeleteDialog`, whose confirm is a plain `Button`, not `AlertDialogAction`). Words: the prototype's Romanian, verbatim. Data: maps from `advancedMapAnalyticsMapsQueryOptions(userId)` filtered by held keys; rename and visibility via `useUpdateAdvancedMapAnalyticsMapMutation` (visibility toast with „Anulează" as the prototype); publish first awaits `findPrivateSeriesInMap` — when it names series: `toast.error` „Harta nu poate fi publică: seria „{title}" e privată. Fă-o nelistată sau publică, apoi publică harta." (several: „seriile „A", „B" sunt private"), action „Deschide seria" → `/maps/datasets/$id?from=<mapId>`; a 400 from the server anyway → „Harta nu poate fi publică: folosește o serie privată." Versions dialog: `useAdvancedMapAnalyticsSnapshotsQuery` page 1 of 20 plus „Arată încă" when `hasNextPage`; each row: version date (`When`), visibility in words; „Copiază" runs today's snapshot-clone flow. Dialogs with their own „Anulează" pass `hideCloseButton`. Menus carry `MENU_TOUCH`. Call `useHeldDeleteFlush()` in `MapsHubPage`. A map's held delete: `onSent` removes the map and public queries as `useDeleteAdvancedMapAnalyticsMapMutation` does today and invalidates the list; `onFailed` toasts „Harta „{title}" nu s-a șters. Încearcă din nou." (signed out while holding: „Intră din nou în cont ca să ștergi harta.").
- [ ] **Step 4: Run** Step 2 plus `src/routes/maps/editor/-new.lazy.test.tsx src/features/maps-hub/maps-catalogue.test.ts` — Expected: PASS.
- [ ] **Step 5: Run** `tools/check.sh`. - [ ] **Step 6: Report.**

---

### Task 7: The series tab, drafts kept in this browser, and the in-use dialog (`/maps/datasets`)

**Amended 9 Dec after the Task 4 reviews — these lines win over anything below that disagrees:**
- After Task 5: a held delete's `onSent` first removes the item from every cached list page (`setQueryData` on the infinite list, by id) and only then invalidates, so the row never shows again while the refetch is in flight.
- The server never sends `referenceCount` (the client always reads 0). Drop every count-first path: no „folosită în N hărți" before a request, no `referenceCount` in any type, prop or test of this task. **Every** delete goes through the hold; the in-use dialog opens only from the server's refusal.
- `readDatasetInUse(error)` now returns `{ mapIds: readonly string[] } | null` — ids only (the refusal lists other authors' maps too; their titles must not be kept, shown, logged or reported). `announceInUse` takes `{ series: { id, title }, mapIds }`. The dialog fetches the author's maps list when it opens: ids found there are the author's own maps (title from that list, as links); the rest are one line „și în {count} hărți ale altor oameni". While the list loads, show the total count only. An empty `mapIds` shows the sentence without a list.
- Never pass the refusal's `details` to Sentry or the logger.
- Flatten list pages with a dedupe by id.
- A failed delete's `onFailed` words the error by kind, never `error.message`, and invalidates the list.

**Decisions (inputs left these open):**
- New-series drafts (`draft:` resource keys) move from sessionStorage to **localStorage** under the same key (`ama-dataset-draft:<JSON [userId, 'draft:<id>']>`), so they survive a closed tab and can be listed; saved-series edits (`dataset:` keys) stay in sessionStorage. The strip lists only keys whose user id is the signed-in user's and that hold a title or at least one value.
- The list loads series in pages of 100 (`SERIES_LIST_PAGE_SIZE`); search and sort work on the loaded rows; while `loaded < totalCount` and a search or the name sort is on, the footer says „Se caută în {loaded} din {total}" with „Încarcă restul". „Arată încă 20" first reveals loaded rows, then fetches the next page.
- No preview dialog on the list (the approved prototype has none): the list no longer imports `UploadedMapDatasetDialog` (R13-I7).
- A series with `referenceCount > 0` opens the in-use dialog with the **count only** (no request is sent). A held delete that the server refuses (an older saved version still uses it) puts the row back and opens the same dialog with the maps from `details.referencingMaps`: the author's own maps (from the maps list, fetched when the dialog opens) as links, the rest as one line „și în {count} hărți ale altor oameni". Because the server counts every saved version, the dialog says so: „„{title}" nu se poate șterge cât timp o folosește o hartă, în versiunea de acum sau într-una mai veche." (replaces the prototype's „se poate șterge după ce o scoți din aceste hărți").
- „Privată" in the row's visibility menu is disabled with the prototype's reason when `usePrivateLocked(id)`; a PATCH refusal marks the lock and toasts „Nu poate fi privată: o hartă publică o folosește."

**Files:**
- Create: `src/features/advanced-map-datasets/store/local-drafts.ts`, test `local-drafts.test.ts`
- Modify: `src/features/advanced-map-datasets/store/dataset-editor-draft-store.ts` (+ test) — storage by key kind; `migrateAdvancedMapDatasetDraftStorage` reads the draft from localStorage, writes the dataset key to sessionStorage, removes the draft key
- Create in `src/features/maps-hub/`: `components/series-tab.tsx`, `components/series-row.tsx`, `components/drafts-strip.tsx`, `components/in-use-dialog.tsx`, `data/in-use-notice.ts`, `hooks/use-start-map-with-series.ts`; tests `series-tab.test.tsx`, `in-use-dialog.test.tsx`, `in-use-notice.test.ts`, `use-start-map-with-series.test.ts`
- Modify: `src/features/maps-hub/components/maps-hub-page.tsx` (series body), `src/routes/maps/datasets/index.lazy.tsx` → `<MapsHubPage tab="series" />`
- Delete: `src/features/advanced-map-datasets/components/dataset-list-page.tsx` and its test

**Interfaces:**
- Consumes: Tasks 1, 4, 5, 6 (`MapsHubPage`, `maps-table.tsx` pieces, `ConfirmDeleteDialog`, `useListControls`).
- Produces:
  ```ts
  // local-drafts.ts
  export interface LocalDraftSummary { readonly draftId: string; readonly title: string; readonly valueCount: number; readonly updatedAt: string }
  export function listLocalDrafts(userId: string): readonly LocalDraftSummary[]
  export function useLocalDrafts(userId: string | null): readonly LocalDraftSummary[]   // server snapshot []; refreshes on 'storage' events (other tabs) and on this module's own change signal (this tab)
  export function discardLocalDraft(input: { readonly userId: string; readonly draftId: string }): Promise<void>  // storage key + local snapshots, then signals this tab's subscribers
  // in-use-dialog.tsx
  export function InUseDialog(props: {
    readonly series: { readonly id: string; readonly title: string; readonly referenceCount: number } | null
    readonly maps: readonly { readonly mapId: string; readonly title: string }[] | null   // null = count only
    readonly onClose: () => void
    readonly onOpenMap?: (event: MouseEvent<HTMLAnchorElement>, mapId: string) => void
  }): JSX.Element
  // use-start-map-with-series.ts
  export function useStartMapWithSeries(): (input: { readonly datasetId: string }) => Promise<void>   // fetch owner detail, map clone handoff, navigate /maps/editor/new?cloneRef (+lang)
  // in-use-notice.ts — a refusal can arrive after the page that held the delete is gone (the series page moves to the list)
  export function announceInUse(input: { readonly series: { readonly id: string; readonly title: string; readonly referenceCount: number }; readonly maps: readonly { readonly mapId: string; readonly title: string }[] }): void
  export function useInUseNotice(): { readonly notice: Parameters<typeof announceInUse>[0] | null; readonly clear: () => void }
  ```
  `announceInUse` opens the hub's `InUseDialog` when a hub is mounted (subscriber present); otherwise it toasts „„{title}" nu s-a șters: o folosește o hartă." Every series `onFailed` calls it for a `DatasetInUseError`; any other failure toasts „„{title}" nu s-a șters. Încearcă din nou." (never the API message).
- [ ] **Step 1: Write the failing tests**

```ts
it('lists only this account’s drafts that hold something', () => {
  localStorage.setItem(draftKey('u1', 'a'), persisted({ title: 'Șomaj', rows: [filled('100004')] }))
  localStorage.setItem(draftKey('u1', 'b'), persisted({ title: '', rows: [] }))
  localStorage.setItem(draftKey('u2', 'c'), persisted({ title: 'Alt cont', rows: [] }))
  expect(listLocalDrafts('u1').map((d) => d.draftId)).toEqual(['a'])
})
it('a new draft survives in localStorage; a saved series’ edits stay in sessionStorage', () => {})
it('saving a draft moves it out of the strip', () => { /* migrate draft→dataset: localStorage key gone, sessionStorage key set */ })
it('scope is in the address; the public list failing alone says so', () => { /* ?scope=public; public query error → ListError, mine unaffected */ })
it('a used series opens the in-use dialog with its count and sends nothing', () => { /* referenceCount 2 → 'The series is used in 2 maps', prepare not called */ })
it('a refused held delete brings the row back with the maps', async () => {
  // referenceCount 0, confirm, notice closes, send rejects with DatasetInUseError {m1 own, m9 foreign}
  // row visible again; dialog lists link 'Own map' → /maps/editor/m1, text 'and in 1 map of other people'
})
it('discarding a draft is held like a delete; once sent it does not come back in this tab', async () => {
  // hold 'draft:a' → hidden; notice closes → discardLocalDraft → key released
  expect(screen.queryByText('Șomaj')).toBeNull()   // the strip re-read storage without a 'storage' event
})
it('rows show „214 din 3.186" only when the UAT directory is cached, else „214 de valori"', () => {})
it('never imports the preview dialog', () => { expect(readSource('series-tab.tsx') + readSource('series-row.tsx')).not.toMatch(/uploaded-map-dataset-dialog|map-analytics-workspace/) })
it('„Folosește într-o hartă nouă" starts a map with the series, keeping lang', async () => {})
it('a refusal with no hub on screen becomes a toast; with the hub, the dialog', () => { /* announceInUse without subscriber → toast.error; with useInUseNotice mounted → notice set, no toast */ })
```
- [ ] **Step 2: Run** `tools/unit.sh src/features/advanced-map-datasets/store/local-drafts.test.ts src/features/advanced-map-datasets/store/dataset-editor-draft-store.test.ts src/features/maps-hub/components/series-tab.test.tsx src/features/maps-hub/components/in-use-dialog.test.tsx src/features/maps-hub/data/in-use-notice.test.ts src/features/maps-hub/hooks/use-start-map-with-series.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** from `pages.hub.tsx` (`SeriesTab`, `SeriesRow`, `DraftsStrip`) and `pages.dialogs.tsx` (`InUseDialog`), with the decisions above. Public rows link to `/maps/datasets/public/$publicId` and offer „Vezi valorile" and „Creează o copie a ta" (today's clone handoff → `/maps/datasets/new?draftId&cloneRef`). Empty state's „Importă dintr-un fișier" opens a new draft with `import=1`. „Serie nouă" mints a new `draftId` (the old draft stays in the strip). Series held deletes use `prepareAdvancedMapDatasetDelete`; `onSent` removes the detail query and invalidates `advancedMapDatasetsKeys.all`.
- [ ] **Step 4: Run** Step 2 plus `src/features/maps-hub/components/maps-hub-page.test.tsx src/features/maps-hub/maps-catalogue.test.ts src/features/advanced-map-datasets/components/dataset-editor-page.test.tsx` — Expected: PASS.
- [ ] **Step 5: Run** `tools/check.sh`. - [ ] **Step 6: Report.**

---

### Task 8: Series data rules — numbers, per-edit cost, order, unsaved baseline, lazy SheetJS

**Amended 9 Dec (Task 7 review):** `utils/clone-draft.ts` builds the copy's title in English („Copy of …"), which the drafts strip and the series page show to Romanian readers. Make it the Lingui message the model rules below already name: t`{title} (copy)`, ro „{title} (copie)" (as the prototype); test that a Romanian catalogue gives „… (copie)".

No visible redesign: the current editor keeps working on the new rules until Task 10 replaces it.

**Files:**
- Create: `src/features/advanced-map-datasets/utils/read-number.ts`, test `read-number.test.ts`
- Create: `src/features/advanced-map-datasets/utils/import-rows.ts`, test `import-rows.test.ts`
- Modify (+ existing tests): `types.ts`, `utils/draft.ts`, `utils/clone-draft.ts`, `utils/clipboard.ts`, `store/dataset-editor-draft-store.ts` (`parsedNumericValue` via `readNumber`; persist v2 migrate; `getDatasetEditorDraft`), `local-snapshots/local-dataset-snapshots-db.ts` (`numberFormat` stamp and conversion), `hooks/use-advanced-map-dataset-local-snapshots.ts`, `hooks/use-advanced-map-dataset-editor-initial-state.ts`, `components/dataset-editor-map-preview.tsx`, `components/dataset-editor-page.tsx` (server rows converted for its hash only) — all under `src/features/advanced-map-datasets/`

**Interfaces:**
- Produces:
  ```ts
  // read-number.ts — readNumber/tidyValue/isInvalidValue copied from pages.number.ts unchanged
  export interface ReadNumber { readonly value: number; readonly display: string; readonly api: string }
  export function readNumber(input: { readonly text: string }): ReadNumber | null
  export function tidyValue(raw: string): string
  export function isInvalidValue(raw: string | undefined): boolean
  export function apiNumberToDisplay(api: string | null | undefined): string   // MapDecimal(api).toFixed() with '.'→','; '' for empty; the input unchanged if not a decimal
  export function numberCellToDisplay(value: number): string                   // a spreadsheet's numeric cell, never through readNumber
  export function displayToApi(display: string): string | null                 // readNumber(display)?.api ?? null
  // import-rows.ts
  export interface ImportLine { readonly line: number; readonly raw: string; readonly sirutaCode: string | null; readonly display: string; readonly problem: ImportProblem | null; readonly note?: AdvancedMapDatasetJsonItem | null }
  export type ImportProblem = { kind: 'no-value' } | { kind: 'not-number'; value: string } | { kind: 'unknown-siruta'; code: string } | { kind: 'ambiguous'; name: string; count: number } | { kind: 'unknown-place'; place: string }
  export function pasteToMatrix(text: string): string[][]                       // tab or „;" per line
  export function readImportFile(file: File): Promise<(string | number)[][]>    // CSV/TSV via text; XLSX via `await import('xlsx')`, raw: true
  export function matchImportRows(input: { readonly matrix: readonly (readonly (string | number)[])[]; readonly directory: readonly AdvancedMapDatasetReferenceRow[] }): readonly ImportLine[]
  ```
  `matchImportRows`: a recognised header row (today's aliases in `draft.ts`) keeps column mapping (value + note columns); otherwise column 1 is a SIRUTA code or a name („Victoria, Iași" disambiguates), the last column the value; numeric cells → `numberCellToDisplay`, text cells → `readNumber`.
- Model rules: `mapDatasetDetailToDraft` and the clone draft store `apiNumberToDisplay(row.valueNumber)`; rows are ordered by name (`Intl.Collator('ro')`), then county (R13-I3); `validateAdvancedMapDatasetDraftForSave` sends `displayToApi` and returns `{ ok:false, invalidSirutaCodes }` for every row whose text is not a number (R13-I15, I17), and `issues` messages in English msgids (no „Title is required." raw string reaches a toast: the page decides the words); comparable hashes compare `displayToApi` normalised through `MapDecimal(...).toString()`; CSV export writes the display form, JSON export the API form; the copy title is t`{title} (copy)` („… (copie)"); the export file name is the title's slug or `serie-de-date`.
- Per-edit cost (R13-I1): `normalizeDraftRow` calls `AdvancedMapDatasetJsonItemSchema.safeParse` only when `valueJson` is non-null; the local-snapshots hook builds the dirty hash from `draft` directly and serialises only when it writes a snapshot.
- Values stored before this change: persisted drafts (zustand `version: 1`) and IndexedDB local versions hold the old form, which the old parser read as **dot-decimal** („1.234" = 1,234). The draft store's persist `version` becomes 2 with a `migrate` that converts each row's `valueNumber` matching `^[+-]?\d+(\.\d+)?$` through `apiNumberToDisplay` (other text kept as typed); local-version records gain `numberFormat: 'display'` when written, and a record without it is converted the same way on restore.
- `export function getDatasetEditorDraft(resourceKey: string): AdvancedMapDatasetDraft` (in `dataset-editor-draft-store.ts`): the store's state at call time, for Task 10's save.
- Unsaved baseline (R13-C4 a): for `draft:` resource keys the baseline hash is the empty draft's, so a restored draft with content still reads as unsaved.
- I18 (rows outside the directory) stays out: the server validates rows against the same UAT universe.

- [ ] **Step 1: Write the failing tests**

```ts
// read-number.test.ts: the prototype's 43 cases verbatim, plus
it('never reads an API value as grouped thousands', () => {
  expect(apiNumberToDisplay('1.234')).toBe('1,234'); expect(apiNumberToDisplay('1e-7')).toBe('0,0000001'); expect(apiNumberToDisplay('-12.50')).toBe('-12,5')
  expect(readNumber({ text: apiNumberToDisplay('1.234') })?.api).toBe('1.234')
})
it('reads a spreadsheet number cell as a number', () => { expect(numberCellToDisplay(1.234)).toBe('1,234') })
// draft.test.ts
it('round-trips a three-decimal value: load → save → CSV → re-import', () => {
  const draft = mapDatasetDetailToDraft('k', detail([{ sirutaCode: '100004', valueNumber: '1.234' }]), directory)
  expect(row(draft, '100004').valueNumber).toBe('1,234')
  expect(okPayload(validateAdvancedMapDatasetDraftForSave(draft)).rows[0].valueNumber).toBe('1.234')
  const lines = matchImportRows({ matrix: pasteToMatrix(serializeAdvancedMapDatasetRowsToCsv(draft.rows)), directory })
  expect(lines.find((l) => l.sirutaCode === '100004')?.display).toBe('1,234')
})
it('refuses to save text that is not a number and names every row', () => { /* '12,5,3' and 'n/a' → invalidSirutaCodes ['…','…'] */ })
it('sends typed values as decimal strings', () => { /* '1.234,5' → '1234.5'; '12,5' → '12.5' */ })
it('orders saved rows by name, not SIRUTA text', () => {})
// types.test or draft.test
it('normalising an empty row does not parse a note', () => { const spy = vi.spyOn(AdvancedMapDatasetJsonItemSchema, 'safeParse'); normalizeEmptyRows(3186); expect(spy).not.toHaveBeenCalled() })
// import-rows.test.ts
it('matches SIRUTA, names, name+county; reports ambiguous and unknown with reasons', () => {})
it('loads SheetJS only for a spreadsheet', async () => { /* vi.mock('xlsx') factory counter: CSV file → 0 loads; .xlsx → 1 */ })
it('keeps today’s headed files with note columns', () => {})
// local snapshots hook test
it('a restored new draft with content is unsaved', () => {})
// dataset-editor-draft-store.test.ts / local-dataset-snapshots-db.test.ts
it('a draft stored before this change keeps 1.234 as one point two three four', () => {
  localStorage.setItem(draftKey('u1', 'a'), JSON.stringify({ version: 1, state: persisted({ rows: [{ sirutaCode: '100004', valueNumber: '1.234' }] }) }))
  expect(row(getDatasetEditorDraft(resourceKey('u1', 'draft:a')), '100004').valueNumber).toBe('1,234')
})
it('restoring an old local version converts its values the same way', async () => { /* record without numberFormat, valueNumber '1.234' → '1,234' */ })
```
- [ ] **Step 2: Run** `tools/unit.sh src/features/advanced-map-datasets/utils/read-number.test.ts src/features/advanced-map-datasets/utils/import-rows.test.ts src/features/advanced-map-datasets/utils/draft.test.ts src/features/advanced-map-datasets/utils/clipboard.test.ts src/features/advanced-map-datasets/store/dataset-editor-draft-store.test.ts src/features/advanced-map-datasets/hooks/use-advanced-map-dataset-editor-initial-state.test.ts src/features/advanced-map-datasets/local-snapshots/local-dataset-snapshots-db.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** the rules above. `draft.ts` loses its static `xlsx` import (papaparse stays). Every call site of `parseAdvancedMapDatasetNumericValue` / `parseDatasetValueText` in the feature moves to `readNumber` (grep them; the map preview builds its value with `displayToApi`). If a typed draft from before this change holds API-looking text, it is read as typed (decision 5).
- [ ] **Step 4: Run** Step 2 plus `src/features/advanced-map-datasets/components/dataset-editor-page.test.tsx src/features/advanced-map-datasets/components/dataset-editor-map-preview.test.tsx src/features/advanced-map-datasets/components/dataset-import-dialog.test.tsx src/features/advanced-map-datasets/local-snapshots/local-dataset-snapshots-db.test.ts` — Expected: PASS.
- [ ] **Step 5: Run** `tools/check.sh`. - [ ] **Step 6: Report** (include before/after of the safeParse count).

---

### Task 9: Series page parts (values bar and grid, Detalii, note, import, versions, leave)

**Amended 9 Dec after the Task 4 reviews — this line wins over anything below that disagrees:**
- `SeriesDetailsSheet`'s `saved` has no `referenceCount` (the server never sends it): `saved: { createdAt: string; publicId: string | null } | null`, and the sheet shows no usage count.
- After Task 8's review: imports refuse an ambiguous `1.234` (one dot, three digits after, no comma) with its reason, and pasted lines split only on a tab or „;". The import-preview test reads: paste `100004\t1.234` → listed as not understood with the ambiguity sentence; `100004\t12.5` → „12,5"; `100004\t1.234,5` → „1234,5".
- The import dialog imports the understood lines and lists the rest with their reasons (one action: „Importă {n} valori"); it never refuses the whole paste because of one bad line.
- From Task 3's review (M1): after „Rămâi" in the leave dialog, focus returns to the control that was focused before it opened.

Built and tested standalone; mounted in Task 10. From `pages.grid.tsx` and `pages.dialogs.tsx`.

**Decisions:**
- Row order with „Doar completate" off: the rows that had a value when the page opened (or when the filter was last turned on, after an import, undo/redo or a version restore) come first, then the rest, each in name order — the set is frozen so nothing moves under the cursor. With it on: only that set.
- Keyboard order = visual order at both widths: the „Doar completate" switch is rendered twice (one `md:hidden` on the first phone line beside Tabel | Hartă, one `hidden md:flex` last on the desktop row), bound to one state; no CSS `order`.
- UAT kinds are translated words (`uatLevelLabel`); „Comună" is not repeated on every row.

**Files (all under `src/features/advanced-map-datasets/`):**
- Create: `hooks/use-is-phone.ts`, `hooks/use-visible-rows.ts` (+ test), `utils/uat-level.ts` (+ test), `components/series-values-bar.tsx`, `components/series-values-grid.tsx` (with the memo `ValueRow`), `components/series-note-dialog.tsx`, `components/series-import-dialog.tsx`, `components/series-details-sheet.tsx`, `components/series-history-dialog.tsx`, `components/series-leave-dialog.tsx`; tests `series-values-bar.test.tsx`, `series-values-grid.test.tsx`, `series-import-dialog.test.tsx`, `series-details-sheet.test.tsx`
- Modify: `src/features/maps-hub/maps-catalogue.test.ts` (`CHECKED_SOURCES` += `'src/features/advanced-map-datasets/components/series-'`)

**Interfaces:**
- Consumes: `readNumber`, `tidyValue`, `isInvalidValue`, `matchImportRows`, `pasteToMatrix`, `readImportFile` (Task 8); `TOUCH`, `IconAction`, `VisibilityMark`, `When` (Task 1); `usePrivateLocked` (Task 4).
- Produces:
  ```ts
  export interface GridFilters { readonly query: string; readonly county: string; readonly filledOnly: boolean }
  export function useIsPhone(): boolean   // (max-width: 767px), server snapshot false
  export function useVisibleRows(input: { readonly rows: readonly AdvancedMapDatasetDraftRow[]; readonly filters: GridFilters; readonly filledKeys: ReadonlySet<string> }): readonly AdvancedMapDatasetDraftRow[]
  export function uatLevelLabel(levelName: string | null | undefined): string | null   // null for a commune
  export function SeriesValuesBar(props: { view: 'table' | 'map'; filters: GridFilters; counties: readonly string[]; filledCount: number; invalidCount: number; onView: (v: 'table' | 'map') => void; onFilters: (p: Partial<GridFilters>) => void; onJumpToInvalid: () => void })
  export function SeriesValuesGrid(props: { rows: readonly AdvancedMapDatasetDraftRow[]; totalCount: number; unit: string; filters: GridFilters; jumpTo: string | null; onJumped: () => void; onCommit: (sirutaCode: string, text: string) => void; onNote: (sirutaCode: string) => void; onSearchAll: () => void })
  export function SeriesNoteDialog(props: { row: AdvancedMapDatasetDraftRow | null; onApply: (sirutaCode: string, note: AdvancedMapDatasetJsonItem | null) => void; onClose: () => void })
  export function SeriesImportDialog(props: { open: boolean; directory: readonly AdvancedMapDatasetReferenceRow[]; filledCount: number; onImport: (input: { lines: readonly ImportLine[]; overwrite: boolean }) => void; onClose: () => void })
  export interface SeriesMetadata { readonly title: string; readonly unit: string; readonly description: string; readonly markdown: string; readonly visibility: AdvancedMapDatasetVisibility }
  export function SeriesDetailsSheet(props: { open: boolean; metadata: SeriesMetadata; saved: { referenceCount: number; createdAt: string; publicId: string | null } | null; datasetId: string | null; titleError: string | null; onOpenChange: (open: boolean) => void; onChange: (patch: Partial<SeriesMetadata>) => void; onEditStart: () => void; onEditEnd: () => void })
  export function SeriesHistoryDialog(props: { open: boolean; snapshots: readonly LocalDatasetSnapshotRecord[]; onClose: () => void; onKeep: () => void; onRestore: (id: number) => void })
  export function SeriesLeaveDialog(props: { open: boolean; title: string; changes: number; onStay: () => void; onDiscard: () => void; onSaveAndLeave: () => void })
  ```
  Each `ValueRow` keeps its typed text locally and calls `onCommit` on blur or Enter (Enter → next row, ⇧Enter → previous, Esc drops the typing); the input is named „Valoare pentru {name}, {county}" and carries `data-value-siruta` (Task 10 flushes through it).
- [ ] **Step 1: Write the failing tests**

```ts
it('Tab order in the values bar is the visual order at both widths', () => {
  // desktop: the displayed controls in DOM order = ['Table','Map','Search','County','Only filled']; the md:hidden copy is not displayed
  // phone: ['Table','Map','Only filled','Search','County']
})
it('typing redraws one row and commits on blur, tidying the number', async () => {
  await user.type(input('Victoria, Iași'), '1.234,5'); expect(onCommit).not.toHaveBeenCalled()
  await user.tab(); expect(onCommit).toHaveBeenCalledWith('100004', '1234,5')
})
it('Esc drops the typing; Enter moves to the next row', () => {})
it('names every value field after its UAT and flags text that is not a number', () => { /* aria-invalid + 'Not a number.' described */ })
it('filled rows first, frozen: clearing a value does not move its row', () => {})
it('searching under „Doar completate" offers the same search in all rows', () => { /* button 'Search “Vic” in all 3,186' keeps the query */ })
it('the import preview shows what was understood', () => { /* paste '1.234\n12.5' with codes → '1234', '12,5'; unrecognised lines listed with reasons */ })
it('Detalii marks the missing title and locks Privată with its reason', () => { /* usePrivateLocked → radio disabled, 'A public map uses it, so it cannot be private.' */ })
it('the county select has a name', () => { expect(screen.getByRole('combobox', { name: 'County' })).toBeInTheDocument() })
```
- [ ] **Step 2: Run** `tools/unit.sh src/features/advanced-map-datasets/components/series-values-bar.test.tsx src/features/advanced-map-datasets/components/series-values-grid.test.tsx src/features/advanced-map-datasets/components/series-import-dialog.test.tsx src/features/advanced-map-datasets/components/series-details-sheet.test.tsx src/features/advanced-map-datasets/hooks/use-visible-rows.test.ts src/features/advanced-map-datasets/utils/uat-level.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** from the prototype files named above (markup, sizes, words), on the draft row type. The grid uses `useWindowVirtualizer` (no box inside the page, R13-M17) with the prototype's estimates and scroll padding. History dialog: the local snapshots, „Versiuni în acest browser" with the prototype's explanation (R13-M5). Note dialog maps text/link/markdown to `AdvancedMapDatasetJsonItem`. Every dialog with its own close passes `hideCloseButton`; the sheet passes `closeClassName` for a 44 px close.
- [ ] **Step 4: Run** Step 2 plus `src/features/maps-hub/maps-catalogue.test.ts` — Expected: PASS.
- [ ] **Step 5: Run** `tools/check.sh`. - [ ] **Step 6: Report.**

---

### Task 10: The series page (`/maps/datasets/new` and `/maps/datasets/$id`)

**Amended 9 Dec after the Task 4 reviews — these lines win over anything below that disagrees:**
- After Task 9's re-review: a `ValueRow` commits its typed text when it unmounts. So before the leave check (blocker), the new-series content check, a discard or a delete, the page first commits the focused value field (blur the active element and let its commit land); otherwise a Back press could store text after the leave check passed, or revive a discarded draft. Test: type without blurring, press Back on a saved series → the leave dialog opens with that change counted; discard a new draft with a field focused → nothing is written after the discard.
- After Task 9: applying a note sets the row's `payloadDraft: null` (else the old payload draft overrides the new note); `onCommit`/`onNote` passed to `SeriesValuesGrid` are `useCallback`-stable and unchanged rows keep their identity (the memo `ValueRow` depends on it); the lead checks scrolling (`scrollToIndex`, „Arată-mi" to the first invalid value) in the browser.
- After Task 8's review: a draft row's `valueNumber` may hold typed text that is not in display form („1.234,5", „12.5"); always read it through `readNumber`, never assume display form.
- After Task 5: a held delete's `onSent` first removes the item from every cached list page (`setQueryData` on the infinite list, by id) and only then invalidates, so the row never shows again while the refetch is in flight.
- No `referenceCount` anywhere (the server never sends it). Delete from the page: confirm when the series holds values; then `holdDelete` and navigate to `/maps/datasets` with `ignoreBlocker: true`. A refusal's `onFailed` calls `announceInUse({ series, mapIds })` with the ids from `readDatasetInUse` (Task 7's amended shape).
- A failed delete words the error by kind, never `error.message`.
- After Task 5's review: the router's `onBeforeNavigate` also fires on `router.invalidate()` with the current path, so a hold made outside the hub paths can be sent early. The series page holds and navigates to `/maps/datasets` in the same handler, with nothing awaited between.

Assembles `pages.series.tsx` on the real hooks and replaces `AdvancedMapDatasetEditorPage`.

**Rules (decisions 1, 2, 6 and the polish rulings):**
- One sticky two-line bar (back · H1 title + pencil opening Detalii · status line · undo, redo, a ghost „Importă" · „⋯" (Detalii, export items, Versiuni în acest browser, use in a new map, copy, public page, delete) · Save, the one primary, or „Salvată" text when clean — iteration 3/4); below 768 px: back, title, „⋯", Save. No floating pill, no „este publicat" banner (R13-I2, I4).
- Back: „‹ Serii de date", or „‹ {map title}" when `from` names a map the author can read (map query); an unknown `from` falls back to the list.
- A **new** series never asks before leaving and never warns on unload; leaving with content toasts „Ciorna „{title}" rămâne în acest browser, în Serii de date." A **saved** series with changes asks (`SeriesLeaveDialog`: Rămâi / Pleacă fără să salvezi / Salvează și pleacă) through `useBlocker` (`enableBeforeUnload` only while it has changes).
- Save reads the draft with `getDatasetEditorDraft(resourceKey)` (Task 8) **at call time**, after committing the field that has focus (blur the active element, then save on the next task) — never from a render's closure. Ctrl/⌘+S saves; Ctrl/⌘+Z / ⇧Z / Y undo and redo outside text fields.
- Save refusals in words: untitled → Detalii opens with „Scrie un titlu: după el găsești seria în liste și în hărți."; values not numbers → „Nu se poate salva: {n} valori nu sunt numere." with „Arată-mi" (jump to the first); network/server failure → „Nu s-a salvat: serverul nu a răspuns. Modificările tale sunt încă aici." with „Încearcă din nou"; a visibility→private refusal reverts the visibility, `markPrivateRefused`, toasts the Task 7 sentence.
- After saving a new series: `replace` to `/maps/datasets/$id` (keeping `from`, `lang`) and toast „Seria „{title}" e salvată." with „Folosește într-o hartă"; a used series: „Salvată. Cele {n} hărți care o folosesc arată deja valorile noi."
- Delete from the page: in use (`referenceCount > 0`) → `InUseDialog` (count only); else confirm when it holds values; then `holdDelete` and navigate to `/maps/datasets` with `ignoreBlocker: true` (unsaved changes of a series being deleted must not stop the move, or the author would stay on a page whose DELETE goes out in 8 s; the move to the list does not send); its `onFailed` calls `announceInUse` (Task 7), which the hub now on screen shows as the in-use dialog. A draft's „Renunță la ciornă" uses `discardLocalDraft`.
- „Doar completate" defaults on only for a saved series with values (`filled` absent = default); filters, view, Detalii and `import` live in the address (R13-I16).
- The Map tab loads `DatasetEditorMapPreview` with `React.lazy` behind the dot loader (it carries the map workspace); the page draws its bar before the UAT directory arrives („Se încarcă lista UAT-urilor").

**Files:**
- Create in `src/features/advanced-map-datasets/`: `components/series-page.tsx`, `components/series-bar.tsx`, `hooks/use-series-back-target.ts`, `hooks/use-series-shortcuts.ts`; tests `series-page.test.tsx`, `use-series-back-target.test.ts`
- Modify: `src/routes/maps/datasets/new.lazy.tsx`, `src/routes/maps/datasets/$datasetId.lazy.tsx` (render `SeriesPage`; the `new` route's missing-`draftId` state uses `DotLoader`)
- Delete (once nothing imports them; grep first): `components/dataset-editor-page.tsx` (+ test), `components/dataset-unsaved-changes-dialog.tsx`, `components/dataset-editor-uat-dialog.tsx` (+ test), `components/dataset-import-dialog.tsx` (+ test), `components/dataset-local-snapshots-modal.tsx`, `blocker/advanced-map-dataset-unsaved-changes.ts` (+ test) if unused, and `parseAdvancedMapDatasetTextImport`/`parseAdvancedMapDatasetFileImport` if unused
- Modify: `src/features/maps-hub/maps-catalogue.test.ts` (`CHECKED_SOURCES` += `'src/features/advanced-map-datasets/'`)

**Interfaces:**
- Consumes: everything above; `useAdvancedMapDatasetDraftHistory`, `useAdvancedMapDatasetLocalSnapshots`, `useAdvancedMapDatasetEditorInitialState`, `useDatasetEditorDraftStore`, the save mutations (existing).
- Produces: `SeriesPage(props: { readonly mode: 'new' | 'edit'; readonly resource: string; readonly datasetId?: string; readonly search: SeriesPageSearch; readonly onSearch: (patch: Partial<SeriesPageSearch>) => void; readonly viewport: { mapZoomOverride?: number; mapCenterOverride?: [number, number]; onMapViewportChange?: (v: PublicMapViewport) => void } })`; `useSeriesBackTarget(from: string | undefined): { readonly to: '/maps/datasets' | '/maps/editor/$mapId'; readonly params?: { mapId: string }; readonly label: string; readonly short: string }`.

- [ ] **Step 1: Write the failing tests**

```ts
it('Ctrl+S saves the value still being typed', async () => {
  await user.type(input('Victoria, Iași'), '12,5')          // no blur
  await user.keyboard('{Control>}s{/Control}')
  expect(replaceRows).toHaveBeenCalledWith(expect.objectContaining({ input: { rows: expect.arrayContaining([{ sirutaCode: '100004', valueNumber: '12.5', valueJson: null }]) } }))
})
it('„Salvează și pleacă" with a field focused saves it, then leaves', async () => {
  await user.type(input('Victoria, Iași'), '7')           // focus stays in the field
  blockerState({ status: 'blocked' })                       // the leave dialog is open
  await user.click(screen.getByRole('button', { name: 'Save and leave' }))
  expect(replaceRows).toHaveBeenCalledWith(expect.objectContaining({ input: { rows: expect.arrayContaining([expect.objectContaining({ sirutaCode: '100004', valueNumber: '7' })]) } }))
  expect(proceed).toHaveBeenCalledTimes(1)
})
it('deleting a series with unsaved changes moves to the list past the blocker', async () => {
  // dirty, referenceCount 0, no values → delete
  expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ to: '/maps/datasets', ignoreBlocker: true }))
})
it('a new series never asks; a saved one with changes asks with three choices', () => {})
it('beforeunload is armed only while a saved series has changes', () => {})
it('saving a new series replaces the address with /$id, keeping from and lang', () => {})
it('save refusals are sentences, never the API message', () => { /* mutation rejects Error('Failed to fetch') → 'Not saved: the server did not answer. Your changes are still here.' */ })
it('a saved series opens on its values; a new one on all rows', () => {})
it('no „este publicat" banner and one save control', () => { expect(screen.getAllByRole('button', { name: /^Save/ })).toHaveLength(1) })
it('back goes to the map it came from; an unknown map falls back to the list', () => {})
it('deleting a used series shows the in-use dialog and sends nothing', () => {})
it('the Map tab is lazy', () => { expect(readSource('series-page.tsx')).not.toMatch(/^import .*dataset-editor-map-preview/m) })
```
- [ ] **Step 2: Run** `tools/unit.sh src/features/advanced-map-datasets/components/series-page.test.tsx src/features/advanced-map-datasets/hooks/use-series-back-target.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** the rules above from `pages.series.tsx`, keeping today's clone handoff (`cloneRef`, the copy-link-expired notice cleared once acted on, R13-M18), draft-storage migration after create, and `MapsSignInScene` / `MapsMissingScene list="series"` / `MapsFailedScene` states. Call `useHeldDeleteFlush()`.
- [ ] **Step 4: Run** Step 2 plus every remaining test in `src/features/advanced-map-datasets/` (list them with `ls`), `src/features/maps-hub/maps-catalogue.test.ts` and `src/routes/maps/-maps-routes.test.ts` — Expected: PASS.
- [ ] **Step 5: Run** `tools/check.sh`. - [ ] **Step 6: Report** (list deleted files and every catalogue entry; say which texts of the deleted files became obsolete).

---

### Task 11: The map editor's bar, Detalii, Versiuni and „⋯" (iteration 8)

Added 9 Dec after the owner's iteration-8 note ("keep the panel, but add the header navigation and buttons from the prototype"; on the bar: "I like this!"). Source: `pages.map.tsx` (`EditorBar`, `MapDetailsSheet`, `VersionsDialog`, the `menu`) and the request's Iteration 8 entry. The series stay edited in the panel; nothing here links to the series page.

**Amended 9 Dec (lead, before dispatch) — these lines win over anything below that disagrees:**
- Save saves at once with the map's current visibility (as the prototype): no save dialog. `MapAnalyticsSaveSnapshotDialog` goes once unused (grep first); visibility lives in Detalii (a PATCH, as the hub does), with the publish refusal handled as in Task 6 (PATCH first; on a 400 `InvalidInputError` name the private series via `findPrivateSeriesInMap`; a 403 its own sentence).
- The versions dialog file is `map-editor-versions-dialog.tsx` (the hub already has a `map-versions-dialog.tsx`). Reuse the hub's version row pieces if they fit without new props; otherwise keep it separate and simple.
- Leaving: commit pending text fields before the leave check, as the series page does (Task 10).

**Rules:**
- One sticky bar over the whole editor (above the panel and the map), the series page's `series-bar` shape (Task 10): „‹ Hărți" (`useBlocker` asks with `UnsavedChangesDialog` as today) · H1 title button + pencil opening Detalii · status line `VisibilityMark` · `SaveMark` (`dirty`/`saving`) · undo, redo, open the public map (only when public) · „⋯" · Save, or „Salvată" text when there is nothing to save. Below 768 px: back, title, „⋯", Save; undo/redo and the public map move into „⋯".
- Save calls today's `requestSaveSnapshot`; the floating `save-snapshot-cta` pill in the workspace goes. `MapEditorHeadRow` (Task 3) is replaced by the bar.
- Undo/redo of the map state: a new `useMapStateHistory(mapState, setMapState)` (past ≤ 50, cleared on load/restore/import); Ctrl/⌘+Z, ⇧Z, Y outside text fields. Today's delete-undo toasts stay.
- „Setări hartă" (`MapAnalyticsOwnerConfigModal`) is removed. Its parts move: title, description, visibility (Privată/Publică radio list, the publish refusal in words as today) and the public link with „Copiază" → `MapDetailsSheet` (side sheet, changes apply as typed; replaces `MapAnalyticsAboutDialog`); saved versions (restore) and the local snapshots → one `MapVersionsDialog` with a „Salvate | În acest browser" switch (replaces `MapAnalyticsLocalSnapshotsModal` and the panel's dashed button); export/import configuration, copy public link, „Creează o copie", „Șterge harta" (confirm, then `handleDeleted`) → „⋯". County outlines → Task 12.
- „⋯" order: Detalii, Versiuni · (copy public link) · Creează o copie, Exportă configurația, Importă o configurație · Șterge harta.

**Files:** create `src/features/advanced-map-analytics/components/map-editor-bar.tsx`, `map-details-sheet.tsx`, `map-versions-dialog.tsx`, `hooks/use-map-state-history.ts` (+ tests); modify `map-analytics-editor-page.tsx`, `map-analytics-workspace.tsx` (`panelHead` → a `bar` slot above the row; drop the save pill and `localSnapshotsFooter`); delete once unused (grep first): `map-editor-head-row.tsx` (+ test), `map-analytics-owner-config-modal.tsx` (+ test), `map-analytics-about-dialog.tsx` (+ test), `map-analytics-local-snapshots-modal.tsx` (+ test).

**Tests (names and assertions):** the bar shows one Save control and „Saved" text when clean; back with changes opens the leave dialog; undo after a series toggle restores it and redo re-applies it; Ctrl+Z in a text field does not undo the map; Detalii edits the title live and a refused publish shows the sentence, not the API message; Versiuni restores a saved version and a local one; „Delete map" confirms, then calls the delete; the public-map button exists only when the map is public; below 768 px undo/redo are menu items.

### Task 12: The map editor's left panel, redesigned (iterations 8–10)

Source: `pages.map-panel.tsx` (read it first) and the request's Iterations 8–10. **Rewritten 9 Dec for iteration 10 — this text replaces the earlier Task 12.** The series cards keep today's look and menus (owner); everything else in the panel changes.

**Rules:**
- Top: Hartă/Tabel/Analiză as the quiet segmented switch (`bg-muted p-1`, active `bg-background ring-1 ring-border`) and the fold button; under it, only when there are warnings, one amber line „{n} warnings about the data" (opens today's warnings dialog). `MapAnalyticsEditorHeader`'s title block, boundaries select and gear go (the title is in the bar, Task 11).
- Sections in this order, each head one collapse button (chevron, name in `text-sm font-semibold`, `bg-muted` count chip hidden at 0) plus its „+": **Serii de date** (today's cards; second line `{kind} · {unit}`, never the id prefix; `MapEditorSeriesLink` goes) → **Culori** (today's bins presets) → **Locuri** („Arată pe [UAT-uri | Județe]" switch, which calls today's `handleMapViewTypeChange` with its confirmation, then the group workspaces; on counties one line „Grupurile se fac din UAT-uri. Treci pe UAT-uri ca să le vezi." and the „+" disabled, since `canCreateManualGroups` needs UAT) → **Filtre** (today's value-filter rules). No „N … configurate" lines. Empty sections: one muted sentence with a link-button (no dashed boxes).
- Light rows for presets, group workspaces and rules (`ListRow` in the prototype): no card; a round choice mark for the one in use (preset: `onSetActivePreset`; workspace: `onToggleActiveGroupWorkspace`), name and one detail line; presets end with a swatch strip of their classes' colours; rules start with their `Switch` and read as today's `buildRuleSummary` sentence (struck through when off). Drag handle (dnd-kit, as today) and the „⋮" menu (today's items, unchanged) show on hover or keyboard focus from 768 px, always below. Every control today's rows have keeps a place: drag, activate, enable, menu.
- Group create mode: today's dashed hint becomes one `bg-muted/60` line under the groups with „Gata" (calls `onFinish`). The group config panel that opens over the aside (`ManualGroupWorkspaceConfigPanel`) is unchanged.
- Footer: „Cum socotim populația" (today's `PopulationMethodologyNote`, opened from a link) · „Contururi: geo-spatial.org", one `text-xs` line. The local-snapshots button is gone (Task 11's Versiuni).
- County outlines move from the settings modal to the map's layer control in `InteractiveMap` beside roads and the population grid: optional props `showCountyLines?: boolean; onShowCountyLinesChange?: (on: boolean) => void` (the public viewer passes nothing and keeps its behaviour); disabled when the map is on counties.
- **The panel folds (iteration 9):** from 1024 px a „Hide the panel" `IconAction` (PanelLeftClose) beside the view switch hides the `aside`; folded, a floating bar at the map's top left holds „Panel" (PanelLeftOpen, reopens) and the three view icons (`aria-pressed`). Both carry `aria-controls` on the aside and `aria-expanded`. Remembered per browser in `localStorage` (`maps-editor-panel`), read after hydration (the server renders it open); the map calls MapLibre `resize()` after the width changes. Not on phones.
- Phone keeps today's overlay of the controls; the sections above render inside it.
- **Who else renders these parts:** `AdvancedMapAnalyticsSeriesPanel`, `…BinsPanel` and `…ValueFiltersPanel` are used only by `map-analytics-workspace.tsx`, whose read-only, standalone and preview layouts change the same way (read-only rows show no menu, drag or add). Grep before editing and list any other user in the report.

**Files:** modify `map-analytics-workspace.tsx` (panel order, `ManualGroupWorkspacePanel` and its list item, create-mode line, footer), `map-analytics-editor-header.tsx` (or replace with `map-panel-top.tsx`), `src/components/maps/advanced-map-analytics/advanced-map-analytics-{series,bins,value-filters}-panel.tsx`, `advanced-map-analytics-bins-preset-list-item.tsx`, the value-filter list item, `advanced-map-analytics-series-list-item.tsx` (second line only), `src/components/maps/InteractiveMap.tsx` (layer props); create `src/components/maps/advanced-map-analytics/panel-section-head.tsx` and `panel-list-row.tsx` (+ tests).

**Tests:** folding hides the panel and shows „Panel" plus the view icons, which still switch the view; the choice survives a remount (storage) and the first render is open; sections render in the order Data series, Colours, Places, Filters; heads show the count chip and no „configured" sentence; collapsing keeps today's persisted `…PanelCollapsed` flags; the series card's second line is kind · unit; the boundaries switch calls `handleMapViewTypeChange`; on counties the groups line shows and „+" is disabled; choosing a preset calls `onSetActivePreset`; a rule's switch calls `onRuleEnabledChange`; row menus keep their items; read-only rows have no menu or drag handle; the county-lines layer toggle calls the handler and is disabled on counties; the public viewer's `InteractiveMap` renders no county-lines toggle.

### Task 13: The place details on the right (iteration 10)

Source: `pages.map-place.tsx`. Replaces the look of `map-analytics-entity-details-panel.tsx` (804 lines) in the editor; keep its data (selection, group context, series rows, profile query).

**Rules:**
- Order: name (H2) and county — with a CUI the name is a link to the UAT page with a small external-link icon after it (owner, 9 Dec), opening in a new tab so an unsaved map stays open (sr-only „(opens in a new tab)"); the foot button opens in a new tab too; the active series' value large (`text-2xl tabular-nums`) with its label above and „Grupul „{group}": {value}" under it when a group workspace is on; the other enabled series one line each (name left, value right); the group with its workspace name and members in plain words (today's „Show more" stays for long member lists); profile rows (leader, address, e-mail, phone, website) only those present — no section when none; SIRUTA and CUI in one `text-xs` muted line; „Deschide pagina UAT-ului" (outline, full width) at the foot only with a CUI. No tracked capitals, no „Selected UAT" chip, no lede sentence, no empty-state sentences.
- Placement: wide screens, a 360 px column inside the map area (below the editor bar; the map's top-right tools move left of it); phones, a bottom sheet (`max-h-[70dvh]`) that sits above the phone dock.
- **Closing (owner):** a pointer-down anywhere outside the panel closes it, unless it lands on another UAT on the map, which replaces the selection; ✕ and Esc close. Menus, popovers and dialogs opened from inside are not outside. A map click with no UAT under it closes.
- The public viewer's place details are not in scope; if they share this component, keep their current props working (grep first).

**Files:** modify `map-analytics-entity-details-panel.tsx` (+ its test) and where the workspace mounts it; create nothing unless the file split helps.

**Tests:** with a CUI the name links to `/entities/{cui}` in a new tab, without one it is plain text; value first: the active series' value is the first value in the panel; a missing CUI hides the identifiers' CUI and the entity link; no profile section when none of its fields exist; a pointer-down on the map background closes; a click on another UAT replaces the name and values without closing; a pointer-down inside the panel or inside a menu opened from it keeps it open; Esc closes; on phones it renders as a bottom sheet above the dock.

---

## After the last task (lead)

- Live check on the preview at 1280 and 360 (light and dark), signed in and out, with `lang=en`: every link keeps the language; the toast clears the dock; a held delete survives a hub-tab move and is sent on leaving; a refused delete returns with its maps; publishing a map with a private series names it; a three-decimal value round-trips; Ctrl+S mid-typing.
- Build sizes against audit §7 (`/maps/datasets` was 1,101 KB raw beyond the entry; `/maps/datasets/new` 1,573 KB): the list must not carry the map workspace; the series page must not carry SheetJS or the workspace until the Map tab.
- Remove the two prototype worktrees per the request's log once the prototypes are ported.
