# Eurostat explorer

The [catalogue](../../../src/features/eurostat/hub/) at `/eurostat` uses the INS landing page layout. Search by subject or code, browse topics or open a Romania–EU comparison. Each result opens the [explorer](../../../src/features/eurostat/explorer/) at `/eurostat/$code`. The search term stays in browser history for the return trip. Old comparison links redirect to the relevant dataset with the selected indicator, year, peer and view. Browsing the catalogue never requests the underlying datasets. The [development gallery](../prototyping.md) supplies saved observations for offline design review. The public route is marked noindex and has no navigation link during qualification.

[Full MCP coverage](mcp-coverage.md) · [Go-live plan](launch-plan.md) · [Reader needs](ux.md) · [Explorer behavior and review](features/explorer.md) · [Domain model](../../../src/features/eurostat/) · [Prototype](../../../src/development/prototypes/eurostat/)

## Preview

Use the normal client development environment or start a local preview with the following command. The unused backend address keeps the prototype independent of deployed services.

```sh
VITE_APP_NAME=Transparenta.eu VITE_APP_VERSION=eurostat-local VITE_APP_ENVIRONMENT=development VITE_API_URL=http://127.0.0.1:39769 yarn dev --host 127.0.0.1 --port 4617 --strictPort
```

Open [the chart](http://127.0.0.1:4617/development/eurostat/explorer) or [the map](http://127.0.0.1:4617/development/eurostat/explorer?view=map). Press `/` to find an indicator or dataset. The page is local to Vite development. The deployed pages use the client’s Romanian and English Lingui catalogues.

## Design choices

- **Decision** · Start with the indicator, year and pair of values above a single chart or geographic map. The peer selector sits beside the comparison. Show the ranking below the visual by default. Keep interpretation, data, sources and other indicators in adjacent tabs.
- **Decision** · Use the client’s controls and semantic colors. Pair color with series names and labels. Keep exact values and flags available without hovering. Use a focused catalogue dialog for discovery, leaving the comparison in place.
- The two pages share controls, calculations, CSV and the lazy map. Only the gallery imports the saved observations. Its compact index is requested on demand.

## Published releases

Configure the client API base to point at the standalone server with Eurostat enabled. The [route](../../../src/routes/eurostat.tsx) obtains a small projection of 11 comparisons through `GET /api/v1/eurostat/explorer`. It reuses the SSR response through TanStack Query. A selected publication stays stable for the visit. The source tab checks for a newer publication and lets the reader decide when to switch. A link can pin the publication. CSV rows identify it.

**Catalogue before figures** · The catalogue can be published before any release with figures. The explorer request then gets a 404 with the code `CATALOGUE_ONLY`, and `/eurostat` shows the searchable catalogue under its own title. This also works for a pinned catalogue. An unknown publication shows a recovery link. A failed comparison request has its own retry. A visit to the page after a minute asks again whether figures are published.

The [search](../../../src/features/eurostat/explorer/search/) asks `GET /api/v1/eurostat/search` for the pinned catalogue or, by default, the latest one. The first answer names a publication and the rest of that result list stays pinned to it. An empty search lists the whole catalogue a page at a time, and its first page carries the total. Text searches show only the number of rows listed. “Doar metadate” describes the named catalogue version, and a note appears when the charts use another one. Opening a newer release from the source tab also drops the cached searches. An official link opens the publisher's current table. No background browser request goes to Eurostat. See the [MCP plan](mcp-coverage.md) for what still needs qualification.

## One page for every dataset

The [dataset route](../../../src/features/eurostat/dataset/page.tsx) uses the [same header, search, period and view controls, and detail tabs](../../../src/features/eurostat/explorer/comparison/shell.tsx) across the catalogue. The prepared indicators retain their published definitions and explanations. For other selections the [explorer](../../../src/features/eurostat/dataset/explore/) takes the primary series from a real published row, preferring Romania. Filters let readers change the selection. Unknown codes stay visible.

- Start with the selected series. A dataset without a time axis can still show its table, source, flags and CSV.
- For comparable countries, request the matching rows with every dimension except geography fixed. Keep the publication, snapshot and date range. Changing the peer or selected period reuses those rows.
- An incomplete comparison must never produce a rank. The [comparison reader](../../../src/features/eurostat/dataset/explore/peers.ts) caps the work at eight API pages and skips estimates above 24,000 cells. A narrower date range can bring a large series under those limits. For scale, the dev copy of TEC00118 used one page for 504 cells and UNE_RT_M used six for 20,026.
- A map waits for the full list of territories. Fetch up to two pages of national data or eight pages of regional data per request from the reader. If more remain, let the reader continue.
- Interpret percentage changes separately from amounts, even when the unit ends in a currency. For example, [Eurostat GDP units](https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/NAMA_10_GDP?lang=en&geo=RO&na_item=B1GQ&time=2024) distinguish `PD_PCH_PRE_EUR` (percentage change) from `PD20_EUR` (2020 = 100). Only the former supports the country comparison.
- Count only EU members with values in the selected period. Equal values share a rank. The EU-27 aggregate comes directly from Eurostat and stays outside the ranking. A missing value is never zero.
- Keep the selected series and comparison exports distinct. Both preserve the original decimals, flags and source identifiers. Paging through a wide table does not narrow its export.
- The address holds `dims` (an object mapping dimension names to codes), `from`, `to`, `period`, `peer` and `view`. Prepared indicators keep their existing `indicator` and `year` links. `publication` and `snapshot` identify the data version.

### Regional tourism

[TGS00111](https://ec.europa.eu/eurostat/databrowser/view/tgs00111/default/table?lang=en) contains regions only. On 2 January 2027 the dev snapshot had 381 regions across 37 countries, including eight in Romania. Start with Nord-Vest (RO11) and all residences when available. Explicit links win. The country selector groups published codes. Historical boundaries can overlap, so never add regions to infer a national total.

“Compară țările” opens [TOUR_OCC_NINAT](https://ec.europa.eu/eurostat/databrowser/view/tour_occ_ninat/default/table?lang=en) with the matching country, activity, residence, period, range and unit. For example, in 2024 non-residents spent 464,375 nights in Nord-Vest and 4,941,101 in Romania. Each value comes from its own published series.

Run `node scripts/build-eurostat-regions.mjs` to refresh the [region labels](../../../scripts/build-eurostat-regions.mjs) from Eurostat. The lookup provides names only. The API determines which regions exist in each snapshot.

### Waiting for data

An actual dataset visit can request values. Search and speculative navigation
cannot. A pending result is checked briefly, then the reader can check again.
If a saved version is due for a source check, keep showing it with the capture
date. An explicit snapshot stays fixed, including in the CSV and later pages.
No source check removes data.

## Geographic asset

The [map generator](../../../scripts/build-eurostat-map.py) uses the [world-atlas 2.0.2 country file](https://github.com/topojson/world-atlas) derived from [public-domain Natural Earth boundaries](https://www.naturalearthdata.com/about/terms-of-use/) at 1:50 million. It checks the input digest, projects Europe into ETRS89 / LAEA Europe (EPSG:3035) and simplifies shared borders together. It checks for overlaps before and after simplification and locates a label anchor inside each member. The unlabelled land silhouette gives context without drawing boundaries outside the EU.

This is a locator for national observations. The view omits distant overseas and Atlantic territories. Åland is grouped with Finland and Cyprus is shown as one island. These display choices do not change Eurostat’s published coverage, membership, values or flags. Greece uses Eurostat code `EL`.

Regenerate from the client root with GDAL’s `ogr2ogr` and Python 3.13. Only the small [generated asset](../../../src/features/eurostat/explorer/atlas/geography.json) and map components go to the browser. The client never downloads the world file, runs GIS code or requests map tiles.

```sh
mkdir -p tmp/clean
curl -fsSL https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json -o tmp/clean/world.json
uv run --no-project --python 3.13 --with shapely==2.2.0 --with pyproj==3.8.0 python scripts/build-eurostat-map.py tmp/clean/world.json
```

**Measured in this prototype** · The generated JSON is 49,210 bytes, or 19,975 bytes compressed with gzip. These are geometry sizes only. Map code loads on demand, with an early import on pointer entry or focus of the map control. In a fresh local chart view the geometry had no requests. The first map interaction loaded it once and the tab reused it on return.
