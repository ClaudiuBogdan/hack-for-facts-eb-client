# Act page: the served notices (short design)

**Owner, 8 December 2026 (question dialog):** "Yes, design it": a short design with a picture of the warning on
an act page, shown before any code. **Status: design only; nothing is built until the owner approves it.**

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
2. **Where.** Only with the default text (an explicitly chosen older version already says „Afișezi o versiune
   anume"). `newer_version_not_served`: inside the consolidation box when it is shown; otherwise, and for every
   other kind, a warning in `ActDefaultNotices`' style, after the existing ones. A list: each notice once.
3. **Words** (Romanian source; English by hand):
   - label and count: „Portalul listează și 4 versiuni mai noi, ultima: Consolidarea din 08.08.2026. Nu sunt încă
     disponibile aici." (plural forms; one: „Portalul listează și o versiune mai nouă: … Nu este încă disponibilă
     aici.")
   - label, no count: „Portalul listează și o versiune mai nouă: Consolidarea din 08.08.2026. …"
   - no label: „Portalul listează și o versiune mai nouă, din 8 august 2026. …" (from `newestListedDate`).
   - `text_may_differ`: „Textul de aici poate diferi de cel de pe Portalul Legislativ."
   - `annex_not_served`: „Unele anexe ale actului nu sunt afișate aici."
   - unknown kind: „Textul de aici poate să nu fie complet sau la zi."
   - the link, in the fallback form: „Verifică pe Portalul Legislativ (legislatie.just.ro)", only when
     `portalAddress(portalUrl)` accepts the address (the official Portal, nothing else).
4. **Agents.** The act's Markdown for agents and the WebMCP act tool carry the same sentence, so a machine reader
   is told too (to agree with the SEO session, which owns those rules).
5. **Tests.** The three label/count shapes, each kind, an unknown kind, a non-Portal `portalUrl` (no link), no
   notice on a chosen older version, the fallback when the box is absent, and both existing warnings unchanged.

## Left to the builder

The component's name and file; whether the sentence is one `plural` message or two.

## Open, for the owner later

Whether the hub's codes list and the search results should mark such acts.
