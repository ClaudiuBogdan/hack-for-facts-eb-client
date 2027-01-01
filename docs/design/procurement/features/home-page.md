# The front door, shorter

`/procurement`. The design it shortens is `design.md` §12. Prototype, kept:
`/development/procurement/home-page` (`?v=scurt`).

Status: **built, 29 December 2026**, in the shape the owner chose that day.

## Why

- It was 9,850 px on a desktop and 12,589 px on a phone, in ten bands.
- The buyers and the sellers were two bands of ten rows, one under the other, though the
  page's title asks both in one sentence.
- The largest contracts were listed twice: of the year, and of the newest month.
- The last band repeated the shortcuts under the search.
- Nothing explained an „acord-cadru" or what „atribuită" means.

## The bands

| Band | What it answers | Read |
| --- | --- | --- |
| Hero | the search, five figures that stand out, each a link to its band | the bands' own reads |
| Four figures | how much, how many, who | national read (server) |
| `judete` | what each county buys | national read |
| `ce` | what the money buys | categories (server) |
| `cine` | who buys and who sells, side by side, under one choice of money (`?cine=directe`) | national read; the contracts' winners in the browser |
| `mari` | the largest contracts of the year, with the 50 largest by date and value, or of the newest month (`?mari=luna`) | the list on the server; the drawing and the month in the browser, each only while shown |
| `cum`, `in-timp` | how it is bought, and when | trends, in the browser |
| `despre` | the page's words, each once, and the ways into the analysis | none |

Measured: 7,248 px on a desktop and 11,306 px on a phone (30 December 2026).

## Rules of its own

- Under the firms, the value no firm can be credited with is said in sentences at the API's
  own shares: joint wins, and suppliers the platform cannot name. They are no rows of the
  ranking.
- Where the API ranks a side by number, nothing is said of value. Where it gives no order by
  value, the largest contracts are the newest, said as that, and there is no drawing.
- `#cine-cumpara` and `#cine-vinde` still lead to their side of the band.

## Not done yet

- The number of direct purchases still counts every record
  ([`DA-010`](../issues/DA-010-purchase-count-holds-refused-offers.md)). The page does not say
  yet how many records are not counted; `despre` will, with that correction.

## Code

`components/home/`: `procurement-home-page`, `home-parties-band`, `home-largest-band`,
`home-chart-bands`, `home-context-bands`, `home-parts`. Shared with the institution's and the
supplier's page: `components/profile/{compact-rank,rank-lines,glossary}`, `components/awards/`.
