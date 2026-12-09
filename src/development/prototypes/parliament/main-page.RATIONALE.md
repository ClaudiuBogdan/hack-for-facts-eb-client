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
| `sub` — the bar follows the head, as the hubs' own bars do; on a phone the latest votes move under the bar | 685 | 408 |

Measured 9 December 2026 (UTC) from the top of the page, without the prototype's own header. A first screen is 900 px tall on
the desktop capture and 780 px on the phone one. Today the bar starts at 516 (desktop) and 522 (phone) with the site
notice dismissed. Without the phone rule of `sub`, the bar starts below a phone's first screen (1,106 px in the navigation prototype,
whose head panel had five rows).

## What the page shows, and the read behind each part

Every read is one today's main page already makes, with the same arguments. None walks a list.

| Part | Operation and arguments | Rows read / shown | Dates printed |
|---|---|---|---|
| Lede, members band | `parliamentGroups` × 2 chambers × (current, all mandates), through `useParliamentHub()` | about 15 per call / all current groups | none served |
| Source line | `parliamentDataFreshness` | — | `lastLoadedAt`, `latestVoteDate` |
| Latest votes (head) | `parliamentVotes`, `hubChamberVotesSearch('camera')` and `('senat')` | 4 per chamber / 2 per chamber | `heldAt` |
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
- **Group colours** are the parties' own (served with each group), not Parliament's palette.
- Rows that open a bill, a group or an agenda lead to today's real pages. Rows that open a vote stay in the
  prototype and show the way-back line.

## Parts drawn here because no shared one fits

- The page-link bar and the way-back line (`navigation.elements.tsx`).
- The rows: the hubs' row classes are private copies in three features; none takes an arbitrary link.
- The seats bar: a proportion strip after the NGO hub's status bar, with the groups' colours.

At implementation these are Parliament-local parts, or a shared part agreed with the polish session.

## New words

The lede, "Ultimele voturi din plen", the bands' ledes, "Toți parlamentarii", "Toate ordinile de zi", the note on
unaffiliated members, the empty-state sentences. Section names and list titles are today's.

## Notes for implementation (not done here)

- From the polish session: mark the current bar entry by more than colour (the underline does), keep this bar's own
  "bring the current entry into view" and not the hubs' in-page logic, and give each list route a pending component
  that matches its layout, so a bar click shows something at once.
- The Parliament date formatters hard-code `ro-RO`; the English page needs locale-aware ones.
- Real routes, redirects from `?tab=`, heads, the sitemap and any change to a record page need the owner's word.
