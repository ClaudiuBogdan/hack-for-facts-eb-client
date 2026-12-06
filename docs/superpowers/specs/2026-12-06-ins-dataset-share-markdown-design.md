# INS dataset pages: share image and Markdown — design

Date: 6 Dec 2026 · Status: for the owner's approval · Pages: `/ins/seturi/$cod` (with or without a selection)

## Intent

The owner, 6 Dec 2026: "Can we work on the markdown and image generation for the ins page, like `/ins/seturi/POP107D?teritoriu=siruta%3A65342` or other sets. When sharing, I want to see a good, relevant image, and we should probably also include the markdown page for agents."

Today every INS dataset page shares the site's generic image (`/assets/images/share-image.png`). Its preview text is the INS name and the opening of the definition. `/ins/seturi/POP107D.md` answers a 307 to `/ins/seturi/POP107D.MD`, because the route's uppercase-code redirect catches the suffix.

Success:
- a shared link shows the series the reader was looking at: that place, that indicator, its latest value and its history;
- an agent can fetch the same page as Markdown, with the figures, the full series and INS's texts.

## Goals

1. **Share image.** Each INS dataset page gets a share image. It shows the page's own selection (territory, classifications, unit, cadence) in the approved layout C.
2. **Markdown.** Each INS dataset page gets a Markdown twin at `/ins/seturi/<CODE>.md` that keeps the page's query, with the content the owner approved.
3. **The `.md` address works.** It never redirects to `.MD`. A lowercase code lands on the uppercase `.md`.

## Non-goals

- Territory pages (`/ins/teritorii/$siruta`), the INS hub, comparisons and the catalogue. They keep the generic image and have no Markdown.
- Schema.org `Dataset` JSON-LD for INS pages.
- Restoring diacritics in INS names. INS publishes "Populatia dupa domiciliu", and the page shows the same.
- Any visible change to the page. The head gains only the image tags and, for a set without a selection, an explicit `robots: index,follow` (call 9).

## Anti-goals

These would make the work a failure even if it "worked":
- an image or Markdown whose numbers differ from the page's tiles and chart for the same URL;
- an image request that reads the API for a malformed code or selection, or puts such a value into a cache key or a log;
- page HTML that waits on the image (the image is its own request, drawn in the worker pool);
- a selection's Markdown that is indexable while its HTML page is noindex.

## Constraints

- **The 3 Dec share-image rules** (`2026-12-03-share-images-design.md`):
  - 1200×630, split theme, Inter;
  - big figures inside the centred square;
  - the brand column's foot empty for X's domain label;
  - text at least 22 px, files under 100 KB;
  - ids checked before anything else (an INS code by the sitemap's full key check, a SIRUTA code by its pattern);
  - the engine's 11-digit text guard;
  - `iv` versioning (`SHARE_IMAGE_VERSIONS`);
  - a static fallback, served `no-store`, for anything not drawn from complete data.
- **Language** (owner, 3 Dec): Romanian by default; English only when the page's URL has `lang=en` (`shareImageLang`), never from a cookie.
- **Markdown policy:**
  - D3, Markdown only from the route's own renderer;
  - D2, heavy sections only in the Markdown;
  - the Content-Signal header as on the other Markdown pages;
  - the head's `robots` carried over.
- **The worker bundle:** API code loads only when the family's request is admitted (`registry.ts` imports the adapter lazily).
- **Lingui:** the Markdown's text follows `entity-markdown.ts` (`translatorFor` + `msg`); every new id has its ro and en msgstr filled. The image's text follows the adapters' per-locale `TEXT` tables (`adapters/legal-act.ts`).

## Approaches considered

1. **A new family in the existing engine, plus a renderer in the Markdown registry (chosen).** The engine, theme, worker pool, cache and fallbacks already exist, and phase 2 of the 3 Dec plan lists INS datasets. The adapter reuses the route's reads, so the image matches the page.
2. **Images drawn ahead of time.** Rejected: about 1,900 sets × 3,200 territories × filters cannot be drawn in advance, and the data changes.
3. **A name-only card per set.** Rejected: it is not the "relevant image" asked for.

Layouts (round 2 sheet on real data, `agent-sessions/client-ins-share-20261206/design/round2/sheet.png`):
- A: columns, the 3 Dec plan; bars from zero flatten level series such as population;
- B: the page's look, the number beside the line;
- **C, chosen by the owner on 6 Dec ("Option c, full chart"):** the chart across the panel.

## What the owner decided

- **Image: layout C.** From top to bottom:
  - **Title:** the set's short name (`shortIndicatorName`, as on the territory page's rows, e.g. "Populatia dupa domiciliu la 1 ianuarie"). English names with `lang=en`.
  - **Subtitle:** the place, then the non-"Total" filters joined by " · ". The place is `comparisonPlaceName` plus its county ("Târgoviște, Dâmbovița"), or "România" without a territory.
  - **Chart:** an area line over the whole series at the cadence the page shows; a ring and a "maxim N" label on the highest point; a filled dot on the last point, with its value printed at the line's end; the first and last period under the axis.
  - **Figures** under a rule: Ultima valoare (value, "în <period>"), Maxim (value, "în <period>"), Set de date (the code).
  - **Brand column:** "Statistici INS", the latest period ("2026", "iul. 2026"), and "INS Tempo, <the source's last update>".
- **Image first, then the Markdown** (the owner's order of work).
- **Markdown content as drafted** (`design/md/POP107D-teritoriu_siruta_65342.md`):
  - **front matter:** title, description, url, canonical (the set without a selection), language, dataset, territory, periodicity, unit, source, source_updated, retrieved;
  - **H1:** the official name;
  - **a facts line:** code, domain, source and update date;
  - **Selecție:** each dimension and its chosen value, with the unit and cadence;
  - **Pe scurt:** latest, minimum, maximum and average, each with its period, as the page's tiles;
  - **the full series:** a table, oldest first;
  - **Definiție, Metodologie, Observații INS:** INS's texts, tags stripped;
  - **Linkuri:**
    - the page and the set without a selection;
    - the place's INS page, with a territory;
    - INS TEMPO (`insTempoDatasetUrl`);
    - how to change the territory (`?teritoriu=siruta:<cod>`);
    - `/llms.txt`.

## My calls (each open to correction; the builder check of 6 Dec settled 4–10)

The rule behind every call: **the image and the Markdown show what the page shows for the same URL**. When in doubt, the builder takes the page's own function, never the design drafts' logic. The drafts (`render-ins.tsx`, `draft-md.py`) pick the cadence by row count and drop null values, which the page does not do.

1. **Image address:**
   - format: `/ins/seturi/<CODE>/share-image.png?<the page's view keys>&lang=en&v=<source update>&iv=N`;
   - route file `src/routes/ins/seturi/$cod_.share-image[.]png.ts`, as the legal act's.
2. **The view keys** are the page's keys that change what it shows: `teritoriu`, `clasificari`, `unitate`, `frecventa`, `din`, `pana`.
   - Any other key is ignored and never reaches the cache key.
   - Syntax is checked before any read: the code by the sitemap's full key check, and the keys by the page's own parsers.
   - Whether a `clasificari` axis exists can be known only after the set is read. So an address the page itself refuses (the page keeps such keys visible and refuses the read: `parseSourcePins`, `resolveDetailSelection`, `resolveDatasetSeries`) gets the static image, `no-store`. `parseStatisticsDatasetDetailSearch` alone is not the gate: it drops only `frecventa`, `din`, `pana` and `perioada`.
3. **Same numbers as the page:**
   - the adapter runs the loader's reads (`fetchDatasetTier0`, `resolveDatasetSeries`), then the page's view (`deriveDetailSeriesView`) over the same `din`/`pana` window and `frecventa`;
   - the latest value, maximum, period and cadence are the page's tiles;
   - the chart draws the points the page's chart draws (the page keeps the last 200; `time-series.ts`).
4. **The latest figure** is the page's latest tile: its readable value, with the page's status word as the figure's note (for example provisional, as the page labels it). When the newest period has no value, the image uses the page's note too (`detail-body.tsx`). The Markdown's series table gets a status column only when a row has a status.
5. **States without a figure:**

   | Page state | Image | Markdown |
   |---|---|---|
   | Catalog-only set | Card with the name, place and "Setul există în catalog; valorile nu sunt încă publicate.", cached | The facts, Selecție and the INS texts; no "Pe scurt", no series |
   | Selection incomplete (`canDerive` false), source ambiguous, invalid or qualified, empty cell (`emptyReason`) | The same card, with the page's own short reason as its line, cached | The same sections, with the page's reason in words |
   | Selection the page refuses; failed or timed-out read | Static image, `no-store` | The route's existing failure answer |
   | Fewer than 3 values | No chart; the latest value as a figure (the parts' `drawable` rule) | As normal |

6. **Freshness:**
   - the head adds `v=<the set's source_last_update>` (YYYY-MM-DD) to the image address, so a new INS publication gives a new address;
   - the route takes `v` only in that shape, and it is part of the cache key;
   - when `v` differs from the date the read returns, the image is drawn from the read but served `no-store`;
   - otherwise it is cached as the entity's image is (`seconds: 86400`);
   - `iv` still bumps on pixel changes.
7. **Place name:**
   - `comparisonPlaceName(resolvedTerritory.nameRo).name`, then ", " and the county from `resolvedTerritory.parentNameRo`, with diacritics normalised;
   - `parentNameRo` is untyped in the client schema (`src/lib/ins/source-contract.ts`), so the builder adds it there;
   - without a territory: "România" / "Romania".
8. **Markdown wiring:**
   - `MARKDOWN_PAGE_PATHS` gains `/^\/ins\/seturi\/[^/.]+$/u`;
   - `markdown-response.ts` gains a `'/ins/seturi/$cod'` renderer that reads the loader data (`tier0`, `series`), with no extra reads;
   - `covers` is true when `tier0.dataset` is present;
   - the uppercase redirect needs no route change: once the path is listed, the suffix is stripped before routing, and `keepMarkdownSuffix` (`src/server.ts`) puts it back on the redirect;
   - the "full series" in the Markdown means every row of the page's `din`/`pana` window, not just the 200 the chart keeps.
9. **Indexing:**
   - `markdown-response.ts` treats Markdown as indexable only when the head has a robots meta without noindex, and the INS head has none today;
   - so the head of a set without a selection gains `robots: index,follow` (as /ngos and the entity pages have);
   - its Markdown is then indexable, as the other Markdown pages are under the owner's AI policy (search yes, answers yes, training no);
   - a selection stays `noindex,follow` in both its HTML and its Markdown.
10. **Markdown language:** Romanian by default, English with `lang=en` (`name_en`, `definition_en` and so on, falling back to Romanian where INS has no English).
11. **Chart text** sits at 22 px or more (the drafts used 21 px).

**Risk, measured during the build, not settled here:**
- The engine allows 2.5 s for the reads plus the draw (`service.ts`), and a selection can need up to 4 sequential reads.
- A crawler's first fetch may get the static image. It is `no-store`, so the next fetch draws.
- The builder measures the p95 on dev for the four fixture pages and reports it with the pre-push note. Raising the family's budget is a separate decision.

## Tests the builder writes first

Fixtures are trimmed from the design reads, and no literal has a run of 13 digits.

- **Adapter (fixtures):**
  - POP107D with Târgoviște (annual), POP107D without a selection, SOM101E (monthly) and SOM101F (percent);
  - for each, the model's latest, maximum, period and cadence equal what `deriveDetailSeriesView` gives the page;
  - English with `lang=en`;
  - a catalog-only set gives the card.
- **Route:**
  - a malformed code, SIRUTA or classification gives the static image with no read;
  - a selection the page refuses gives the static image, `no-store`;
  - an unknown key doesn't change the cache key;
  - a stale `iv` gives the static image, `no-store`;
  - a `v` that differs from the read's update date is served `no-store`;
  - `din`/`pana` change the drawn figures as they change the page's tiles.
- **Template:** under 100 KB; text ≥ 22 px; no chart under 3 values.
- **Head:**
  - `og:image` and `twitter:image` carry the selection, `lang` (only from the URL) and `iv`;
  - a failed read keeps the generic image.
- **Markdown:**
  - the sections in order;
  - the full series row count over the window;
  - a set without a selection is indexable;
  - a selection's response is noindex;
  - a catalog-only set and an incomplete selection print the page's reason;
  - `/ins/seturi/POP107D.md` answers 200 `text/markdown`;
  - `/ins/seturi/pop107d.md` lands on `/ins/seturi/POP107D.md`.

## Review and release

- **Review:** Codex `gpt-6.2-astra` high, read-only, web search off. This is the share-image project's rule (owner, 3 Dec).
- **Before the pre-push note:** CI's Build step runs locally.
- **Release:** dev through root. The owner promotes to prod, then tests a share (WhatsApp/Slack preview).
