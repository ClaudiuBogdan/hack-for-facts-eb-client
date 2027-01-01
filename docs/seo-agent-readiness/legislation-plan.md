# Legislation: SEO and share images (analysis and plan, 4 Dec 2026)

**Request.** The owner, 4 Dec 2026, in client-seo-ssr: "work on the legislation seo, image generation, ideally also
using the ai generate short text or the description from the law. Do an analysis first, test different layout, work
also on the seo side and let me know at the end when is ready for me to review."

**Status.** Built on branch `feat/legislation-seo-20261204` for the owner's review. Nothing is pushed before the
review ([[owner-approves-each-implementation]]). Root, client-legislation (owner of the /legislation pages) and
legislation-prod (the server's legal module) know about the work.

## 1. What production serves today (measured 4 Dec on transparenta.eu)

| Page | Finding |
|---|---|
| `/legislation/acts/$actId` | `<title>` is the citation ("Legea nr. 286/2009 — Transparenta.eu"). |
| | The meta description is the AI `plainLanguageSummary` cut at 180 characters mid-word. Every act gets it, including individual acts (appointments, decorations, pardons). |
| | `og:title`, `og:description` and `twitter:*` are the site's generic English ones ("Transparenta.eu - Romania Public Finance Data"). A shared law link shows nothing of the law. |
| | The share image is the generic one. |
| | No canonical, no hreflang, no robots meta, no JSON-LD of the act. |
| | A missing act (`/legislation/acts/999999999`) and a malformed id (`/legislation/acts/abc`) answer 200. |
| | The act's text is not in the server's HTML: the reader loads it in the browser. Search engines that run JavaScript see it; retrieval agents see only the summary. |
| `/legislation`, `/search`, `/changes`, `/analytics` | Each page has its own title and description, but the generic English `og:*`, no canonical and no hreflang. `/legislation/search?q=…` is indexable, with no canonical. |

## 2. What the data offers (dev API, 240 acts sampled across the six analytics groups)

- **The AI summary** (`summary.description`, one or two formal sentences, 276 characters at the median, 351 at p90,
  never 160 or fewer; `plainLanguageSummary`, 400–800 characters). It is bridged from the previous corpus, so it exists
  for older acts: **120/120 acts before 2025 have it, 0/120 acts from 2025–2026 have it.** The page shows both texts
  under „Pe scurt", with the line "generate de AI din textul actului — … nu textul legii".
- **The act's own subject** („privind Codul penal"): the text's masthead (`subtitlu_act` block). The page lifts it into
  its head once the text loads in the browser. It is in **no API field**: `canonical.title` is the Portal's index line
  ("LEGE 286 17/07/2009") and `den` has no subject.
  - Present on 119/120 acts from 2025–2026, and on 31/112 older acts (the older texts lack the block).
  - Length: 158 characters at the median, 434 at p90, 1,339 at most.
  - Reading it costs a render read: one ~3 KB chunk for a chunked text, else the whole document (8–150 KB at the
    median, up to 458 KB), about 100 ms.
- **Status** is null on all 120 acts from 2025–2026 (not bridged yet) and known on the older ones.
- **Facts the page's head states:** type, issuer, „În vigoare din", „Publicat în Monitorul Oficial nr. … din …" (a
  sure gazette match, else the Portal's masthead line). Citations received (`inDegree`) exist for older acts.
- **The act detail read** takes 0.15–0.28 s on the dev API.

So the two texts the owner named cover different halves of the corpus: **new acts have only the law's own subject,
older acts mostly only the AI summary.** A card must work with either, both or neither.

## 3. Privacy: which acts may carry more text

personal-data's review of 1 Dec (approved by the owner with the child-sitemap design, "Approve as reviewed"):
- GO for normative and general acts.
- Kept out: individual acts (39,925), court decisions (25,999), acts with the "about persons" warning, acts whose text
  needed the CNP placeholder.
- G4: noindex on the pages kept out.

**Measured on the sample:** 16 of 40 individual acts name a person in their subject („… domnului …"); 2 of 40 in their
AI description.

**The API serves no signal for any of this** (legislation-prod, 4 Dec):
- the act's group and kind exist only in the analytics layer (`insight_act`), never on `LegalAct`;
- the "about persons" warning does not exist in the API;
- nothing records which acts needed the CNP placeholder (the API masks on the fly).

Until a signal exists, this branch adds **nothing an individual act could leak**: no subject, no AI text, in any new
surface. The switch is one constant, `LEGAL_ACT_TEXT_OPEN` (`src/features/legal/seo/legal-act-seo.ts`).

## 4. What this branch builds

### 4.1 The act page's head (`buildLegalActRouteHead`)

- **Status (C1):** an id that is not a positive integer of at most ten digits is a 404 before any read; a
  zero-padded spelling is a 301 to the id. The API's `legalAct: null` is a 404. A failed or thrown read, and an
  answer without the `legalAct` field, stay an error, never a 404.
- **Title:** the citation, as today ("Legea nr. 286/2009 — Transparenta.eu"). An act with no number carries words of
  the act in its citation („REGULAMENT privind …"), which can name a person: while act texts are closed, the head
  and the image name it by type and year („Regulament din 2019"). The page's own h1 is unchanged.
- **Description:** a factual sentence from what the head prints: the citation, the type and issuer, the status, „în
  vigoare din", the gazette issue; at most 160 characters, shortened by dropping parts, never cut mid-word.
  - A served subject comes before the facts. On the Romanian page one that leaves no room for them stands alone, cut at
    a word; an act that applies no longer keeps its status beside it (23 December 2026).
  - Today's AI text leaves the description, because it is the same text on every act, individual ones included.
  - With `LEGAL_ACT_TEXT_OPEN`, the AI `description` comes back, clamped at a word.
- **Canonical, hreflang ro/en/x-default, `og:*` and `twitter:*` of the page, `og:locale`.**
- **Variants (D1):** `?doc=` (another form's text), `?nod=` (a jump into the text) and `?de=` (the changes recorded
  since a day) are `noindex,follow` with no
  canonical. The bare act URL is the indexed page.
- **JSON-LD** (indexed pages only): a `WebPage` with a breadcrumb (Acasă › Legislație › the act), `about` the act;
  and a schema.org `Legislation`:
  - `name` (the citation), `legislationType` (the page's type label), `legislationJurisdiction` România,
    `legislationPassedBy` (the issuer, when the page names one), `datePublished` (the gazette issue's day), the
    `legislationLegalForce` mapped from the status (in force / partly in force / not in force; nothing when the
    status is unknown or „suspendat"; while `LEGAL_CHANGES_KNOWN_UNTIL` holds a date, only not in force is stated,
    22 December 2026), `inLanguage` ro, `sameAs` the Portal's page when the head links it.
  - `legislationPassedBy` only for one named issuer: never „Mai mulți emitenți" or „Act internațional".
  - No `legislationDateVersion`: the page dates its default text by the Portal's label, which can differ from the
    form's date.
  - No AI text in it.
  - Google shows no rich result for `Legislation`; the node is for search engines' understanding and for agents.
- **Share image** in `og:image` / `twitter:image`, with `lang=en` only when the page's URL has it.

### 4.2 The act's share image (`/legislation/acts/$actId/share-image.png`)

- On the share-image engine (worker pool, deadline, single flight, static fallback). Template `legal-act`, the
  approved split v2 look.
- The id is checked before anything else; anything else gets the static image with no read.
- Data: the page's own act read. Cached a day at the edge and in memory, like the entity image.
- **What it shows today:** status (the page's mark and word; while `LEGAL_CHANGES_KNOWN_UNTIL` holds a date, only an
  end: repealed or out of force, 22 December 2026), the type and issuer, the citation (or type and year,
  as in the head), and the head's facts (Monitorul Oficial issue and day, the entry into force). The citations received,
  as the page validates them, become the card's figure when there are some.
- **With the text switch on:** the subject and/or the AI description, in the layout the owner picks (below).

### 4.3 The section pages' heads

`/legislation`, `/legislation/search`, `/legislation/changes`, `/legislation/analytics` move to `buildRouteHead`:
their own `og:*`, a canonical, hreflang. Any of a page's own keys present is a view, `noindex,follow` (D1): the
hub's ranking, a search term or filter, a changes window or tab, an analytics question (even at its defaults).

## 5. The layouts (round 4, real data)

Contact sheets: `agent-sessions/client-legislation-seo-20261204/sheet-layouts.png` and `sheet-fallbacks.png`
(every render in `design/round4/`). The first column of each is the card that ships today, with no act text.

| | Layout | Text it leads with | Falls back to |
|---|---|---|---|
| A | Titlul actului | the subject, large | the AI summary, then the citation alone |
| B | Rezumatul AI | the AI description (4 lines) with its AI line | the subject |
| C | Subiect + rezumat AI | the subject (2 lines) then the AI description (3 lines) with its AI line | A |
| D | Subiect + citări | the subject, then citations received as the big figure | A |

Every layout keeps the facts row. The AI text always carries the page's own disclosure ("Rezumat generat de AI din
textul actului, nu textul legii"). In English the law's words stay Romanian, and the AI line says so.

**Recommendation: C.** It uses both texts the owner named. It degrades to the law's own words on new acts (no AI text),
and to the AI summary on older acts (no subject).

## 6. For the owner to decide

1. **Layout:** A, B, C or D (recommended: C).
2. **Server items** (legislation-prod; each needs the owner's approval of that change):
   - (a) the act's group/kind/weak plus a server-computed `indexing: OPEN | CLOSED` on `LegalAct` (about half a day);
   - (b) `canonical.subject`, the masthead subject, CNP-masked (about half a day);
   - (c) how to know which acts needed the CNP placeholder: a stored per-act set built at load (migration) or a scan
     (1–2 days).
   With (a) and (b): open acts get the subject in the title, the AI description back, and the full card; closed acts
   get G4's noindex and the static image.
3. **Until (a) exists:** the factual description (built here, closes today's AI-text exposure on individual acts), or
   keep today's AI description on every act (one constant). personal-data's position: the factual description.
4. **Titles of acts with no number, until (a) exists:** on production about 26,300 of 225,484 acts (12%; mostly norms,
   regulations, reports, methodologies) have a citation with no „nr.", which carries the act's words. Their head and
   image name them by type and year („Normă din 2019") instead of today's citation. With (a), open acts get the
   citation back.

## 7. Not in this branch

- **The acts child sitemap** (rollout step 2). It needs the server's list under P1 (the signals above) and G5, then
  G1/G3 and personal-data's GO.
- **The act's markdown twin** (C8). The natural one carries the act's text; a design of its own.
- **The text in the server's HTML** (C6). It means server-rendering the reader's first part; a change for
  client-legislation, with a TTFB cost to measure.
- **Constitution** (`47355`): its citation reads „Doc nr. 47355" until LEG-PDYY is fixed on the server.

## 8. Review (Codex `gpt-6.2-astra`, max effort, read-only, 4 Dec 2026)

Round 1 on f53faaa1c; one fix pass in acaf32b99, each fix with a test that failed first. Fixed: the citation that
carries an act's words (Critical); ids past ten digits; an answer without the field read as a 404; the hub's and
analytics' variants; `legislationDateVersion`; `legislationPassedBy` for no single issuer; the card's citation count;
zero-padded ids (301); a repeated `lang` on images.

Rulings (not fixed here, for the owner's list):
- **No SSR deadline on the act page** (C1's 503 on a stalled read): the loader awaited the read before this branch
  too. Adding the entity pages' deadline changes how the reader starts in the browser, which is client-legislation's
  code. Follow-up.
- **Section canonicals and an unset `VITE_SITE_URL`:** the section heads use `getSiteUrl()`, like the other hubs.
  Production sets it; the fallback is the site-wide follow-up already listed.
- **A typo sub-path (`/legislation/acts/72159/typo`)** answers 404 with the act's page and head. Production does the
  same today for entity and company pages (the router's fuzzy not-found). The 404 keeps it out of indexes; a
  site-wide follow-up.
- **Mock mode** draws fixture acts under „Portalul legislativ": development only.
- **Image size:** layout C on an act with a long subject and an AI text weighs 102 KB, over the 100 KB aim (WhatsApp
  takes about 300 KB).

## 9. personal-data (4 Dec 2026)

GO on privacy at 0049cb7e6 (their notes: `inv/legislation-seo-privacy-review-20261204.md`). On production:
- 186,931 of 225,484 citations pass the numbered test, every prefix an act-type word;
- 0 of the issuer slugs without an institution word read as a person's name.

They then cleared one widening, built in ff7991bc3: a citation may end in the date it was given („RAPORT nr. 16192
din 3 noiembrie 2026"), giving the citation back to about 12,000 acts (199,195 pass in all; personal-data confirmed the
commit, including the 293 acts its case-insensitive match adds). Parenthetical and free tails are not cleared.

Conditions:
1. `LEGAL_ACT_TEXT_OPEN` stays false. Any per-act opening test (on legislation-prod's (a) and (c)) goes to
   personal-data first (G6).
2. Taking the issuer from `issuer_raw`, or widening the citation test again, needs a new review.
3. The acts child sitemap waits for P1, G4 and G5.
4. After the dev push: a G1 check of about 30 rendered individual acts and court decisions (title, description,
   JSON-LD, og, image).

## 10. The owner's decisions (4 Dec 2026, question tool, after the review package)

1. Layout: **"C · Subject + AI (Recommended)"** at first; the owner then chose **layout A** from the contact sheet
   (later the same day, with a picture: "For the image, I want you to use this design option"). Asked what A shows for
   an act with no subject, the owner chose **"1 · AI summary in its place"**. `LEGAL_ACT_DEFAULT_LAYOUT = 'subject'`.
2. Description until the signal: **"Factual sentence (Recommended)"**, as built.
3. Unnumbered citations until the signal: **"Type and year (Recommended)"**, as built.
4. Server work: **"(a) + (b) now (Recommended)"**: legislation-prod builds the per-act category and indexing flag (a)
   and the subject field (b). (c) is not approved. Once (a) and (b) are on dev, the per-act opening test that
   replaces `LEGAL_ACT_TEXT_OPEN` goes to personal-data first (condition 1), then to the owner.

## 11. Agents (owner, 4 Dec 2026, follow-up branch `feat/legislation-agents-20261204`)

The owner's request: "include in the legislation the optimization for the agents, like the markdown, the information
with the LLM text to how to use the site and so on."

- **Act markdown:** asked whether to ship it now with facts only, the owner chose **"Wait and do it all at once"**: the
  act's markdown comes with its text, once the texts open. personal-data cleared its field list (G6, 4 Dec): every act
  named through `publicCitation` (related acts too), edition kinds in the page's vocabulary, the HTML's robots, an
  allowlist test on a numbered decree and a court decision. The text and the subject follow condition 1; the subject
  only from the server's `canonical.subject` (null unless `indexing` is OPEN), never re-derived from the render.
- **Built now:** `/ai/legislation-search-parameters.json` (the finder's parameters from its schema, each filter's
  values from the page's own lists); the legislation sections of `llms.txt` and `api-guide.md` (pages, parameters,
  what statuses, editions and summaries mean, the no-CNP rule, the WebMCP tools). personal-data reads the text before
  the push.
- **Not built:** markdown for search results. The search route has no loader data, `prepare` cannot see the query
  without changing the shared registry, and every request would become a server-side search (crawl load, the
  pagination rule). A design of its own, for the owner and root.

**When the texts open** (server items (a) and (b), built by legislation-prod as b6b0d8b6, not on dev yet):
- `indexing` OPEN on 136,310 of 227,202 public acts on production; 54,263 of them get a subject (78,704 write it as
  plain lines the approved rule does not read; reading those is a new rule for the owner).
- So on most open acts layout A falls back to the AI summary. personal-data's position (4 Dec): the AI summary, like
  the text, waits for (c), which the owner has not approved. Until (c) or a new decision, an open act with no subject
  draws the textless card.
- `get_act_provision` is offered only on an act the signal says is OPEN (31 Dec 2026), and on the main codes the hub
  lists, whose class the signal may not know (owner, 1 Jan 2027; `legal-hub-codes.ts`, by number and citation together).
  A missing, late or contradictory signal and a person marker close both, and so does a signal that is being read again
  until its answer comes.

## 12. The server's signal is live, and the owner's noindex scope (4 Dec 2026)

- **On server dev from 15:48Z and 16:11Z** (legislation-prod b6b0d8b6, a6bbbc8d):
  - `LegalAct.felul { group kind weak }`.
  - `LegalAct.indexing` OPEN or CLOSED; null on a read error, which counts as CLOSED.
  - `LegalDocument.subject`: null unless OPEN, and nulled for a run of 11+ digits or a given name next to a name word.
  - On dev, 135,966 acts are OPEN and 91,236 CLOSED.
  - The subject is served on 51,961 canonical forms.
  - root and personal-data lifted the subject hold for OPEN acts' heads and cards; the value comes from the API field only.
- **Dev breakdown (227,202 acts):**
  - OPEN groups: rule-making 72,995, budget-property-organisation 26,122, procedure 25,117, reports-notices 12,076.
  - CLOSED: individual 39,925, court 25,999, uncertain (weak placement) 18,661, unplaced 6,307, and 344 acts moved to CLOSED for a person marker in a served masthead.
- **The owner's noindex scope** ("Only person-marked (0.2%)", question tool, about 16:25Z):
  - Only the person-marked acts become noindex. Individual acts and court decisions stay indexed, as today.
  - This departs from G4 (1 Dec), so it is with personal-data for re-review (G6).
- **The next client piece** (not built):
  - read `felul`, `indexing` and `canonical.subject`;
  - noindex as the owner chose, once personal-data has answered;
  - the subject in the title, the JSON-LD name and the card (layout A) for OPEN acts only;
  - CLOSED acts keep the citation-rule name and facts;
  - the AI text stays off.
  - The per-act test goes to personal-data, then to the owner.

## 13. The access piece (`feat/legislation-act-access-20261204`, 4 Dec 2026)

**What it does:**
- The act page reads `indexing`, `indexingReason` and `canonical { subject }` in a small read of its own
  (`legal-act-access-api.ts`). It sits beside the page's act read, under a 2 s deadline, and never rejects: the
  GraphQL client throws on any error entry, and a signal that fails must not fail the page or delay a 404.
- `legalActAccess` turns the signal into what the page publishes:
  - **noindex** only for `PERSON_MARKER`, a failed or stalled read, an unknown reason, or two fields that disagree
    (the owner's "Only person-marked", personal-data's fail-closed conditions). These acts get the full closed head:
    noindex,follow, no canonical, alternates, JSON-LD or own social tags, and the static share image.
  - Every other reason (OPEN, INDIVIDUAL, COURT, WEAK, UNPLACED, OTHER_GROUP, NOT_PLACED, LEGACY_SOURCE) stays
    indexed. A test pins the list.
  - The **subject** comes only for OPEN acts, from the API field, without invisible characters, never with a run of
    11+ digits. It goes in the title (cut to about 110 characters), the JSON-LD name (cut past 400 characters),
    the description (cut to its room on the Romanian page) and the share card (layout A).
  - The AI summary and the text stay off (`LEGAL_ACT_TEXT_OPEN`).
- The share image is rechecked on every request: no edge copy, a memory copy keyed by the drawn data. Image version 2.
- **Release order:** an API without the fields answers the read with a validation error, which reads as closed. So a
  client with this piece on an API without `indexingReason` noindexes every act. It ships to production only together
  with, or after, the server's cc3fe14e (root coordinates the promotion).
- **Release order met (5 Dec 2026).** The owner: "The last production check confirmed that both referenced legislation
  server commits were deployed and the API accepted the fields the client needs." A read of `api.transparenta.eu` the
  same day answered `indexing`, `indexingReason` and `canonical { subject }` with no error: act 72159 OPEN/OPEN with its
  subject, act 224555 CLOSED/PERSON_MARKER. The client piece no longer waits on the server.

**Checks:**
- Live renders on a local build against the dev API: 5 person-marked acts (noindex, no canonical or JSON-LD, the
  site's social tags, the static image) and 3 OPEN acts (indexed, the subject in the title, their card).
- Codex `gpt-6.2-astra` max, round 1: 1 Critical and 4 Important. Fixed test-first: the image cache, the field
  agreement, invisible characters, the read's deadline, the title budget.

**Rulings** (not fixed):
- *Client navigation within the router's 30 s preload window can show a head from data read just before a
  reclassification.* What crawlers receive is the server's render, always fresh; reclassifications come in batch
  server loads.
- *A signed-in browser's retry of the read with a token could differ from the anonymous server read.* The fields are
  public, and it would change only that reader's own tab.
- *The pinned reason list catches only client edits.* A new server reason fails closed at runtime (noindex) until it
  is added after review, which is the condition.
- *No integration test for a person-marked act:* its recorded read would put a person's name into the public repo.
  Unit tests and the live renders cover it.

