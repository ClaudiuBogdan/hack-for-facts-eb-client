# Studies

Long-form, data-driven publications by Transparenta.eu: a narrative article, a methodology page and a locality
explorer per study, every number traceable to its publisher. The first is „România dincolo de granițele
administrative” (`populatia-si-mobilitatea-romaniei`). Progress and open questions: [TRACKER.md](TRACKER.md). Visual
rules: `DESIGN.md` §Editorial & long-form (Studies).

## Decisions (owner, 7 December 2026)

| Area | Decision |
|---|---|
| Addresses | `/studii`, `/studii/<slug>`, `/studii/<slug>/metodologie`, `/studii/<slug>/exploreaza`, `/studii/<slug>/editii`. `/studies/*` answers 301 to the same path under `/studii`. Slugs are Romanian and never translated. |
| Article | One long page per study; each chapter is a section at a stable Romanian anchor (`#romania-metropolitana`). Never rename an anchor after publication. |
| Languages | English is the same address with `?lang=en` (the site's rule). Romanian ships first: while a study has no English chapters, its `?lang=en` twin shows the Romanian text with `lang="ro"`, a notice, and is `noindex,follow` with no hreflang. |
| Explorer | The selection lives in search keys (`?siruta=…&compara=…`). A selection is a view-state variant: `noindex,follow`, no canonical (D1, `docs/seo-agent-readiness.md`). Only the bare explorer is indexed. No per-locality pages: those searches belong to `/entities/$cui` and `/ins/teritorii/$siruta`. |
| Drafts | Work stays on local `dev` and ships when the owner deploys it. `status` in `registry/study-index.ts` is the only switch: a draft answers 404 in every production build (the deployed `dev` included) and renders only under `yarn dev` (`import.meta.env.DEV`, as `/development` does). No environment variable. `/studii` itself answers 404 when no study is visible. |
| Prose | MDX, one file per chapter per language, with a fixed set of components. Interface text is Lingui; a study's own words (titles, summaries, captions, sources) are `{ ro, en }` records beside its MDX. A recorded exception to "all text in Lingui" (DESIGN.md decision log). |
| Interactivity | Prose hydrates normally. Every figure has a static view rendered on the server; its interactive view loads when the figure nears the viewport and replaces the static view in the same box. |
| Editions and corrections (8 Dec) | Every study has `/studii/<slug>/editii`: its history newest first (`StudyMeta.revisions`). A correction is a new dated entry naming the claims it changed, never an edit of an old one. The article's footer ends with a colophon (edition, date) linking to it. |
| Site notice (8 Dec) | The site-wide „Lucrăm încă la această pagină” band does not show under `/studii` (`page-notice-scope.ts`): a published study is verified and edition-dated, and a draft carries its own draft band. |
| English labels (8 Dec) | Interface labels stay in the reader's language inside a Romanian-only article; no `lang` overrides on them. |
| Maps (8 Dec) | Study maps reuse the site's public map component, as the entity page map does, rather than a studies-only map; the studies become layers that map can show. |
| Prepared, inert until launch | Studies child sitemap (`/sitemap-studii-1.xml`, published studies only), CDN cache nomination of published pages, downloads with `Dataset` JSON-LD (after the reuse check), Markdown for agents from validated passages. |

## First publication

The population study is a web-only edition dated 21 December 2026. See the [editorial source review](source-review.md) for reuse constraints. When changing a source, verify the publisher, period, link and permitted use again. Keep the publication gate active and check the article, source credits, Markdown and sitemap on both hosts before promoting the exact dev image. Do not expose the historical PDF.

## Development preview

Set the same status in the lightweight registry and the study metadata. A `draft` is local only. A `preview` is an explicit opt-in to bundling the study for manual review. It requires both `VITE_APP_ENVIRONMENT=development` with `VITE_SITE_URL` set to `https://dev.transparenta.eu` or the Chronos dev alias `https://dev-chronos.transparenta.eu`. Only these dev hosts get preview HTML. The production configuration returns 404. Preview assets travel in the image, so never use this stage for confidential material or promote this image to production.

The preview stays out of the sitemap and has no indexable alternate or structured data. Test the article, source links, mobile navigation, charts and Play before requesting approval for production. The web edition stands alone. Leave `printEdition` unset until a matching PDF is separately approved.

The article, methodology and demography appendix support `.md` and `Accept: text/markdown`. They use the same validated passages and source links as HTML. Published Romanian pages advertise those URLs. Publication also requires the source reuse checks, a publication date and edition history.

## Sharing the population study

The six pages, catalogue, eight chapters and five synthesis tabs each have a 1200 × 630 PNG. Edit [the card text](../../src/features/studies/content/populatia-si-mobilitatea-romaniei/share-art.ts) or the study artwork, run `yarn build` then `yarn studies:cards` with Playwright Chromium installed and review the PNG diff. Rebuild before release so the asset URLs include the new hashes.

Use the copy button for a chapter or chart. It keeps the exact fragment and sets `capitol` or `tema` for preview crawlers, which never see fragments. The original pages remain the search targets. A chart shares its theme’s card. Run `node scripts/check-study-cards.mjs <site-origin>` to verify the initial HTML, images and tab navigation.

## Population study web edition

The [December edition](../../src/features/studies/content/populatia-si-mobilitatea-romaniei/edition/README.md) uses the article route, `/sinteza`, `/play`, `/demografie`, `/metodologie` and `/editii`. The old `/exploreaza?siruta=57706` links redirect to `/play?loc=57706`. Play also accepts county and metropolitan selections. Only the bare pages are candidates for indexing after publication.

The catalogue can supply a separate view loader for each page. The article composes the reviewed passages and the two inline comparisons in chapter MDX. Keep the text, source IDs, corrections and per-passage methods together when updating the web edition. The full charts load on the visual summary page. The territorial dataset loads on Play.

## Code

```
src/routes/studii/                      thin route files (eager) + *.lazy.tsx components
  route.tsx                             404 while no study is visible
  index.tsx                             catalogue
  $slug/route.tsx                       404 for an unknown slug or a hidden draft
  $slug/{index,sinteza,play,demografie,metodologie,exploreaza,editii}.tsx
src/routes/studies.$.tsx                301 → /studii/*
src/features/studies/
  registry/study-index.ts               slugs and statuses: one literal status constant per study
  registry/study-types.ts               StudyMeta, StudyChapter, StudyClaim, StudySource, LocalizedText, localized()
  registry/study-figure-types.ts        StudyFigureDefinition (static view, interactive loader, table), StudyArticleArt
  registry/study-catalog.ts             each study's bundle (content, figures, chapter glob) behind its status
  lib/studies-route-contract.ts         explorer search contract (lazySchema)
  lib/study-head.ts, study-route-head.ts  heads: indexing rules, Article/WebPage + BreadcrumbList JSON-LD
  lib/study-page-loader.ts              what loaders return; the article's hydration preload
  lib/study-chapter-content.ts          chapter files, the article's one language, preload/read cache
  lib/study-figures.ts                  figures module preload/read cache
  lib/study-format.ts                   numbers and dates in the reader's language
  components/                           pages and editorial primitives (Figure, Claim, sources, notices)
  components/study-article-*.tsx        the article: cover, contents, end; study-reading-bar, study-chapter-section
  content/<slug>/index.ts               STUDY (metadata), CLAIMS, SOURCES
  content/<slug>/chapters/<id>.<ro|en>.mdx
  content/<slug>/figures/               FIGURES registry, static and interactive views, their data; re-exports ARTICLE
  content/<slug>/article/               ARTICLE: cover picture, chapter pictures, highlights, pull-quotes, their words
```

### Keeping the landing light

Every route file's eager part is in the code every page loads (`docs/route-contracts.md`). The studies routes keep
only `beforeLoad`, `validateSearch` (a lazy schema), `head`, `headers` and a loader that imports its work. The
start-up guard (`src/routes/-route-tree-weight.test.ts`, family `studies`) is an allowlist: only
`registry/study-index.ts`, `registry/study-types.ts`, the route contract and the head builders may be reachable at
start-up; any other studies module, a new one included, fails it. Measured on 8 December 2026 against the build
before studies: the landing loads one more chunk (`study-index`, 402 bytes) and about 6 KB more route tree.

### Drafts are not in the public assets

A 404 is not enough: the deployed `dev` is a production build, and a draft's chunks would still sit in
`.output/public`. Two layers keep them out:

- `study-catalog.ts` holds each study's bundle (its content module, figures module and chapter glob) behind
  `<STATUS constant> !== 'draft' || import.meta.env.DEV`. Both are known when the bundle is built, so a
  production build drops a draft's branch: no code references the draft.
- That alone still emits the chunks the bundler discovered, unreferenced but served (measured 8 December 2026).
  `config/studies-drafts-plugin.ts` therefore works in a production build, reading `STUDY_INDEX`, the same switch:
  it sends any import that lands under a draft's `content/<slug>/` to one empty module (from any feature, workers
  included), empties any draft module that reaches the graph another way, and fails the build if an emitted asset
  (`new URL(…, import.meta.url)`, `?url`) comes from a draft folder. `yarn dev` is untouched.
- `public/` is copied verbatim and no plugin sees it: a draft's data never goes there (see Data extracts).

A new study copies the pattern: its own status constant in `study-index.ts`, its own gated entry in the catalog.
Use production mode explicitly when the local environment sets `NODE_ENV=development`. Lingui also excludes draft study folders from the shared catalogs.

```bash
NODE_ENV=production yarn build
yarn build:validate
grep -rlaE "dincolo de granițele|M01\.residents" .output/public   # no output while the study is a draft
```

### Delivery target for published studies

Readers should see the article in the first HTML response and be able to read it with JavaScript disabled.
Use JavaScript for interactions such as opening a citation, filtering a table or exploring a map.
This is the target for published editions. The current server rendering and hydration behaviour is documented below.

Keep Markdown as the editorial source. At build time, validate claims, links and references, then pre-render
the public pages for each available language. Cache only public, non-personalized HTML by edition and language.
Refresh affected pages when a correction ships. Keep drafts out of production HTML, assets and caches.

| Page | What readers get immediately | What loads on demand |
|---|---|---|
| Article | Full text, chapter anchors, accessible source links and static inline figures | Citation popovers and reading controls |
| Visual summary (`/sinteza`) | Explanations, captions and static chart or table alternatives | Interactive charts as they approach the viewport, with the static view retained on failure |
| Demographic appendix (`/demografie`, optional) | Age, residence and cohort tables, Lorenz curves and reference links | No JavaScript required to read the analysis |
| Methodology (`/metodologie`) | Methods, calculations, sources and stable section links | Search and filtering |
| Local explorer (`/play`) | Page context and the selection from the shared URL | Geographic data and map controls only on this route |
| Corrections (`/editii`) | Dated corrections and links to the affected passages | No dedicated interactive bundle needed |
| PDF | A link to a versioned edition on S3/CDN, prepared from the same approved text with its own print layout | PDF bytes when the reader opens the file |

Verify a production-equivalent preview on mobile. Disable JavaScript and follow a chapter link and a source link.
With JavaScript enabled, confirm the article loads no explorer data or full chart bundle, then open a chart
and a shared locality link. Check that the first screen stays readable while the controls load.

### Rendering and hydration

- The loader preloads the requested view. For the article it also loads each chapter’s MDX and, for the default layout, the study’s figures. The server renders
  the whole study: prose, numbers, static figures, captions, sources and table alternatives.
- In the browser the router hydrates without running loaders and waits only for route chunks
  (`@tanstack/router-core` `ssr-client`). The article's lazy component therefore carries a `preload`
  (`preloadStudyPageForHydration`) that loads the same chapters and figures before hydration, read from the address
  and `<html lang>`. Without it, hydration would suspend on the prose.
- One language per article (`articleLocale`): English only once every written chapter has an English file,
  Romanian otherwise, never a mix. The loader, the hydration preload and the page all use it, so they load the
  same files.
- Figures: `StudyFigure` renders the static view; once the figure is within a screen of the viewport, it renders
  the interactive view inside `Suspense` with the static view as the fallback. Nothing blanks or moves. An error
  boundary keeps the static view if the interactive chunk fails to load or throws.
- The default article (`study-article-page.tsx`, the owner's pick of 8 December 2026, prototype `study-page?v=sinteza`):
  cover beside the study's picture, one sticky reading bar (contents popover, reading progress), the contents with
  one pixel picture per chapter and the AI notice, the highlights band, the chapters, the explorer call and the end
  rows. What is the study's own around its text (the cover picture, the chapter pictures, the highlights, the
  pull-quotes) is `ARTICLE` (`StudyArticleArt`), exported by the study's figures module: that module is already
  preloaded with the article, so none of it adds a lazy load that hydration would wait for. Generic components
  never import a study's content; they read `ARTICLE` through `useStudyArticleArt()`.
- A number in the prose (`<Claim>`) is a link to its methodology row on the server; with script a plain click opens
  its card (measure, period, count, limits, sources) in a popover.
- Links between studies pages keep `?lang` and drop any other view state (`keepStudyLanguage`).
- Ruled out (Fable review, 7 Dec): keeping chapters as dehydrated server HTML until they scroll into view. Any update
  above a suspended boundary (theme, sidebar, Clerk loading) replaced the server HTML with the fallback, and clicks
  inside were dropped (React 19.2.8 experiment).
- Loader data carries metadata, claims and sources only. A figure's data comes from its own module or from a
  versioned extract file, never from loader data (it would be written into the HTML twice).

### Indexing

`buildStudyHead` (`lib/study-head.ts`) wraps `buildRouteHead`:

- a draft is `noindex,follow` everywhere;
- a published study's Romanian page is indexed, with canonical, `Article` (or `WebPage`) and `BreadcrumbList`;
- an untranslated study's English twin is `noindex,follow`, and neither language's page names hreflang alternates
  (`translated` means "has a complete English edition", whatever the reader's language);
- an explorer selection is `noindex,follow` (D1). SIRUTA codes are numbers in the contract, so the app's search
  codec writes `?siruta=179132`, not a quoted string.

## Content rules

- **Numbers come from the claim ledger.** A chapter prints a number only through `<Claim id="…" />`; a figure names
  the claims it draws. Claim ids are the research register's (`M01`, `M03`…), split by measure (`M01.residents`,
  `M01.domicile`). Counts are claims too (`GEO.units`, 1,255 authorities). `content.test.ts` checks each share
  against its numerator and denominator, that every claim and figure names listed sources, that the description
  fits 160 characters, and that no decimal, thousands separator, percent or "milioane" is typed into prose,
  titles or summaries. A law's number, a date and the law's own "100 de municipii" are not measurements.
- **Copy the register, never compute a new finding here.** The source of truth is the research repository
  (`hack-for-facts-eb-scrapper/experimental/romania-commuting-study`: `metro100/facts.md`, `synthesis/citations.md`,
  `synthesis/audit.md`). Unfinished research stays out. Each fact's wording rules travel with it (for example M01:
  residents and domicile in separate sentences, the difference is not growth, the lists are not association
  membership).
- **Keep the distinctions explicit**: resident vs registered domicile; statutory territory vs functional urban area;
  observed journeys vs inferred mobility; employment location vs employee residence; school location vs pupil
  residence; missing vs zero; historical vs current.
- **Sources carry reuse terms.** `StudySource.reuse` is `unverified` until checked against the research's
  `SOURCES.md` and the publisher. A study cannot be published, and no download ships, while a source is unverified
  (`content.test.ts`).
- **Publishing** is a commit: set the study's status constant to `'published'` in `study-index.ts` and `status`
  in its `STUDY`, set `publishedAt`, and make sure no chapter is still unwritten.

## Data extracts (next iterations)

Large data (all 3,181 local authorities, map geometry) will be compact, versioned extracts generated by a
reproducible script (`scripts/studies/`) from the research repository, written to
`public/data/studii/<slug>/<edition>/` with a manifest (source ids, hashes, licences). `public/` is published as is,
draft or not, so the script writes a study's extracts there only once the study is published; a draft reads them
from a non-public location under `yarn dev`. No runtime code reads the
research checkout. An edition folder is immutable once deployed: it gets a year-long immutable cache rule in
`nitro.config.ts` (as `/geojson/**` has), so a correction is a new edition, never an edited file.
