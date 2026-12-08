# Parliament: navigation between sections

`/development/parliament/navigation` (dev only). Owner's request of 8 December 2026: redesign the Parliament main
page, and solve its navigation first. The owner asked to see three navigation models, in two looks, on real data.

## The problem it answers

Today seven entries share one bar under a tall head. Four of them are states of one address (`/parlament?tab=…`),
three are separate pages, and nine kinds of page repeat the whole main-page head above their own content, so a list
starts below the first screen. Record pages (a vote, a bill, a member) have no bar, only their own breadcrumb band.

## What the owner decided before the prototype

- One address per section: `/parlament/voturi`, `/parlament/proiecte`, `/parlament/grupuri` (the other three have
  theirs already). The prototype's control strip prints the address each screen would have.
- Both looks are shown: the front-door language of `/national-budget` and the hubs, and Parliament's own skin.
- The new element is shown on one record page too, so its effect on the pages that keep their design can be judged.

## The three models

| | Main page | Section page | Record page |
|---|---|---|---|
| **A · Front door** | lists the six sections (shortcuts in the hub look, today's resource cards in the skin look); no bar | way-back line `Acasă / Parlament / Voturi`, then the section's own `h1` | the same line, one level longer, in place of today's breadcrumb band |
| **B · Section bar** | the bar under the head, pinned while scrolling | the bar, then the section's own `h1`; the main-page head is not repeated | the bar (not pinned) above today's breadcrumb band |
| **C · Way-back line with a menu** | as A | as A, and the section's name opens the six sections: a popover from 640 px, a bottom sheet on a phone | as A, with the menu button beside the section's name |

In all three a section page has its own title as the page's `h1` (today every Parliament page's `h1` is
"Parlamentul României").

## What is real and what is not

- Data: the dev API, through the feature's own hooks. Each read is one first page (5 votes, 4 + 4 votes, 4 bills,
  20 votes, one vote's detail, the hub aggregate and the freshness dates). Nothing walks a list.
- Parts: the hubs' shared parts and Parliament's own cards and vote head are imported, not copied. The two bars and
  the way-back line are drawn here, with the class strings of `HomeSectionNav`, `ParliamentTabNav` and `HubWayHome`,
  because the shared ones cannot point at another page.
- Section names and order are today's. Renaming or reordering them is a separate decision. Each section page's
  title and description are today's list title and description, word for word.
- New words, to be reviewed when the main page's content is decided: the hub look's lede, "Mergi direct la", the
  panel title "Ultimele voturi din plen", the two figures' notes, the bills band's lede, and the skin look's
  "Secțiunile Parlamentului" with its votes band's description.
- The figures are the two seat counts only. The hub's list of groups holds the unaffiliated members as an entry of
  its own, so its length is not a number of parliamentary groups and is not shown as one.
- Only the votes section shows a list (first 20 rows and the title search). The other five show their title and a
  link to today's page. On the votes list, filters, sorting and later pages are today's and are not drawn.
- Only the head and one band of the main page are drawn. What the main page shows below is decided after the
  navigation; the two looks therefore show different first bands on purpose (bills in one, votes per chamber in the
  other), each built from parts that exist.
- The hub look has no search box: Parliament search was last published on 1 September.
- The strip marked "Prototype controls" is the prototype's switch, not part of any design.
- Links inside the prototype stay in the prototype (the same model and look). The "Deschide pagina de azi" links and
  the bill rows lead to today's real pages.

## Measured on the votes section (8 December 2026 UTC, dev data)

Distance from the top of the page (below the prototype's own strip) to the section's title and to its first row:

| | 1440 px: title / first row | 360 px: title / first row |
|---|---|---|
| Today (site notice dismissed) | 598 / at the bottom edge of a 900 px screen (not measured) | 604 / below a 780 px screen (not measured) |
| A, front-door look | 88 / 311 | 72 / 297 |
| B, front-door look | 97 / 320 | 81 / 306 |
| C, front-door look | 89 / 313 | 73 / 298 |
| A, Parliament skin | 72 / 300 | 72 / 306 |
| B, Parliament skin | 84 / 312 | 84 / 318 |
| C, Parliament skin | 73 / 301 | 73 / 307 |

The prototype's list has the title search only; today's list also has a sort control and a filter button beside it.

## Known limits of each model, as built

- **B, record page:** the vote's head pins itself to the top from 1024 px, so the bar is not pinned there; pinning
  both needs a change to the vote page, which is out of scope until the owner says.
- **B, phone:** three of the seven entries fit in 360 px; the row scrolls sideways and brings the current one into
  view.
- **C:** the menu needs script; before the page is interactive the name is a button that does nothing, and the way
  back (`Parlament`) still works as a link.
- **A:** from one section to another takes two steps (back to the main page, then the section).

## Not decided here

The real routes, redirects from `?tab=`, page heads, the sitemap, and the content of the main page. None of them is
changed by this prototype.
