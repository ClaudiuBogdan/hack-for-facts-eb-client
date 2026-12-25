# Legislation hub: the codes and basic laws (short design)

## Intent

The owner wants the main codes and basic laws on the legislation main page (`/legislation`), where a reader looks
first for the Constitution, the Civil Code, the Penal Code and the rest. It goes live with legislation today
(owner, 29 November 2026: legislation stays public at launch; the codes block is today's only legislation scope).

## Decided (owner, question dialogs, 28–29 November 2026)

- **What goes in: 16 acts.**
  - **The 11 codes:** Constituția, Codul civil, Codul de procedură civilă, Codul penal, Codul de procedură
    penală, Codul fiscal, Codul de procedură fiscală, Codul administrativ, Codul muncii, Codul vamal and Codul
    silvic (Legea 331/2024).
  - **The laws people call codes:** Legea 85/2014 (insolvență), OUG 195/2002 (circulația rutieră), Legea
    198/2023 and Legea 199/2023 (învățământ), Legea 554/2004 (contencios administrativ).
- **Build now.** This reverses 28 November's "wait for the texts": a code whose current text we don't have says
  so on the page.
- **Where: layout A.** It is its own band, the first one, right under the key figures. The owner chose it from a
  picture of three: own band, names in the head, a card at the foot.
- **Show more.** All 16 are in the band; the most relevant show first and the rest open with „Arată toate”.
- **Both widths.** The band must look good on a desktop and on a phone.
- **Prototype first.** A `/development` prototype is reviewed on the :3012 preview, then promoted.

## Constraints

Root, 29 November 2026:
- No code may link to a wrong or empty act page. A code without a current text says so and links nowhere (or
  to the Portal).
- legislation-prod checks the 16 act ids before the pre-push note.

Repo rules:
- `features/legal` only, with no shared component, `package.json` or shared-lib change.
- New strings go only in `messages.po`, ro and en filled by hand.
- Act-naming reads happen in the browser, as the hub's other act bands do, because the page is publicly cached.
  (Until 24 December 2026: no shared cache stores the page any more, and the server fills this band's reads;
  see „Reads” in `docs/design/legal/main-page.md`.)

## Approaches

| | Approach | Trade-off |
|---|---|---|
| **A** | **Own band under the figures (chosen)** | Seen early and has room for each text's state. Costs one band's height, kept short by „Arată toate”. |
| B | Short names in the head under the search | Seen first, but no room for the state: a missing text could only be greyed out. |
| C | One card among „De aici poți începe” | Out of sight; needs a list elsewhere. |

## Design (the builder's calls are marked)

- **The list is curated in the client.** It holds the 16 act ids, a short everyday name for each and its
  citation line.
  - The order is my call:
    1. the six shown first: Constituția, Codul civil, Codul penal, Codul fiscal, Codul muncii, Codul
       administrativ;
    2. then the other codes;
    3. then the five laws.
  - Ranking by citations was ruled out, because the Constitution's citations are not linked (0 today).
  - The Constitution's citation line is written by hand ("1991, revizuită în 2003"), because it is served as
    „Doc nr. 47355”.
- **One request in the browser.** One aliased `legalAct(actId:)` query for all 16, asking only what the state
  needs: `canonicalDocumentId`, `newerNotAvailable` and `canonical { versionDate }`.
- **Text state, worked out live from what the server serves.** When the server fills a text, the band follows
  with no client change.
  - **Current:** a canonical text exists and `newerNotAvailable` is 0. The name links to
    `/legislation/acts/$actId`, and the row says the form's date.
  - **Old only:** a newer version exists that we do not hold. No link; the row says the current text isn't here
    yet.
  - **None:** no canonical text and no newer version known. No link; the row says the text isn't here yet.
  - **The act read failed or the act is missing:** no link, no claim about the text.
  - **Changed 13 December 2026 (owner, "Link all 16").** When the latest form has no text and the server names
    an older one that has (`defaultBasis: latest_not_available`, `latestAvailableDocumentId`), the name links to
    the act page too, and the row says that form's date (read in a second, small request) and „nu este versiunea
    curentă", as the page does. A code with no readable text stays unlinked. The sentence counts the links.
- **The band's sentence** counts the current ones ("8 of 16 have their current text here").
- **Show more.** Six rows show first; „Arată toate cele 16” opens the rest in place.
  - The state is component state, not in the address (my call: it is a view toggle, not a shareable filter).
- **Layout.**
  - Desktop: two columns of rows, as the hub's other lists are drawn.
  - Phone: one column, with each row's state under the name rather than beside it.
  - Rows are compact and divided by borders, not cards.
- **Left to the builder:** exact wording of the state notes, row spacing, the ⓘ text.
