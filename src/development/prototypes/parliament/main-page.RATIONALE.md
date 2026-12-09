# Parliament: main page

`/development/parliament/main-page` (dev only). It follows the navigation prototype (`navigation.RATIONALE.md`).

## What the owner chose (9 December 2026)

- The section bar on the main page and on the six lists; a one-line way back
  (`Acasă / Parlament / Voturi / …`) on record pages, in place of today's breadcrumb band, with no bar.
- The front-door look of `/national-budget` and the hubs. Vote cards and the vote, bill and deputy pages keep
  today's design until the owner asks.

This prototype shows that combination end to end (the lists and the vote page are those of the navigation
prototype) and draws the whole main page.

## The one open point: where the bar sits on the main page

| Variant | Bar starts at, 1440 px | Bar starts at, 360 px |
|---|---|---|
| `sus` — the bar is first on the page, exactly where it is on the lists | 0 | 0 |
| `sub` — the bar follows the head, as the hubs' own bars do; on a phone the latest votes move under the bar | 685 | 512 |

Measured 9 December 2026 (UTC) from the top of the page, without the prototype's own header. A first screen is 900 px tall on
the desktop capture and 780 px on the phone one. Today the bar starts at 516 (desktop) and 522 (phone) with the site
notice dismissed. Without the phone rule of `sub`, the bar starts below a phone's first screen (1,106 px in the navigation prototype,
whose head panel had five rows).

## Asked by the owner on seeing the first version (9 December 2026)

- **Thumbs in the voting colours** on the head card: a thumb up and a thumb down, green for and red against (the
  colours of the vote cards and the vote page), in place of "75 – 28, pentru – împotrivă". The shape and a hidden
  word carry the meaning too. A vote with no published counts prints "Rezultat nepublicat", not zeroes.
- **A search in the head**, as on the other hubs: the site's search (`DeferredLandingSearch`), scoped to
  Parliament's three kinds of record in the index: `member`, `bill`, `committee`. A result opens today's page.
  Tried on the dev API (9 December 2026), it answers for all three kinds, but it is not ready to go live as it is:
  - **Bill and member results open a 404.** A bill result links to `/parlament/proiecte/case%3A21458`, which
    answers 404; the same bill at `/parlament/proiecte/21458` answers 200. A member result links to
    `/parlament/membri/30174` (404); member pages use ids like `1:2024:1`. Eleven result links were tried: five
    bills 404, four members 404, two committees 200. The link is built by the site's shared search routing
    (`entity-search-routing.ts`, "best-effort"), so the same happens from the site's main search.
  - **The newest bills are not in the index.** The first two bills this page lists (ids 23698 and 23699, moved on
    7 December) are not found by their own titles; older bills with the same titles are. "782/2026" finds nothing.
  - **Old records come first.** "buget" lists the 1991–2008 budget laws; a committee search lists the 1990
    legislature first; a surname lists members of every legislature.
  Votes and stenograms are not in the index; their lists have their own search. The first and third points are
  for the search server and the shared routing, not this page; they are sent to root.
- **On a phone the focused field brings itself to the top.** With the bar pinned at the top (`sus`) the field
  stops below the bar (`scroll-mt-14`); without that the bar covered the field's first row.

## What the page shows, and the read behind each part

Every list read is one today's main page already makes, with the same arguments; the search is the one new read,
made only when the reader types. None walks a list.

| Part | Operation and arguments | Rows read / shown | Dates printed |
|---|---|---|---|
| Lede, members band | `parliamentGroups` × 2 chambers × (current, all mandates), through `useParliamentHub()` | about 15 per call / all current groups | none served |
| Source line | `parliamentDataFreshness` | — | `lastLoadedAt`, `latestVoteDate` |
| Latest votes (head) | `parliamentVotes`, `hubChamberVotesSearch('camera')` and `('senat')` | 4 per chamber / 2 per chamber | `heldAt` |
| Search (head), on typing | the site's entity search, `docTypes: member, bill, committee` | 8 results per answer | none |
| Bills band | `parliamentBills`, `HUB_BILLS_SEARCH` | 4 / 4 | `lastUpdatedAt` |
| Order of the day band | `ParliamentAgendas`, page 1 | 20 / 3 | sitting dates, `approvedDate` |

Not on this page, though today's main page has them:

- **The two day calendars** (votes per day, bills per day, 12 months; `parliamentVoteActivity`,
  `parliamentBillActivity`). They exist only in Parliament's colours, and the hub language has no day calendar. Bringing
  them in means a new shared chart part: a question for the owner and the polish session, not decided here.
- **"Resurse parlamentare"**, the six cards: the bar does their work.
- The votes per chamber as eight large cards: the head shows two per chamber as rows.

Stenograms and committees have no read on today's main page; they are bar entries only.

## Rules the page follows

- **Failed is not empty.** Each part tells loading, served-but-empty and failed apart; a failed read offers a retry
  and never prints "there are none". (Today a failed votes read prints "Nu există voturi recente".)
- **No list totals as figures.** The API caps the Chamber's votes and the bills at an estimated 10,000; only the
  Senate's vote count is exact. No figures band: the two seat counts are in the lede and in the members band.
- **Unaffiliated members are not a group.** They come as an entry of the groups list; the band puts them last and
  says so. Group names are printed as served ("Neafiliati", "Minoritati").
- **Dates the data layer makes up are not printed.** A vote without a date gets 1 January 1970, a bill without one
  gets 1 January of its year. The page prints neither. For bills a real 1 January cannot be told from the made-up
  one, so it is hidden too: fixing that needs the bill mapper to keep the event date optional
  (`parliament-mappers.ts`), which is implementation work.
- **Group colours** are the parties' own, from the app's table of party colours (`group-colors.ts`; the API serves
  none), not Parliament's palette.
- Rows that open a bill, a group or an agenda lead to today's real pages. Rows that open a vote stay in the
  prototype and show the way-back line.

## Parts drawn here because no shared one fits

- The page-link bar and the way-back line (`navigation.elements.tsx`).
- The rows: the hubs' row classes are private copies in three features; none takes an arbitrary link.
- The seats bar: a proportion strip after the NGO hub's status bar, with the groups' colours.

At implementation these are Parliament-local parts, or a shared part agreed with the polish session.

## New words

The lede, the search's placeholder and scope name, "Ultimele voturi din plen", the bands' ledes, "Toți parlamentarii", "Toate ordinile de zi", the note on
unaffiliated members, the empty-state sentences. Section names and list titles are today's.

## Notes for implementation (not done here)

- From the polish session: mark the current bar entry by more than colour (the underline does), keep this bar's own
  "bring the current entry into view" and not the hubs' in-page logic, and give each list route a pending component
  that matches its layout, so a bar click shows something at once.
- The Parliament date formatters hard-code `ro-RO`; the English page needs locale-aware ones.
- Real routes, redirects from `?tab=`, heads, the sitemap and any change to a record page need the owner's word.
