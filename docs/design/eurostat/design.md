# Eurostat explorer

The [explorer](../../../src/features/eurostat/explorer/) has two entry points. The `/eurostat` route reads the first-party API. The [development gallery](../prototyping.md) supplies saved observations for offline design review. The public route is marked noindex and has no navigation link during qualification.

[Full MCP coverage](mcp-coverage.md) · [Go-live plan](launch-plan.md) · [Reader needs](ux.md) · [Explorer behavior and review](features/explorer.md) · [Domain model](../../../src/features/eurostat/) · [Prototype](../../../src/development/prototypes/eurostat/)

## Preview

Use the normal client development environment or start a local preview with the following command. The unused backend address keeps the prototype independent of deployed services.

```sh
VITE_APP_NAME=Transparenta.eu VITE_APP_VERSION=eurostat-local VITE_APP_ENVIRONMENT=development VITE_API_URL=http://127.0.0.1:39769 yarn dev --host 127.0.0.1 --port 4617 --strictPort
```

Open [the chart](http://127.0.0.1:4617/development/eurostat/explorer) or [the map](http://127.0.0.1:4617/development/eurostat/explorer?view=map). Press `/` to find an indicator or dataset. The page is local to Vite development. It uses Romanian Lingui source strings under the gallery’s extraction exception. A promoted page will need the client’s ordinary bilingual catalogs.

## Design choices

- **Decision** · Start with the indicator, year and pair of values above a single chart or geographic map. The peer selector sits beside the comparison. Show the ranking below the visual by default. Keep interpretation, data, sources and other indicators in adjacent tabs.
- **Decision** · Use the client’s controls and semantic colors. Pair color with series names and labels. Keep exact values and flags available without hovering. Use a focused catalogue dialog for discovery, leaving the comparison in place.
- The two pages share controls, calculations, CSV and the lazy map. Only the gallery imports the saved observations. Its compact index is requested on demand.

## Published releases

Configure the client API base to point at the standalone server with Eurostat enabled. The [route](../../../src/routes/eurostat.tsx) obtains a small projection of 11 comparisons through `GET /api/v1/eurostat/explorer`. It reuses the SSR response through TanStack Query. A selected publication stays stable for the visit. The source tab checks for a newer publication and lets the reader decide when to switch. A link can pin the publication. CSV rows identify it.

**Catalogue before figures** · The catalogue can be published before any release with figures. An unpinned explorer request then gets a 404 with the code `CATALOGUE_ONLY`, and `/eurostat` shows the searchable catalogue under its own title. Any other failure shows an error with a retry. A pinned release without figures gets the recovery choice, never another release or the gallery's saved data. A visit to the page after a minute asks again whether figures are published.

The [search](../../../src/features/eurostat/explorer/search/) asks `GET /api/v1/eurostat/search` for the latest catalogue, whichever release the charts show. The first answer names a publication and the rest of that result list stays pinned to it. An empty search lists the whole catalogue a page at a time, and its first page carries the total. Text searches show only the number of rows listed. “Doar metadate” describes the named catalogue version, and a note appears when the charts use another one. Opening a newer release from the source tab also drops the cached searches. An official link opens the publisher's current table. No background browser request goes to Eurostat. See the [MCP plan](mcp-coverage.md) for what still needs qualification.

## Datasets outside the comparison

`/eurostat/$code` opens any other dataset with values in a [generic explorer](../../../src/features/eurostat/dataset/explore/). It shows one published series at a time and knows nothing about what the dataset measures:

- The opening series is a row the API returned, for Romania where there is one. It is never put together from codes that may not occur together, and the page says that it was chosen automatically.
- Codes are always printed. `codes.ts` adds a name only where a code means the same in every dataset.
- Places are listed without ranks or differences, and groups of countries are kept apart. Amounts in national currency and base-year indices are not set side by side.
- The map appears only for datasets with national data. Its classes are made from the one period shown.
- The address holds `dims` (one object of dimension to code), `from`, `to`, `period` and `view`. `publication` and `snapshot` pin the version, and every read sends the snapshot back.
- Filters on members and the period range are optional in the API. When they are refused, the page reads without them and applies the years itself.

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
