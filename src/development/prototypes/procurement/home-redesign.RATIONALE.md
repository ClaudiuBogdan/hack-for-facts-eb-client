# Procurement front door, redesigned — rationale

Prototype: `/development/procurement/home-redesign` (`?v=principal`, `?v=hero-clasament`, `?v=categorii-bare`).
Files: `home-redesign.prototype.tsx`, `.page.tsx` (hero and bands), `.charts.tsx` (the charts), `.data.ts` (reads, models, links).
Year shown: the last complete one (2025 today), as on the current page. Live dev API only; nothing is mocked.

## Sections, in order

| # | Section (anchor) | Question | What is drawn |
|---|---|---|---|
| 0 | Hero | What is this, and what stands out? | Headline, search, shortcuts as today. Right panel: five figures of the year, each a link to its band. |
| – | Figures | How big is it? | `HubFiguresBand`, the four figures of today, straight under the header (owner, 1 December 2026). |
| 1 | Pe județe (`#judete`) | Where? | Today's `HomeCountiesBand`, unchanged, first band after the figures (owner, 1 December 2026). |
| 2 | Ce se cumpără (`#ce`) | Where does the money go? | Treemap of the reader categories, contracts or direct purchases. |
| 3 | Contracte mari (`#mari`) | Which are the year's biggest contracts, and when were they signed? | A spike per contract along the year's months, over the list. |
| 4 | Cine cumpără (`#cine-cumpara`) | Who buys? How much do the largest buyers hold? | One segmented bar (top 10 against the rest), then the ranking. |
| 5 | Cine vinde (`#cine-vinde`) | Who wins? How much is won jointly? | One segmented bar (joint, top 10 alone, other firms alone, unnamed), then the ranking. |
| 6 | Cum (`#cum`) | How is it bought? | Procedure mix per year (shares of the awards' number), and direct purchases by value band (share of number against share of money). |
| 7 | În timp (`#in-timp`) | When is it bought? | Year × month grid of direct-purchase value. |
| – | De aici poți începe | Where next? | Today's `HomeStartBand`, unchanged. |

The frame is the hubs': lattice hero, `HomeSectionNav`, `HubFiguresBand`, `HomeBand` + `HubSectionHead`, `IndicatorToggle`, `PartyRows`/`CategoryRows`, `HubInfoNote`, `ProvisionalMark`. Each band has one computed sentence at most; every caveat sits behind the band's info button or the „provizoriu" mark.

## The charts, and why each fits

- **Treemap (categories).** A whole split into about 20 parts with a long tail: area shows at once that roads and buildings are half of the contract money, which a list of bars says only after reading. Tiles name themselves when they fit; a pointer, a tap or the keyboard opens any tile's tooltip. Two layouts (wide, phone) of the same tiles.
- **Spikes along the year (largest contracts).** 25 records with a date and a value: position is the signing day, height the value. It shows what the list cannot: the giants cluster (five in May 2025). Rows and spikes light together; the rows carry the names and the links.
- **Segmented bar (buyers, sellers).** One whole, few parts, one number to take away (45% at ten buyers; 64% won jointly). What no firm holds is hatched, as the budget page hatches what is not revenue.
- **100% bars per year (procedure mix).** Shares within a year do not depend on how many awards a year's feed holds, so the years compare; the negotiated-without-notice share is written beside each bar.
- **Paired bars (value bands).** Two shares of the same band on one 0–100% scale: 48% of direct purchases are under 1,000 lei and carry 2% of the money.
- **Year × month grid.** Seasonality across eight years in one view, with each year's total at the row's end. Months past the derived cutoff are dashed, never drawn as a fall. The lede is computed (the month that most often led its year), not asserted: the data shows no single December spike.
- **Tooltips (owner, 1 December 2026: „I prefer tooltip on hover").** Every mark opens the same tooltip on hover, on keyboard focus and on a tap, the value first; no fixed readout line, no click-to-open panel. The spikes' hit area is 16 px wide and as tall as the plot, and a row's focus opens its spike's tooltip. There is no line or area chart, so no crosshair.
- Colours are the system's: `primary`, the map's five `choropleth` blues for magnitude, a hatch for the unattributed, greys for the rest. No status colour is used for a series. Text stays in text tokens.

## Reads

Latency on the dev API through the dev proxy, single requests spaced 2.5–3 s, 3–4 runs each (1 December 2026).

| Read | Request | Latency | Where |
|---|---|---|---|
| National picture (existing) | `ProcurementHomeNational` + joint totals + names | not re-measured (about 0.8 s in the page's notes) | server-renderable, as today |
| Categories (existing) | `ProcurementHomeCategories` | not re-measured | server-renderable, as today |
| Trends (new, one aliased request, 10 aliases) | buyers by awarded value, procedure mix for 2019–2025, direct months from 2019 | 255–441 ms | server-renderable; on promotion fold into the national request |
| Buyer names | `ProcurementPartyNames` (authorities only) | not measured alone | folds into the national read's names lookup |
| Cutoff | `ProcurementCutoff` + disclosure version (shared with analytics) | not measured alone | browser |
| Sellers | `readRanking` supplier, top 10 by value | 138–198 ms, one run 6.6 s | **browser only** (winner scan, PROC-004; D6-pinned) |
| Largest contracts | `readRecords` awards, value order, 25 rows | 310–766 ms | **browser only** (D6-pinned, 9 s deadline) |
| Cutoff, for the pinned reads | analytics' `ProcurementCutoff` (180–256 ms) and `ProcurementDaRelease` (86–124 ms), browser |
| Value bands | 6 aliased `procurementStats` with `valueMin/valueMax` | 163–368 ms, first run 2.9 s | browser, started after the national read |
| Direct concentration | `readConcentration` | 102–517 ms | browser, only when „Achiziții directe" is opened in Cine vinde |

Requests per page view: today 5 (national 3 and categories 1 on the server, recent 1 in the browser). Prototype, counted in the browser: 11 on load (nothing is server-read in the harness), 12 with the direct sellers view. No read loops; every supplier read goes through the analytics page's own functions, pinned to the cutoff's build and disclosure publication.

## What changed from the current page, and why

- **Hero panel: what stands out, instead of the buyers ranking.** The page's job is the picture in seconds; five figures do that and lead into the bands. The buyers get a band with a chart.
- **Lists became charts where the shape is the message** (categories, shares, months, procedures); every chart keeps its rows or a text reading.
- **New: the year's largest contracts** from the national records read (the current band says the list is coming).
- **New: buyers by awarded value**, marked provisional. Today they rank by count; the count ranking stays in the alternative hero.
- **Consortium share is said once**, from the ranking's `joint` group (63.5%), instead of the totals read's sentence.
- **Procedure mix is per year**, not one year's list; **value bands** are new.
- **Years columns became the month grid** (the year totals stay, at the rows' ends).
- **„Cele mai noi" is dropped**: the newest month's largest direct purchases told little; the analytics page lists them.
- Left column of a band stays in view while its chart scrolls (desktop).
- Removed nothing from the map band.

## Future (needs API/data)

- **Concentration of contract awards** (top 10, top 1% of firms): `procurementConcentration` answers null on the contract grain and serves only top-1/top-5. Server: serve it on the money build, add a top-N or percentile argument.
- **Single-offer share**: no offer counts in the served build. Scrapper: project `numberOfReceivedOffers` from award notices; server: a measure on the contract grain.
- **Newcomers** (firms winning for the first time): `distinctSuppliers` is empty on the contract grain and there is no first-seen field. Server: a first-award year per supplier in the build.
- **Named winners on joint awards in the list**: `procurementRecords` returns a null supplier for them. Server: a `winners` list on the record.
- **Procedure links into analytics**: the contract grain refuses the `procedura` filter (PROC-003), so the procedure bars are not links.
- **Direct purchases against tenders over time**: possible only as two panels on their own scales; left out until contract money is no longer provisional.
- **A category's own page from a tile**: a reader category gathers several CPV codes and the analysis filters by one.
- **Contracts by month**: the feed's recent months thin out (from August 2026) and coverage moved by year, so no contract trend is drawn.

## Open choices, with a recommendation

1. **Hero panel**: what stands out (`principal`) or the buyers ranking (`hero-clasament`). Recommend what stands out.
2. **Categories**: treemap (`principal`) or rows with bars (`categorii-bare`). Recommend the treemap on desktop; the rows are a fair choice if the owner prefers names over shape on a phone.
3. **Buyers by awarded value** (provisional) in the band. Recommend yes, with the mark; say no and the band falls back to counts.
4. **The map** was not redrawn: it already encodes per resident with a diverging scale around the national figure. Recommend leaving it.
5. **Reserved rows in the sellers ranking** („în asociere", „nenumiți") scale the firms' bars down to slivers; they are kept because the owner asked that they are never hidden. Recommend keeping them, since the bar above already says the shares.
6. **Request count** (11 against 5): recommend folding the trends aliases into the national request later.

## After the prototype: the real page (1 December 2026)

The owner asked for the page to be implemented. `/procurement` now follows this prototype's `principal` variant, built on dev's contract lists (`0e0ce7f38`). The prototype files stay as the record of the design; it still prints sums the real page does not.

Files: `src/features/procurement/components/home/home-chart-bands.tsx` (the bands), `home-charts.tsx` (the charts), `lib/home-trends.ts`, `lib/home-chart-links.ts`, `api/procurement-home-trends-api.ts`, `hooks/use-procurement-home-trends.ts`. `home-money-bands.tsx` and the years and procedure bands of `home-context-bands.tsx` are gone.

Order: header (title, search, sources; what stands out on the right) → the four figures → the county map → categories → largest contracts → buyers → sellers → how → months → the newest month's list (kept from dev) → start.

**Every printed figure is one the API served** (root's rule): a bucket's `shareOfScope`, a count, a sum. Nothing is added up or divided on the client. The top-10 sums, the value bands' percentages, the months' totals and the „most often" sentence of this prototype were not carried over; the sellers' sentence says the ranking's own `joint` share. A bar's remainder is drawn without a figure when the API serves no `other` bucket. One figure keeps the page's earlier practice: the map's per-resident value (the API's county total over the INS population in `COMPANY_HUB_SNAPSHOT`).

| Figure | Source |
|---|---|
| Map | `ProcurementHomeNational`, `directCounties`/`awardsCounties` by `buyerCounty` (server read; 267, 342, 363 ms) |
| Buyers, contracts by awarded value and direct by value, `other` share | `ProcurementHomeNational` (server read), names in its own lookup |
| Category share, treemap | `ProcurementHomeCategories`, each bucket's served share (server read) |
| Largest contracts | dev's `HomeAwards` read (server read, 2.5 s deadline) |
| Procedure shares per year (from 2021), months, value bands | `ProcurementHomeTrends`, one aliased request, 13 aliases (browser; 189, 252, 309 ms) |
| Winners, joint and unnamed shares | analytics' `readRanking` on the API's current build, checked against the kept release state (browser; 133, 185, 221 ms; one earlier run 6.6 s) |
| Top-5 share of direct purchases | analytics' `readConcentration`, pinned through the shared cutoff (browser, only with that view open; 102–517 ms) |

Requests a view (counted in the integration run): 5 on the server (national, its names, categories, the awards and their winners), one fewer than dev: the joint totals read is gone. 5 in the browser: dev's two for the newest month's list, the release state, and the two new ones (trends, ranking).

Server read changes, all inside `ProcurementHomeNational`: the contract awards' buyers are asked by awarded value instead of by number, the procedure breakdown is dropped (the trends request reads it per year), and `ProcurementHomeJoint` is no longer asked. The loader, deadlines, `DA_ROUTE_CACHE`, headers and head are as on dev.

A slow read holds its band's shape until it lands; a failed one shows „Încearcă din nou" in its band, and its figure leaves the hero.

The URL's defaults are dev's: a bare `/procurement` opens the buyers on direct purchases (owner, 1 December 2026); contracts rank by awarded value, with the provisional mark.

## Checks

- Server render: `curl` of `?v=principal` returns the heads and bands (reads start in the browser; the frame and pending shapes are server-rendered).
- Screenshots: `.tmp/home-redesign-shots/` — `principal` at 1280 and 390, light and dark; both alternatives at 1280 and 390; `tooltip-*-{1280,390}.png` for each chart's tooltip (hover at 1280, tap at 390; focus checked on the month grid). No horizontal overflow, no console errors.
- The real page: `.tmp/home-redesign-shots/impl/` — `procurement-{1280,390}-{light,dark}.png`, `tooltip-*`; 157 of 158 server-rendered nodes survive hydration at each size, no console errors, no horizontal overflow.
