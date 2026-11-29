# Markdown for agents: two approaches compared (spike S1a, 2026-11-28)

The owner asked for both approaches to be tested before choosing (D3). Both ran on the same
dev server (`:3015`, branch `feat/seo-ssr-20261128` with S2's head) on five entity pages:
- Municipiul București, in RO and EN;
- Comuna Ciugud;
- Ministerul Finanțelor;
- `/entities/1`, which has no budget.

The sample outputs are in `markdown-spike-samples/`. Neither approach is committed.

## The two approaches

**(A) Converter over the HTML render.** The server renders the page as for a browser. A
converter (`node-html-markdown` 1.3.0: 12 packages, 2.5 MB) takes the content `<main>` and
drops nav, header, footer, buttons, svg and `aria-hidden` content. The head's title,
description and canonical become front matter, and the JSON-LD goes at the end. One generic
code path serves every page.

**(B) Markdown from the route's own data.** In `src/server.ts`, TanStack's server callback
receives the router after the loaders have run. For a route that has a markdown renderer, it
returns a markdown `Response` built from the loader data and the query cache, without
rendering React. It uses the client's formatters (`formatCurrency`, `formatNumber`), the
shared `formatEntityDisplayName`, the entity categories, and the head the route already
computed. Each route needs its own renderer: 148 lines for the entity page in the spike.

## What came out (Municipiul București, RO)

| | (A) converter | (B) route data |
|---|---|---|
| Size | 2.6 KB, ~660 tokens | 2.5 KB, ~630 tokens |
| KPIs | Fragments on separate lines: "Venituri / 2025 / 10,3 mld.RON / +1,72% YoY" | A table: indicator, exact value, change on the previous year |
| Financial evolution | **Lost.** The chart has no table in the HTML, so the output only says "Se încarcă harta..." | **A table for 2016–2026** (income, expenses, balance). The data was already loaded. |
| Expenses, subordinate institutions | Headings with no content: client reads today | Not yet. It could read them for agents only, or use D2's server reads. |
| Noise | The "Lucrăm încă" banner, the challenge promo, a `/src/assets/…` image path, empty FAQ headings ("### ") | None |
| Sources and units | A population link only | Budget source, INS population link, unit and price note, the ordonator-scope note |
| Links for agents | Whatever links the page has | The HTML page, the other language, other years, the parameter docs |
| Missing CUI | 404 (HTML) | 404 (HTML in the spike; markdown in the real one) |
| No-budget entity (`/entities/1`) | The page text, "N/A" fragments | "Nu există date de execuție bugetară pentru acest an." |

## Cost (dev server; a production build is needed for real numbers)

- **(A)** costs a full HTML render (TTFB ~0.4–0.6 s on dev) plus **18–43 ms** to parse and
  convert ~110 KB of HTML, per request.
- **(B)** costs the loaders (the same reads as the HTML) plus **0–2 ms** to write the markdown,
  with no React render. A whole markdown request takes ~0.34–0.46 s on dev, against
  ~0.45–0.6 s for the HTML.

## Correctness and safety

- **Privacy (C13).**
  - (A) cannot show more than the page shows.
  - (B) can, so each renderer needs a test that it prints only fields the page displays. The
    spike prints only what the page shows, and the trend series is the page's chart data.
- **Drift.**
  - (A) follows every UI change automatically, good and bad.
  - (B) has to be kept in step with the page, but uses the same head, formatters and words.
- **Data semantics.** Both inherit the page's semantics. The spike shows **2026 as a full
  year**, though it is partial today. The page's chart does the same. Both the markdown and
  the S3 HTML table must mark a partial year.
- **Words.** (A) reuses the page's translated text as it stands. (B) needs its own Lingui ids,
  about 25 per domain; the spike hard-codes them.

## Recommendation

A **hybrid**: one markdown endpoint, with two sources behind it.

1. **(B) for the data pages**, starting with this pilot. The entity page, and later each
   domain's main detail page, gets a `toMarkdown` beside its head builder. Agents get
   exact figures in tables, sources, units and links, at almost no server cost. This is
   what the plan's "dedicated renderer" meant.
2. **(A) as the fallback** for every other public page, once S3's semantic HTML is in
   (single `<main>`, banner out of the content, `data-agent-skip` on chrome, tables behind
   charts). Every page then answers `Accept: text/markdown` from day one, and its quality
   rises with each domain's HTML work. This needs the `node-html-markdown` dependency, or a
   small hand-written converter in its place.
3. Both sources share one wrapper:
   - `Vary: Accept`, `Content-Signal: search=yes, ai-input=yes, ai-train=no` and `x-markdown-tokens`;
   - the HTML response's status and cache headers;
   - `withDaNameScope` (`no-store` when a direct-purchase supplier is named);
   - a markdown 404 or 503 body when the page has none.

If only one is chosen, choose (B) for the pilot. (A) alone on today's HTML loses the
financial evolution and mixes in UI text.
