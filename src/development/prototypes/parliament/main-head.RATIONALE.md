# Parliament: main page, lists in the head

`/development/parliament/main-head?v=a` and `?v=b` (dev only). It follows `main-page` (the page on `dev` today).

## What the owner asked (10 December 2026)

1. Move the six lists out of the section bar into the head, as "Sau mergi direct la" links: on the other main pages
   the pinned bar jumps between sections of the same page.
2. Add some quick, important figures to the head, as on the other main pages.
3. Repeat the lists at the end of the page, as some main pages close.
4. Put the order of the day first, opened as on `/parlament/agenda`.
5. Add the votes to the main page, drawn as on `/parlament/voturi`.

## What both variants draw

- **No Parliament section bar** on the main page (it stays on the six lists).
- **The head**: the way home, "Parlamentul României", the seats sentence and the lede as today, then
  "Sau mergi direct la" and the six lists: Voturi, Stenograme, Proiecte de lege, Parlamentari (`/parlament/grupuri`),
  Comisii, Ordinea de zi. The row is the legislation and elections hubs': the label on its own line on a phone, the
  links wrapping. Each link keeps `lang`. The source line closes the head as today.
- **The pinned bar** is the hubs' in-page one (`HomeSectionNav`, title "Parlament"): Ordinea de zi, Voturi, Proiecte de
  lege, Parlamentari.
- **The bands**, in this order:
  1. **Ordinea de zi**, opened: the real `AgendaNewest` (`agenda-list-newest.tsx`), the block the agenda list puts
     above its ledger ("Ședință în prim-plan"): the days as a heading, points, bills, days, "Aprobată la …", the first
     debate points in two columns with their markers, the totals line and "Toate cele N de puncte →". Then
     "Toate ordinile de zi →". The list page features the first agenda of the unfiltered first page; the band reads the
     same (`useParliamentAgendas(1)`), so both pages show the same sitting.
  2. **Ultimele voturi din plen**: the real `VoteRegister` (`votes-register-rows.tsx`): the day as a heading, the
     chamber marks, the division numbers, the title, the abstentions and those who did not vote, the thumbs over the
     green/red/orange bar. The newest 8 votes of all chambers together (one read, `parliamentVotes(first: 8)`; about one sitting day), then "Toate voturile →".
  3. **Proiecte de lege** and 4. **Parlamentari**: today's bands, imported unchanged.
  5. **Toate paginile Parlamentului**: the six lists as cards (the elections and legislation hubs' closing grid), each
     with its list's own title and sentence (`PARLIAMENT_LIST_SECTIONS`), so no new words and no numbers.

## The one open point: where the figures and the latest votes go

| | Head, right column | Under the head |
|---|---|---|
| `a` | the figures, in a card | — (the latest votes are the second band only) |
| `b` | today's latest-votes panel (from `lg`; hidden on a phone, where the votes band is second) | the figures, in a row, before the pinned bar |

In `b` the latest votes appear twice on a wide screen: two per chamber in the head, eight under their day in the
votes band. The owner may prefer `b` with the band only, or the head panel only; `a` has no overlap.

The brief placed `b`'s figures before the pinned bar. The other hubs (procurement, NGOs, statistics, elections,
legislation) put their figures band right after their pinned bar. `b` follows the brief; moving the row under the bar
is one line.

## The figures

Two figures, each exact, each linked to the list that shows it. They are read in the browser in this prototype, and
only after hydration: the window's first day is today in Bucharest minus twelve months, a `YYYY-MM-DD` day, and the
server's snapshot is `null`, so the server and the browser never draw different windows.

| Figure | Read | Today (10 Dec 2026) | Link |
|---|---|---|---|
| Voturi în plen în ultimele 12 luni, "de la 10 decembrie 2025" | `parliamentVotes(filter: { voteDate: { gte } }, first: 1) { total totalEstimated }`; printed only when `totalEstimated` is `false` | 1,613 | `/parlament/voturi?from=<gte>` |
| Legi promulgate în ultimele 12 luni, "din 1.252 de proiecte cu o etapă nouă" | `parliamentBillStatusCounts(filter: { lastEventDate: { gte } })`, `promulgated` and `total` | 236 of 1,252 | `/parlament/proiecte?from=<gte>&billLocation=promulgat` |

Left out on purpose:

- **"În dezbatere"**: all-time it is 3,351, because old bills stay "in progress" for decades; within the window it is
  954, which says less than the laws promulgated.
- **The last vote recorded** (`latestVoteDate`): already in the source line; a figure is a number, not a date.
- **The seats**: already the lede's sentence.

A caveat on the laws figure: the count is of bills whose stage is "promulgated" and whose LAST event falls in the
window. A law promulgated thirteen months ago with a later event (a publication) counts; the server has no
"promulgated on" date to filter on. The owner should decide whether the label may say "promulgate în ultimele 12
luni" or must say "cu o etapă nouă".

## What would join the server's seed if approved

`parliamentHubScreenQueries()` is the main page's SSR seed (5 s deadline). If the owner approves:

- **Add** the two counts (`parliamentVotesQuery({ from, pageSize: 1 })` and
  `parliamentBillStatusCountsQuery({ from })`), with `from` computed once in the route's loader (Bucharest day) and
  passed down, so the server and the browser share the same key.
- **Add** the votes band's read (`parliamentVotesQuery({ page: 1, pageSize: 8 })`).
- **Keep** `parliamentAgendasQuery(1)`; the agenda's points (`useAgendaPoints(agendas[0].agendaKey)`) depend on its
  answer, so they are a second, dependent read: seed them only if the first lands well inside the deadline, else
  leave them to the browser (the block shows its own pending state).
- **Variant a** no longer needs the two `hubChamberVotesSearch('camera' | 'senat')` reads: the head has no votes panel.

## Real code that would change if promoted

- `VoteRegister`'s day headings are `h2` and sticky under a 49 px bar; inside a band titled by an `h2` they should be
  `h3` (a heading level prop). The sticky offset happens to fit `HomeSectionNav` (also 49 px).
- `AgendaNewest` titles its block with a fixed `id` (`parlament-agenda-newest`) and an `h2`; on the main page it sits
  under the band's `h2`, so it would want a heading level and an id prefix.
- The seats sentence (`SeatsSentence`) and the band frame (`Band`) are private in the real files; the prototype draws
  its own with the same messages. Promoting would export them.
