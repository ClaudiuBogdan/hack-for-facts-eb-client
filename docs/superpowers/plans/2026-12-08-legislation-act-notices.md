# Act page notices: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:test-driven-development. One commit per task.

**Goal:** the act page shows `LegalAct.notices` (the Portal lists a newer version than we serve), form B.

**Architecture:** the notices are read with the act (schema, live query, fixture); a pure lib builds each
notice's sentence; the box about the text shown renders them: inside the consolidation box, or as a warning
under the version selector. The WebMCP act tool lists them.

**Tech stack:** TanStack Start (SSR), GraphQL through `graphqlQuery`, Zod, Lingui, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-08-legislation-act-notices-design.md` (binding; the words are there).

## Global constraints

- The label (`newestListedLabel`) is printed as it is, never parsed. The count is said only when set.
- A link only when `portalAddress(portalUrl)` accepts it; worded „Verifică pe Portalul Legislativ (legislatie.just.ro)".
- Every string through `t` / `plural` / `<Trans>` at render; Romanian source. Do NOT touch `src/locales/**`.
- The existing warnings (`ActDefaultNotices`, the consolidation box's own lines) keep their words and tests.
- Nothing inside `#reader-content` (the law's text) changes.
- No `any`, named exports, `readonly` props, Tailwind only; classes as the neighbours' (`ACT_LINK`, the box's).
- Git: `git add` new files, `git commit --only <paths> -F <file>`; subject ≤ 50 characters; no AI trailers;
  never amend, rebase, reset, stash or push. Heavy runs and commits under the heavy lock wrapper.

## Review focus

1. A notice with a `portalUrl` outside legislatie.just.ro: the sentence shows, no link.
2. A notice entry with a missing or non-string `kind`, or a list that is `null`: dropped, the page renders.
3. `newerVersions` 0 or negative, or absent: no count is printed.
4. A chosen version (`?doc=`): the act-level sentence, never the count sentence.
5. Two notices of the same kind: each rendered once, in the order served.

---

### Task 1: Read the notices

**Files:** `src/schemas/legal.ts`, `src/features/legal/api/legal-act-api.live.ts` (+ its test),
`src/features/legal/mocks/fixtures/legal-act-detail.ts` and any fixture builder that constructs a `LegalActDetail`.

**Produces:**
- `legalActNoticeSchema` / `type LegalActNotice = { kind: string; portalUrl: string | null; pageId: string | null;
  documentId: string | null; newestListedDate: string | null; newestListedLabel: string | null;
  newerVersions: number | null }`.
- `LegalActDetail.notices: readonly LegalActNotice[]` (always an array).
- The live query asks `notices { kind portalUrl pageId documentId newestListedDate newestListedLabel newerVersions }`;
  the mapper keeps entries with a non-empty string `kind`, blanks to null, `newerVersions` kept only as a
  positive integer.

- [ ] Tests first (mapper: full notice; missing optional fields; malformed entry dropped; `null` list → `[]`;
  the query text contains the field) → fail → implement → pass → commit `feat(legal): Read the act's notices`.

### Task 2: The sentences

**Files:** create `src/features/legal/lib/act-notices.ts` + `act-notices.test.ts`.

**Produces:**
- `NOTICE_KINDS` and `noticeSentence({ notice, chosenVersion, formatDate }): string` with the spec's words for
  every shape (default with label and count / label only / date and count / date only; chosen version with
  label / date; `text_may_differ`; `annex_not_served`; unknown kind). A `newer_version_not_served` notice with
  neither label nor date uses the unknown-kind sentence.
- `splitNotices({ notices, consolidationBoxShown }): { inBox: LegalActNotice | null; warnings: readonly LegalActNotice[] }`:
  the first `newer_version_not_served` goes in the box when the box is shown; everything else is a warning.
- `noticePortal(notice): string | null` (`portalAddress`).

- [ ] Tests first (each shape's exact Romanian sentence with Lingui activated as the feature's other lib tests
  do; the Review-focus cases 1, 3, 4, 5) → fail → implement → pass → commit `feat(legal): Word the act's notices`.

### Task 3: Show them

**Files:** `src/features/legal/components/act-consolidation-banner.tsx` (+ test), create
`src/features/legal/components/act-served-notices.tsx` (+ test), `src/features/legal/components/reader/act-text-about.tsx`,
`src/features/legal/components/reader/legal-reader-page.tsx` (pass `chosenVersion`: true when the text shown
is not the page's default reading), `src/features/legal/agent/legislation-webmcp-tools.ts` (+ test).

- `ActConsolidationBanner` gains `readonly newer?: string | null`: rendered after the Portal's note line as
  `<p className="mt-1 font-medium text-foreground">`; nothing when absent.
- `ActServedNotices({ notices, chosenVersion })`: one `role="note"` block per warning, the consolidation box's
  rule and type (`border-l-2 border-status-partial-fg pl-4 text-sm leading-6`), the sentence in
  `font-medium text-foreground`, then the Portal link (`ACT_LINK`, `ArrowUpRight`, new tab, `rel="noopener noreferrer"`).
- `ActTextAbout` renders the box, then `ActServedNotices`, then the warnings; nothing extra when there are none.
- WebMCP: the act output gains `notices: [{ kind, portalUrl, newestListedDate, newestListedLabel, newerVersions }]`
  (`portalUrl` through `portalAddress`), beside `newerFormsWithoutText`; update the tool's description text only
  if it lists fields.

- [ ] Tests first (box sentence present with a consolidation shown and a notice; warning form when the box is
  absent; a chosen version's sentence; no notice → markup unchanged; non-Portal address → no link; the WebMCP
  output) → fail → implement → the feature's suite green → commit `feat(legal): Show notices on the act page`.

### Task 4: Report

New and changed messages (Romanian source + proposed English), tests changed and why, deviations, totals.
