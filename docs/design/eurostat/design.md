# Eurostat explorer

**Decision · 29 December 2026** — Use the [development gallery](../prototyping.md) for a Romanian comparison surface backed by real Eurostat samples. The standalone experiment established that small browser reads worked. This iteration puts them in the client’s actual shell with shareable selections. It creates no public route or backend dependency.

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
- **Decision** · Share the source-specific domain under `src/features/eurostat`. Keep UI experiments, the six sample payloads and catalogue in `src/development`. Do not route European series through INS conventions for territory, status or units.
- **Fact** · The [Statistics API](https://ec.europa.eu/eurostat/web/user-guides/data-browser/api-data-access/api-detailed-guidelines/api-statistics) supplies JSON-stat. On 29 December Chromium could read a filtered result and a constraint document. The English catalogue TXT lacked the required CORS header. These observations are endpoint-specific.

## How to scale

**Production target** · Follow the [MCP plan](mcp-coverage.md) for queued full-product capture and publication. The browser refresh below is a prototype behavior only.

**Decision for the prototype** · Load the saved comparison data locally. Load the larger index only on demand. Keep refreshed figures in the tab’s query cache. Neither a shared query service nor scheduled ingestion runs here.

**Refresh boundary** · Use the canonical Eurostat request URL as the cache key. The 11 comparisons come from six requests. Refreshing a balance also refreshes debt. Total spending and revenue travel together, as do the four spending functions. Decode all the requested indicators before replacing any of them. A failed retry leaves the previous response available. Restore the whole group together. Switching away from a request cancels an unfinished read if it has no other observer.

**Proposal for promotion** · Fetch the [catalogue](https://ec.europa.eu/eurostat/web/user-guides/data-browser/api-data-access/api-getting-started/catalogue-api) after the two daily update windows. Store the original files and dated source responses, validate them and publish immutable compressed assets. Refresh both data and structure changes. Eurostat [does not retain previous observations as versions](https://ec.europa.eu/eurostat/data/web-services), so retain cited versions separately.

**Proposal for promotion** · Serve public UI, SSR, MCP and saved citations from the same first-party production publications. Keep browser-direct reads in development. Key by dataset, API version, language, canonical dimensions, time filters and revision. Merge identical in-flight requests, serialize misses across replicas, honor backoff and serve a labeled prior result on failure. Avoid an arbitrary URL proxy.

**Fact** · [Fair use](https://ec.europa.eu/eurostat/web/user-guides/data-browser/api-data-access/api-detailed-guidelines/asynchronous-api) considers concurrency, request count and extraction cost. There is no guaranteed requests-per-second allowance in the guide. Uncached SDMX requests can go asynchronous from 500,000 potential cells and be refused above five million. Statistics can return a deferred-response warning in JSON. Do not treat either as an empty result.

## Geographic asset

The [map generator](../../../scripts/build-eurostat-map.py) uses the [world-atlas 2.0.2 country file](https://github.com/topojson/world-atlas) derived from [public-domain Natural Earth boundaries](https://www.naturalearthdata.com/about/terms-of-use/) at 1:50 million. It checks the input digest, projects Europe into ETRS89 / LAEA Europe (EPSG:3035) and simplifies shared borders together. It checks for overlaps before and after simplification and locates a label anchor inside each member. The unlabelled land silhouette gives context without drawing boundaries outside the EU.

This is a locator for national observations. The view omits distant overseas and Atlantic territories. Åland is grouped with Finland and Cyprus is shown as one island. These display choices do not change Eurostat’s published coverage, membership, values or flags. Greece uses Eurostat code `EL`.

Regenerate from the client root with GDAL’s `ogr2ogr` and Python 3.13. Only the small [generated asset](../../../src/development/prototypes/eurostat/atlas/geography.json) and map components go to the browser. The client never downloads the world file, runs GIS code or requests map tiles.

```sh
mkdir -p tmp/clean
curl -fsSL https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json -o tmp/clean/world.json
uv run --no-project --python 3.13 --with shapely==2.2.0 --with pyproj==3.8.0 python scripts/build-eurostat-map.py tmp/clean/world.json
```

**Measured in this prototype** · The generated JSON is 49,210 bytes, or 19,975 bytes compressed with gzip. These are geometry sizes only. Map code loads on demand, with an early import on pointer entry or focus of the map control. In a fresh local chart view the geometry had no requests. The first map interaction loaded it once and the tab reused it on return.
