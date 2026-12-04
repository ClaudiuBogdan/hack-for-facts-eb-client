# Entity page: public enterprises and PNRR views (design, 3 Dec 2026)

Page: `/entities/$cui` (also served as `/primarie/$cui`), the public institution page. Component:
`src/features/challenges/components/analysis/challenge-entity-analysis-page.tsx` (CEAP).

## Intent

The owner, 3 Dec: "design a prototype for the entity page of the public institutions (/entities/:cui) more views, with
the Întreprinderi publice, PNRR. I suggest we show some info on the main page with link to the dedicated view, and also
we show add it to the menu and the links components to the views." Readers are mainly journalists and people who need
insights: from the big picture to the detail.

## Decisions (owner, 3 Dec)

- **Depth: compact view + link out.** Each view stays in the institution's frame with the key figures and a list, and
  links to the full page for the analysis: `/public-enterprises/authorities/$cui` and `/pnrr/organizatii/$cui`. The
  full pages stay the one place for depth.
- **Summary on the main view (owner, 3 Dec, second answer):** each source on its own card, never mixed: an
  „Întreprinderi publice" card and a „PNRR" card, each with two or three figures and a link to its view. They come one
  after another, full width, right after „Instituții subordonate" (owner: "It should go one after another"), never side
  by side. A card with no data does not appear (no empty state, no zero); a failed read says so inside its card.
- **Approved to prototype** on a /development page; no production code before the owner approves the prototype.

## What each part shows

- **Menu:** two entries in the header's view menu, „Întreprinderi publice" and „PNRR", shown only when the institution
  has some (as INS is shown only for a UAT). The „Vezi mai mult" cards list them too (they follow the menu's list).
- **Întreprinderi publice view:** the authority portfolio's four counts (with a statement for the year, at a loss,
  buying through SEAP, selling by direct purchase) and a list of its enterprises: name, ANAF status mark, turnover, net
  result, staff, each linked to its enterprise page. The snapshot's date. „Analiza completă" to the portfolio page.
- **PNRR view:** the beneficiary's totals (projects, committed value, paid, average progress), projects by status, and
  the largest projects by value with progress and status, each linked to its project. The PNRR release's date.
  „Toate proiectele" to the organisation page.

## Data (no new API)

- Enterprises: the portfolio file the authority page reads (`fetchAuthorityPortfolio(cui)`), keyed by the same CUI as
  the entity page (`hasBudget` in the snapshot); `hasPortfolio(cui)` decides whether the menu entry and the summary
  half exist. Snapshot of 7 Oct 2026 (its refresh is a separate step).
- PNRR: the live PNRR reads by beneficiary CUI (`usePnrrLiveOrganizationProfile`, `usePnrrLiveProjectFacets`,
  `usePnrrLiveOrganizationProjects`), gated on the PNRR release status.

## Rules

- Counts for enterprises, never money summed across them (§12.4). One beneficiary's PNRR totals are its own.
- A source that did not answer is „not read", never „none". A part with no data doesn't appear.
- The views load only when opened (lazy, no own `import()` on a path route preload reaches); the main view's summary
  must not hold the server render or shift the page when it arrives.
- The company page's new style: sentence-case labels, status marks, plain `text-xs` notes, no mono capitals.

## Approaches considered

- Compact view + link out (picked): little duplication, full pages stay the place for depth.
- Full analysis inside: no leaving the page, but two addresses for the same content to keep in step.
- Summary only, menu entries that leave for the existing pages: smallest, but no new views.

## Left to the prototype

Wording, icons, the cards' exact figures, how many enterprises and projects the lists show before „more", and how the
cards line up with the subordinates section. Test institutions: Sibiu city hall 4270740 (Tursib's authority) and Bucharest 4267117 (22
enterprises); one with PNRR projects and no enterprises, and one with neither (the parts must not appear).
