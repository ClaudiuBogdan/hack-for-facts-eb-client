# Act page: the served notices (short design)

**Owner, 8 December 2026 (question dialog):** "Yes, design it": a short design with a picture of the warning on
an act page, shown before any code. **Decision, 8 December 2026 (question dialog, after the picture):** "B: in
the version box". Plan: `docs/superpowers/plans/2026-12-08-legislation-act-notices.md`.

## Why

The API now flags acts where the Portal lists a newer version than the newest one we serve
(`LegalAct.notices`, kind `newer_version_not_served`; 725 acts on dev, legislation session, 8 December). The act
page does not read the field. Codul fiscal (act 66150) shows its text of 8 May 2026 as the default with no word
that the Portal lists „Consolidarea din 08.08.2026" and three more; Codul de procedură penală (25374) likewise.
The existing warning („cea mai recentă versiune nu are încă text") does not cover them: the server emits the
notice only when `newerNotAvailable` is 0, that is, when our own list does not know the newer versions at all.

## The contract (legislation session, checked on dev 8 December)

`notices: [{ kind, portalUrl, pageId, documentId, newestListedDate, newestListedLabel, newerVersions }]`

- Three kinds exist: `newer_version_not_served` (the only one emitted today), `text_may_differ`,
  `annex_not_served`. The last two carry no date, label or count.
- `newestListedLabel` is the Portal's own wording („Consolidarea din 08.08.2026", „Republicarea din …"); present
  on all 725 today but optional. `newerVersions` is optional. Only `newestListedDate` is sure for the first kind.
- `portalUrl` is the act's own Portal page (one we hold text for), not the newer version's page.

## Goals, non-goals

- A reader of the default text learns, where the version is named, that the Portal lists a newer one, and gets
  the Portal link to check.
- Every notice the server sends is shown; a kind the page does not know is still shown, generically.
- Non-goals: no change to which text is the default; no badge on the hub's codes or in search results (a later
  question); no new API.
- Anti-goals: a notice that reads as "this text is wrong"; a link worded as if it opened the newer version; a
  date or count parsed out of the label.

## Approaches (picture: A and B beside today's page, desktop and phone)

- **A. Its own warning under the version box**, in the page's warning style (amber rule, full-weight sentence,
  its own Portal link). Uniform for every kind; one more block on a page that already has three.
- **B. One sentence inside the box that names the version shown** (chosen as the recommendation). The box
  already says „Portalul Legislativ indică «Consolidarea din 08.05.2026»" and links the Portal; the new sentence
  follows it in full weight. Most compact, and the fact sits beside the version it qualifies. When that box is
  not on the page (the text shown is not a consolidation) and for the other kinds, the notice falls back to A's
  form.
- **C. A quiet grey line above the text.** Rejected: too easy to miss for the main codes.

## Design (B, with A's form as the fallback)

1. **Read** `notices` with the act (schema, live query, mock fixture). An absent or empty list renders nothing.
2. **Where.** In the box about the text shown (`ActTextAbout`). `newer_version_not_served`: one sentence inside
   the consolidation box when that box is shown; otherwise, and for every other kind, a warning in the page's
   warning style in the same place (under the version selector), as picture A. A list: each notice once.
3. **Which text is shown** (the notice is about the ACT: the Portal lists versions newer than our newest
   readable one; legislation session, 8 December):
   - the default text: the approved sentence;
   - a version the reader chose (`?doc=`): a shorter sentence that stays true there, with no count (my call, on
     the legislation session's advice; cost if wrong: one sentence to remove).
4. **Words** (Romanian source; English by hand):
   - default, label and count: „Portalul listează și 4 versiuni mai noi, ultima: Consolidarea din 08.08.2026. Nu
     sunt încă disponibile aici." (plural; one: „Portalul listează și o versiune mai nouă: Consolidarea din
     08.08.2026. Nu este încă disponibilă aici.")
   - default, label without count: the „one" wording.
   - default, no label: „Portalul listează și o versiune mai nouă, din 8 august 2026. Nu este încă disponibilă
     aici." (from `newestListedDate`; with a count above one: „Portalul listează și 4 versiuni mai noi, ultima
     din 8 august 2026. Nu sunt încă disponibile aici.")
   - a chosen version: „Nici cea mai nouă versiune de aici nu este ultima de pe Portal: acolo este listată
     Consolidarea din 08.08.2026." (no label: „… acolo este listată o versiune din 8 august 2026.")
   - `text_may_differ`: „Textul de aici poate diferi de cel de pe Portalul Legislativ."
   - `annex_not_served`: „Unele anexe ale actului nu sunt afișate aici."
   - unknown kind: „Textul de aici poate să nu fie complet sau la zi."
   - the link, in the warning form only: „Verifică pe Portalul Legislativ (legislatie.just.ro)", only when
     `portalAddress(portalUrl)` accepts the address (the official Portal, nothing else). Inside the consolidation
     box no link is added: the box has its Portal link.
   - The count is never worded as more exact than „N versiuni mai noi" (it is a snapshot of the last load).
5. **Agents.** The act's Markdown is made from the page, so it carries the sentence. The WebMCP act tool gains a
   `notices` list (kind, the Portal address, the newest listed date and label, the count).
6. **Tests.** The label/count shapes, each kind, an unknown kind, a non-Portal `portalUrl` (no link), a chosen
   version, the fallback when the box is absent, a malformed notice dropped, and both existing warnings unchanged.

## As built (after the reviews, 9 December 2026)

- **No count, no "one".** When the API gives no count the sentence is count-free: „Portalul listează și versiuni
  mai noi, ultima: {label}. Nu sunt încă disponibile aici." (or „… ultima din {date}. …"). This replaces the
  "label without count: the «one» wording" line above (legislation session: a missing count is not a count of one).
- **The Portal address is guarded once, in the mapper**: the official host, https, the default port, no
  credentials, no API-like path; a rejected address is stored as null and never reaches the page's data.
- **The count** is kept only as a safe positive integer, so a bad value cannot fail the act's parse.
- **Which sentence** follows the edition actually shown (`shownId !== canonicalId`).
- **Before the text loads**, and in the server's HTML, the notice shows in its warning form with the Portal
  link: the consolidation box appears only once the text render succeeds. It moves into the box when the text
  arrives.
- **WebMCP:** the notices are in `get_legal_act` only. The agents guide says so.
- **Not built:** notices for an act with no version to show (none is emitted today).

## Release gate

The act query asks for `notices`. The API of an environment must serve `LegalAct.notices` before this client
reaches it, or every act page fails there. On dev it is served (8 December). Before prod: confirmed through the
legislation session and root.

## Left to the builder

The component's name and file; whether the sentence is one `plural` message or two.

## Open, for the owner later

Whether the hub's codes list and the search results should mark such acts.
