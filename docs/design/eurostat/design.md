# Eurostat explorer

**Decision · 29 December 2026** — Use the [development gallery](../prototyping.md) for a Romanian comparison surface backed by real Eurostat samples. The standalone experiment established that small browser reads worked. This iteration puts them in the client’s actual shell with shareable selections. It creates no public route or backend dependency.

[Reader needs](ux.md) · [Explorer behavior and review](features/explorer.md) · [Domain model](../../../src/features/eurostat/) · [Prototype](../../../src/development/prototypes/eurostat/)

## Preview

Use the normal client development environment or start a local preview with the following command. The unused backend address keeps the prototype independent of deployed services.

```sh
VITE_APP_NAME=Transparenta.eu VITE_APP_VERSION=eurostat-local VITE_APP_ENVIRONMENT=development VITE_API_URL=http://127.0.0.1:39769 yarn dev --host 127.0.0.1 --port 4617 --strictPort
```

Open [the chart](http://127.0.0.1:4617/development/eurostat/explorer) or [the map](http://127.0.0.1:4617/development/eurostat/explorer?view=map). Press `/` to find an indicator or dataset. The page is local to Vite development. It uses Romanian Lingui source strings under the gallery’s extraction exception. A promoted page will need the client’s ordinary bilingual catalogs.

## Design choices

- **Decision** · Lead with the selected indicator, year and comparator. Keep the two values and difference beside the trend. Put the country ranking alongside the chart on desktop and below it on mobile. Let users select a peer directly in the ranking.
- **Decision** · Use the client’s controls and semantic colors. Pair color with series names and labels. Keep exact values and flags available without hovering. Use a focused catalogue dialog for discovery, leaving the comparison in place.
- **Decision** · Share the source-specific domain under `src/features/eurostat`. Keep UI experiments, the six sample payloads and catalogue in `src/development`. Do not route European series through INS conventions for territory, status or units.
- **Fact** · The [Statistics API](https://ec.europa.eu/eurostat/web/user-guides/data-browser/api-data-access/api-detailed-guidelines/api-statistics) supplies JSON-stat. On 29 December Chromium could read a filtered result and a constraint document. The English catalogue TXT lacked the required CORS header. These observations are endpoint-specific.

## How to scale

**Decision for the prototype** · Load the saved comparison data locally. Load the larger index only on demand. Keep refreshed figures in the tab’s query cache. Neither a shared query service nor scheduled ingestion runs here.

**Refresh boundary** · Use the canonical Eurostat request URL as the cache key. The 11 comparisons come from six requests. Refreshing a balance also refreshes debt. Total spending and revenue travel together, as do the four spending functions. Decode all the requested indicators before replacing any of them. A failed retry leaves the previous response available. Restore the whole group together. Switching away from a request cancels an unfinished read if it has no other observer.

**Proposal for promotion** · Fetch the [catalogue](https://ec.europa.eu/eurostat/web/user-guides/data-browser/api-data-access/api-getting-started/catalogue-api) after the two daily update windows. Store the original files and dated source responses, validate them and publish immutable compressed assets. Refresh both data and structure changes. Eurostat [does not retain previous observations as versions](https://ec.europa.eu/eurostat/data/web-services), so retain cited versions separately.

**Proposal for promotion** · Keep occasional bounded queries direct where privacy and browser policy allow. Use a first-party service for SSR, MCP, repeated custom slices and saved citations. Key by dataset, API version, language, canonical dimensions, time filters and revision. Merge identical in-flight requests, serialize misses across replicas, honor backoff and serve a labeled prior result on failure. Avoid an arbitrary URL proxy.

**Fact** · [Fair use](https://ec.europa.eu/eurostat/web/user-guides/data-browser/api-data-access/api-detailed-guidelines/asynchronous-api) considers concurrency, request count and extraction cost. There is no guaranteed requests-per-second allowance in the guide. Uncached SDMX requests can go asynchronous from 500,000 potential cells and be refused above five million. Statistics can return a deferred-response warning in JSON. Do not treat either as an empty result.
