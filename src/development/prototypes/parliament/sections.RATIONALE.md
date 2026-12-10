# Parliament: one layout for all sections

`/development/parliament/sections` (dev only). Third prototype, after `navigation` and `main-page`.

## The requirement (owner, 9 December 2026)

"Can we keep a fixed high header or compute a stable high, especially on desktop, and show the most relevant
information in the header, mainly as a presentation layer, and the more detailed component under, like the list or
search … changing the tab should keep the layout."

In the `main-page` prototype the bar started 685 px down on the main page and at the very top on a list, so the
whole page jumped on a tab change. Here every section page (Prezentare and the six lists) is one layout:

1. **the head**, a presentation layer of constant height;
2. **the section bar**, at the same place on every tab, pinned while scrolling;
3. **the working parts** of the section: search, filters, the list, the bands of the main page.

A vote page is not a section page: it keeps the one-line way back and has neither head nor bar.

## The fork: what the head shows when the tab changes

| | `comun` — one head for all tabs | `sectiune` — a head per section |
|---|---|---|
| Head | The same on all seven tabs: "Parlamentul României", one sentence, seats of each chamber, day of the last recorded vote, sources | Title, sentence and facts are the section's, in the same box |
| The list's own title | The page's `h1`, under the bar (the head's title is a link back to Prezentare) | In the head (it is the `h1`) |
| Facts needed | One set, two small reads every page already makes | One set per section; honest ones exist for four of seven |
| On a tab change | Nothing above the bar changes | The words above the bar change; the box and the bar do not move |
| Below `lg` | No reserve needed | Two title lines are reserved on every tab, because titles differ in length (a blank line under short titles) |

Facts a head can show honestly from one small read:

| Section | Facts | Read |
|---|---|---|
| Prezentare | deputies, senators, day of the last recorded vote | `parliamentGroups` (hub), `parliamentDataFreshness` |
| Voturi | day of the last recorded vote | `parliamentDataFreshness` |
| Grupuri | deputies, senators, with a seat strip per chamber | `parliamentGroups` (hub) |
| Ordinea de zi | the latest order of the day: its days, points, bills | `ParliamentAgendas` page 1 (the list's own read) |
| Proiecte | none: the list's total is an estimate past 10,000 | — |
| Stenograme | none: no read sums the sittings | — |
| Comisii | none: the list is read in up to 12 pages | — |

## Measured (9 December 2026 UTC, dev data)

Where the bar starts, from the top of the page (without the prototype's own header), the same on all seven tabs:

| Width | `comun` | `sectiune` |
|---|---|---|
| 360 px | 187 | 220 |
| 768 px | 283 | 325 |
| 1024 px | 273 | 273 |
| 1280 px | 273 | 273 |
| 1440 px | 273 | 273 |

The head's height is fixed from 1024 px (`lg:h-[17rem]`). Below that nothing is fixed, but every line that could
wrap differently from tab to tab reserves its room.

First row of the votes list, from the top of the page: `comun` 550 px at 1440 and
478 px at 360; `sectiune` 430 px at 1440 and 471 px at
360. Today the list's heading alone starts at about 600 px.

Checks (44 of 44 pass): the bar starts at one
place on all seven tabs at five widths; nothing reaches past the head's box; the bar is at the same place while the
data loads and when every data request fails (360 and 1440); and the three tab-change rules below.

## Changing the tab keeps your place

- **The head in view**: the page stays exactly where it is scrolled; only the part under the bar changes.
- **The bar pinned** (you had scrolled into a list): the next section opens with the bar still pinned and its own
  start right under it, not back at the top of the page and not somewhere down its list.
- **Back** returns to the previous section where you were.

## How the height is kept (and what must not be done)

- Reserved in CSS, never measured by script: a measured height would differ between the server's HTML and the
  browser and move the page after load.
- The facts sit in a box of fixed size, also while they load (a placeholder of the same size) and when a section
  has none.
- The sentence is fixed text. The seat counts are in the facts box, not in the sentence: in the earlier prototypes
  the sentence grew when the counts arrived.
- The note's button sits beside the source line, not inside it: inside, it made one line taller and moved the bar
  by 12 px once the date loaded (found by the loading-state check).

## Where the search is

The owner first asked for a search in the head, then described the head as presentation and the search as a
"more detailed component under". Here the Parliament search is the first thing under the bar on Prezentare. It does
not ship before the search-link fix (see `main-page.RATIONALE.md`). Putting it back in the head means reserving its
slot in every tab's head.

## What the prototype flatters

Here a tab change is a change of one search key inside one mounted component: the head and the bar never unmount.
On the real site each section is a route with its own lazy chunk. To behave like this prototype:

- the head and the bar must live in a **layout shared by the seven section routes only** (a pathless layout route;
  vote, bill and member pages stay outside it), so they do not remount on a tab change;
- each section route needs a **pending component with the same frame**, so a bar click shows the next section's
  place at once while its chunk loads;
- the bar's links keep the scroll position and the layout applies the rule above after the route has changed.

This shapes the route files of step 1, which is why the lists' part of step 1 waits for this choice.

## Not drawn

Only the votes list has content; the other lists show a placeholder and a link to today's page. The lists' own
filters and paging are today's. The main page's bands are those of the `main-page` prototype, with the latest votes
as a band under the bar (they were in the head).
