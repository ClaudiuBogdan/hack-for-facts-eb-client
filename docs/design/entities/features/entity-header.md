# Entity page header: freshness line and long titles

**Status:** the owner chose the live header on 29 November 2026 and revised the execution data source on 14 December 2026. The prototypes stay.
**Route:** `/entities/$cui` (and `/primarie/$cui`), header in
`src/features/challenges/components/analysis/challenge-entity-analysis-header.tsx`. **Prototype:**
`/development/entities/entity-header` (`?v=size`, `?v=clamp`, `?v=calm`).

## Why

The page does not say how current its figures are. It opens on the last complete year (2025 for Municipiul
București), the header shows only the year picker, and the one hint, the "Rapoarte financiare" card at the bottom,
loads only when the reader scrolls to it. Long institution names also break the phone header. Measured on Chronos dev
at 360 px (29 November 2026): the 48 px title of "Directia Generala De Asistenta Sociala Si Protectia Copilului Sector 1" wraps
to 7 lines (316 px), and the fixed compact bar repeats it at 40 px, 358 px tall: half the screen while reading.

## Goals

- The header shows the newest month with published execution figures for the entity; commitments keep the newest
  report (below).
- A title that reads well at every name length, on phone first.
- A compact bar that is a bar: one line, whatever the name.
- The scroll mechanics stay as they are (below).

## Non-goals

- No change to the live header in this step: three prototypes, the owner picks, then the winner is promoted.
- No API or server change. No change to the year/report controls' behaviour.
- No new "updated N days ago": the API's `refreshedAt` is null until the server fills it (SEO-044).

## Anti-goals

- A freshness line that implies the figures are complete.
- A title that hides the name from search engines or screen readers.
- Layout jumps when the freshness line arrives.

## Decided by the owner (29 November 2026)

- **Source (superseded for execution on 14 December):** the reports list, lazily. `budgetReports` returns newest first (the server orders by
  `report_date desc nulls last`), so one report (`pageSize: 1`) is the newest. Checked on the dev API: Municipiul
  București → 2026-10-31, of 128.
- **Wording:** `Ultimul raport: octombrie 2026` (en: `Latest report: October 2026`).
- **Prototype all three versions** below.
- **Fix the reports card's date here:** its "Publicat 31 octombrie 2026" is the end of the reporting month, not a
  publication date. The card shows the reporting month only; the download links' names say the month too.

## Execution source decision (14 December 2026)

**Owner's report**

> There is a bug with the header. We show last report november but we only have enabled up to october.

**Question to the owner**

> Change the budget-execution header to show the newest month with published figures, the same month the chart ends on? Commitments pages unchanged.

**Owner's answer**

> Yes, published month

This supersedes the 29 November **Source** decision for execution on both routes. A report can enter the
registry before its figures are published. Following [“Freshness is derived, not invented”](../../../../DESIGN.md#data-trust--provenance),
the header shows the latest month with published monthly execution figures for the page's report type and main
creditor. It takes the greatest valid month from `budgetTimeseries` across all years, including declared zeros
(`MONTH`, `INCOME`, `TOTAL`). If the series has no valid month or the read fails, the line stays empty.

The chart can end earlier for a selected year, or where a normalization input (price index, exchange rate, GDP or
population) is missing. The header counts monthly figures only, so after an interval-only filing it can show an
earlier month than the year-to-date figures.
The header and chart cache their reads separately for five minutes, so they can briefly differ after publication.

Commitments keep the newest `budgetReports` entry, so their line can still name a month whose figures are not
published yet ([ENT-003](../../../issues/ENT-003-commitments-header-month-before-figures.md)).

## Shared by every version

- **Freshness line:** the browser reads the month after the page loads. The header reserves its height and shows
  a skeleton while loading. An empty or failed read leaves the space blank.
- **Name casing:** the display name keeps today's title-casing but lowercases Romanian function words after the first
  word, with the list of `authorityName` in `national-budget/home/lib/home-format.ts` (si, și, de, a, al, ale, pentru,
  din, cu, la, in, în, privind, pe) and its acronyms kept upper case. The source has no diacritics; none are added.
  Promoting a shared helper to `src/lib` is a shared-file change: a note to root first.
- **Compact bar:** one line, the name truncated with "…", `text-sm font-semibold tracking-tight`, about 48 px tall, as
  the hubs' pinned bar (`procurement/components/home/home-section-nav.tsx`); the year picker stays; the full name is its
  accessible name and tooltip.
- **Scroll mechanics, unchanged:** the compact bar shows when the reader scrolls down past 320 px and hides when they
  scroll up; tapping the name scrolls to the top; the bar matches the hero frame's left edge and width.

- **Freshness line look:** plain text as the hub heads' sources lines, `text-sm text-muted-foreground`, no icon and no
  badge (`person-head.tsx` SourcesLine). Freshness is derived from the data's latest period (DESIGN.md §Data Trust).
- **Title type:** the hub heroes' settings (`font-extrabold leading-[0.96] tracking-[-0.04em]`, no `font-black`);
  length steps as in `public-institutions-head.tsx` `headlineSize()`, measured in ro and en.

Patterns from client-dev-polish (29 November 2026).

## Approaches (all three prototyped)

| Version | Title on phone | Trade-off |
|---|---|---|
| **A · size** | Today's bold look; size steps down by name length: about 48 px short, 36 px medium, 30 px long; balanced lines | Smallest change; a very long name still takes 4 lines |
| **B · clamp** | Large title capped at 3 lines, with a "show the full name" toggle | Keeps the big type; part of the name is hidden until tapped (still in the page) |
| **C · calm** | A smaller title at every length (about 26 px), with place and latest report on one facts row beneath | Biggest change; loses the poster feel, gains room for the page |

Rejected before prototyping: splitting the name into a category kicker and a short name (needs name parsing that
breaks on real names).

## Prototype fixtures

Live API, four real entities: Municipiul București 4267117 (short), one medium, Spitalul Clinic de Urgenta pentru Copii
Grigore Alexandrescu 4284134 (long), DGASPC Sector 1 15318810 (very long). Phone (360) and desktop (1440).

## Checks before the owner looks

Server render by curl for each variant; 360 / 768 / 1440 px with no horizontal scroll; the scroll mechanics behave as
today; the freshness line's loading, empty and error states; no script errors; hydration checked by counting kept
server nodes (not the console, see I18N-003).

## Left to the builder

Exact sizes and breakpoints, the skeleton's look, the medium fixture, and how the clamp toggle reads.

## Decision (29 November 2026 19:30 UTC)

The owner looked at the three versions live (`/development/entities/entity-header`) and picked **B without its cap
and toggle**: the large title (the hub heroes' type, `text-[2.25rem]` on a phone, `lg:text-5xl`) always shows the whole
name, and the compact bar shows it on one line, cut short. The closest deep link is
`/development/entities/entity-header?v=clamp&entity=xlong`, which still has the cap.

- **A · size** — not chosen: the owner preferred one large size to a title that shrinks with the name.
- **C · calm** — not chosen: the owner preferred the bold title.
- **B's three-line cap and "show the full name" toggle** — dropped: the whole name is always shown.

Promoted on `feat/entity-header-20261129` together with the shared parts:
- the latest-report line;
- the name casing in `formatEntityDisplayName`, reviewed by client-seo-ssr, since it also writes the head, the
  Markdown and the WebMCP names;
- the one-line compact bar.

The reports card's period-end dates were fixed and shipped separately (9a35614f6). The prototypes stay until the owner
says otherwise.

