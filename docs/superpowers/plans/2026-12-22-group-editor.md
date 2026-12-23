# Group editor: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a reader can put a group of public institutions together at `/entities/group`, change one from its page, and find the way there from `/public-institutions`.

**Architecture:** The editor lives in `src/features/entity-groups/`: a pure draft, one read for names, one search function, one component with two layouts. A new route pair renders the page; the group page mounts the sheet. The shared search field gains one optional prop. The approved prototype (`src/development/prototypes/entities/group-editor.*`) is the reference for layout, copy, focus and phone behaviour; it stays in the repository.

**Tech stack:** TanStack Start (SSR) and file-based Router, TanStack Query, Zod, Lingui, Tailwind v4 + shadcn, Vitest, Playwright (`integration`, mocked API).

**Spec:** `docs/superpowers/specs/2026-12-22-group-editor-design.md`. Read it and the prototype with its rationale before any task.

## Global constraints

- Built only after the owner approves this plan in the session. Nothing is pushed: root pushes after the owner's word and a pre-push note.
- Shared files changed, and only these: `useEntitySearch.ts` and `EntitySearch/index.tsx` (Task 1), `public-institutions-head.tsx` (Task 4), `sentry-graphql-operations.ts` if a new operation name needs an entry. Root is told before each. Without the new prop the shared field asks, caches and renders exactly as today.
- `/entities/$cui` and its files do not change.
- `MAX_GROUP_MEMBERS = 100`, `MAX_GROUP_NAME_LENGTH = 80`, codes through `parseGroupCuis`, names through `cleanGroupName`.
- Every read passes the query's abort signal (the prototype drops it; do not copy that). No search text in logs or analytics beyond what the shared field already sends.
- Texts: Lingui macros, Romanian source. Never a full `lingui extract`: the two `messages.po` get only this plan's entries, `ro` and `en` filled, no duplicate msgid, then `yarn i18n:compile`. `routeTree.gen.ts` only through `yarn router:generate`.
- `docs/route-contracts.md`: the new route's eager file imports nothing from `entity-groups/api` or `components`.
- The repository is public: no 13-digit runs in committed files. Commit subjects at most 50 characters, no attribution trailers, `git commit --only` through the lock (8G, `RuntimeMaxSec=1800`).
- Reviews: independent Opus, effort high.

## Review focus

1. **Pasted text that is not a list** (one CUI, „Școala 12 Sector 3", „2024-2025"): an ordinary paste into the field. Task 1.
2. **More than 100 codes pasted, or an address with 150:** the first 100 stay, one line says how many did not fit, nothing is read for more than 100. Tasks 1 and 2.
3. **The main search is down or answers late:** the shared field's search is asked instead; an older answer never replaces a newer one. Task 1.
4. **A hand-edited draft address** (`?cuis=abc`, `?cuis=4267117` read as a number, `?name=2e3`): the page renders with what it can read, no 500. Task 2.
5. **Changing the group while a year, a report kind and excluded transfers are set:** all three survive „Arată grupul". Task 3.

---

### Task 1: The draft, the names and the search

**Files**
- Create: `src/features/entity-groups/lib/group-draft.ts` + `.test.ts`, `src/features/entity-groups/api/group-institution-search.ts` + `.test.ts`, `src/features/entity-groups/hooks/use-draft-members.ts`
- Modify: `src/features/entity-groups/api/group-queries.ts` (+ test), `src/components/entities/EntitySearch/useEntitySearch.ts` (+ test), `src/components/entities/EntitySearch/index.tsx`

**Interfaces**
- `group-draft.ts`, from the prototype's `group-editor.state.ts` without its `asked` lists: `DraftMember { cui; name: string | null; county: string | null }`, `GroupDraft { members; name; refused; overflow }`, `parsePastedCuis`, `createDraft`, `addPick`, `addCodes`, `removeMember`, `clearMembers`, `renameDraft`, `withoutCodes`, `memberCuis`, `sameGroup`.
- `GROUP_IDENTITY_QUERY` also asks `territory { name countyName }`; `GroupIdentity` gains `localityName: string | null` and `countyName: string | null` (absent or null → null).
- `useDraftMembers(draft): { rows; unknownCuis; retry }`: one `groupIdentityQueryOptions(memberCuis(draft))` read with `keepPreviousData`, so the group page finds its identity already read. A name known from a pick or an earlier read never blanks; a code counts as unknown only from an answer to the current list.
- `searchGroupInstitutions(term: string, limit: number, signal?: AbortSignal): Promise<EntitySearchNode[]>`: `searchEntitiesLive({ q, docTypes: ['organization'], limit })`, the hits' codes (`identifiers`, through `canonicalEntityCui`), then the public list for them; order of the main search, codes off the list dropped. When the main search throws or answers `degraded`: `searchEntities(term, limit)`. An abort is passed on, never answered with the fallback.
- `EntitySearchInput` and `useEntitySearch`: `source?: { readonly key: string; readonly search: (term: string, limit: number, signal?: AbortSignal) => Promise<EntitySearchNode[]> }`. Absent: the query key and the call are byte for byte today's. Present: `source.key` is added to the query key.

- [ ] Move the prototype's 30 state cases that still apply to `group-draft.test.ts`; add: 150 codes → 100 kept, `overflow` 50; „Școala 12 Sector 3" and „2024-2025" → `null`. Run: they fail (no module).
- [ ] Write `group-draft.ts`. Run: they pass.
- [ ] `group-institution-search.test.ts`: order kept; a code off the list dropped; main search throwing → the shared search asked once with the same term; `degraded: true` → the same; aborted → rejects, no fallback; no hits → `[]` and no list read. Fail, implement, pass.
- [ ] `useEntitySearch.test.tsx`: without `source`, `searchEntities` is called with `('Cluj', 8, undefined)` as today (the existing cases unchanged); with `source`, only `source.search` is called and the two never share a cached answer. Fail, implement, pass.
- [ ] `group-queries.test.ts`: identities with, without and with null `territory`. Fail, implement, pass.
- [ ] Commit: `feat(entities): group draft and search`.

### Task 2: The editor and the page `/entities/group`

**Files**
- Create: `src/features/entity-groups/components/group-editor.tsx` + `.test.tsx`, `components/new-group-page.tsx` + `.test.tsx`, `lib/new-group-search.ts` + `.test.ts`, `src/routes/entities.group.index.tsx`, `src/routes/entities.group.index.lazy.tsx`, `src/routes/-entities.group.index.test.tsx`
- Modify: `src/routeTree.gen.ts` (generated)

**Interfaces**
- `GroupEditor({ draft, members, onChange, layout: 'page' | 'sheet', children })`, as the prototype's, with `source` set to `{ key: 'group-institutions', search: searchGroupInstitutions }`.
- `newGroupSearchSchema`: `lazySchema(…, { dropUnreadableKeys: true })` with `lang`, `cuis` (text; a single code arrives as a number), `name` (text as written: the address parser keeps the key `name` since fix 4 of 22 Dec).
- The route: `validateSearch`, `head`, no loader and no read on the server. Head: „Grup nou de instituții — Transparenta.eu", `indexable: false`, its canonical `/entities/group` without the draft. Not in the sitemap.

- [ ] Tests, then code, for `newGroupSearchSchema` (Review focus 4) and the head (title, `noindex,follow`, canonical in both languages, no draft in it).
- [ ] Editor tests, through the rendered component: pick adds, empties the field and keeps the focus; „În grup" on a member and no second add; a pasted list; the unknown code named; remove moves the focus to the next ✕, then to the field; „Golește"; the reason beside the action at 0 and 1; the live region's words; at 100 nothing more is added and one line says so.
- [ ] Page tests: the draft from the address; each change written with `replace`; a typed name written after a pause and at once on blur; the action's address is `/entities/group/<sorted CUIs>` with `name` and `lang` only; 150 codes in the address read as 100.
- [ ] `yarn router:generate`; `/entities/group/<CUIs>`, `/entities/<CUI>` and `/entities` still match their own routes (route test).
- [ ] Commit: `feat(entities): page to create a group`.

### Task 3: „Modifică grupul" on the group page

**Files**
- Create: `src/features/entity-groups/components/edit-group-sheet.tsx` + `.test.tsx`
- Modify: `components/group-page.tsx`, `components/group-members.tsx` (+ tests)

**Interfaces**
- `GroupMembers` gains `headerAction?: ReactNode`, at the end of the heading's row.
- `EditGroupSheet({ open, onOpenChange, members, name, onApply })`, mounted in `GroupPage` above the part keyed by the CUIs, so a change of members does not unmount it.
- Applying navigates to `/entities/group/$cuis` with the new codes, a new step in the history, and every search key kept except `name`, which takes the draft's.

- [ ] Tests, then code: „Arată grupul" is off while nothing changed or under two; cancel, Escape and a click outside leave the address alone; Escape with results open closes only the results; apply keeps `year`, `report_type`, `transferFilter`, `lang` (Review focus 5); a new opening starts from the group on the page; the focus returns to „Modifică grupul", also after the members changed.
- [ ] Commit: `feat(entities): change a group on its page`.

### Task 4: The link on `/public-institutions`, and the texts

**Files**
- Modify: `src/features/public-institutions/components/public-institutions-head.tsx`, a test beside it, `src/locales/{ro,en}/messages.po`, `docs/design/entities/features/public-institutions.md`

- [ ] Measure first, in the browser at 360 px: the row with a text-only „Creează un grup" / „Create a group" and `gap-x-3 sm:gap-x-5`. It must stay on one line in both languages with no filter on. If it does not, stop: the controller asks the owner.
- [ ] Test: the link goes to `/entities/group` and keeps only the language. Then the link, after „Întrebări", with the row's `LINK` class.
- [ ] The two catalogues, for all four tasks; `catalogs.test.ts` passes; `?lang=en` read on the page, the sheet and the link.
- [ ] Commits: `feat(entities): link to create a group`, `chore(i18n): group editor texts`.

### Task 5: The whole flow, and the checks

**Files**
- Create: `tests/integration/group-editor.spec.ts`; modify the spec's status line and the prototype's rationale („Implemented at …").

- [ ] Integration, mocked API, twice, no `[api-guard]` line: open `/entities/group` from the link; search and add one, paste two, remove one, reload, open the group; „Modifică grupul", cancel, change, apply, Back. `entity-group.spec.ts` stays green unchanged.
- [ ] Browser on the preview, 1280 and 360 px, both languages: the prototype's list of checks, plus a group of 100, and the three searches of the spec.
- [ ] Whole-branch review by two independent Opus reviewers (one: address, reads, SSR and shared field; one: the reader's flow, accessibility, phone, texts). One fix wave.
- [ ] Under the lock: `yarn run check`, the full unit suite, CI's build step and `build:validate`, the integration specs of the group, the institution page and `/public-institutions`.
- [ ] Pre-push note to root, after the owner's word.
