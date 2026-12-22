# Studies — implementation tracker

Flagship: „România dincolo de granițele administrative” (`/studii/populatia-si-mobilitatea-romaniei`), status
**web edition v1**. Architecture and rules: [README.md](README.md). Newest entries first in each section.

## December 21 web edition

The [Romanian web study](https://transparenta.eu/studii/populatia-si-mobilitatea-romaniei) has a dated first edition, share images and Markdown alternates. [Source review](source-review.md) records attribution and the limits on redistribution. No print edition or source archives are offered. The earlier preview and draft notes below are historical.

## December 20 web preview

The four-part study has eight chapters, an introduction and conclusions. Review the [web edition](https://dev.transparenta.eu/studii/populatia-si-mobilitatea-romaniei) on dev. Compare the article, methodology and demographic appendix with their `.md` versions. The old PDF is no longer offered. Manual approval and publisher reuse review are pending before production.

## December 13 editorial review

[Chapter 1](../../src/features/studies/content/populatia-si-mobilitatea-romaniei/chapters/01-unde-locuim.ro.mdx) links to the census histogram at `/sinteza#distributie`. The chart reuses the map histogram with the study’s 3,181 resident counts, one per UAT. Its table gives both UAT counts and resident totals. [Note 05](../../src/features/studies/content/populatia-si-mobilitatea-romaniei/methodology/05-istorie-și-distribuție.ro.md) explains the median and scales.

The introduction and chapters 2 and 3 explain migration, births and the age of children. [Note 07](../../src/features/studies/content/populatia-si-mobilitatea-romaniei/methodology/07-generații.ro.md) checks age groups against individual ages, births by maternal age against locality totals, and female populations across geographies. [Note 08](../../src/features/studies/content/populatia-si-mobilitatea-romaniei/methodology/08-migrație-și-populație-rezidentă.ro.md) reconciles the four years of INS estimates with Eurostat. The draft keeps statistical adjustments separate from migration. The existing PDF is unchanged.

## December 13 delivery

- [x] Generate HTML in the release image for both deployment hosts. Replicas read the packaged files. The study remains a draft.
- [ ] [Enable Cloudflare for eligible published study pages](../cloudflare-public-html.md#todo--static-delivery-for-published-studies). Start with the article. Keep Play dynamic. Publication and live cache changes require separate approval.

The [editorial procedure](../../src/features/studies/content/populatia-si-mobilitatea-romaniei/AGENTS.md) covers Markdown validation, static tables, phone checks and print handoff. The first HTML response includes the article and native source links. Interactive charts load near the viewport. The image includes the article, summary, methods and corrections for published editions. The server fills in the deployment’s public settings when serving them. Play renders each requested location separately. Downstream cache rules stay in place.

## December 12 web edition

The population study uses the full reviewed article, 22 visual summaries, Play, methods and errata. The five pages remain in draft. The December 12 PDF predates two web corrections. See the [edition notes](../../src/features/studies/content/populatia-si-mobilitatea-romaniei/edition/README.md) for routes and data updates.

## Original iteration plan

| # | Scope | State |
|---|---|---|
| 1 | Routes, registry, URL contract, heads, draft gate, start-up guard, studies sitemap (inert), chapter 2 sample with one figure, editorial shell design, docs | in review |
| 2 | Maps on the site's public map component (as the entity map), the studies as its layers; data extract pipeline (`scripts/studies/`; `public/data/studii/<slug>/v1/` only once published); chapter 1 opening map | next |
| 3 | Chapters 2–3: metropolitan coverage (administrative / statutory / Eurostat FUA switch), city vs surroundings change | |
| 4 | Chapters 4–5: demography, employment | |
| 5 | Chapters 6–7: journeys (observed vs inferred), migration and registration | |
| 6 | Chapter 8 (scenarios kept apart from observations); locality explorer | |
| 7 | „Verifică datele” links into Transparenta analytics (each tested), downloads + `Dataset` JSON-LD, markdown for agents | |
| 8 | Usability, accessibility, performance and factual review; launch checklist | |
| 9 | Technical analysis page for advanced readers (owner, 9 December 2026): a dedicated sub-page, apart from the article, with the standard techniques of population analysis as advanced charts. Scope in [To do: technical analysis page](#to-do-technical-analysis-page) | to plan |

## Decisions

- 2026-12-18 · Promoted: the visual summary (`/sinteza`) is the one-page stream from the `sinteza` prototype
  (variant `pagina`; `propunere` and `tabla` rejected as too dense and as one chart at a time). All 27 charts stay on
  one scrolling page under five theme tabs, each theme opening with its question and picture; follow-up charts sit
  under their main chart instead of in fold-out groups; a desktop column lists the theme's charts. Under each chart:
  „Vezi datele” (table), „Note și surse” (note, chapter and method links) and share. Eight warning sentences stay
  visible under their charts, taken word for word from the notes (`edition/caveats.ts`, tested). `#localitati` has a
  city search, boundary cards (Legea 246/2022 vs Eurostat 2021) and indicator tabs; picking a city keeps the reader's
  boundary where it has one. Unchanged: text, data, claims, anchors, tables without JavaScript, lazy charts.
  `scripts/check-study-delivery.mjs` changed selectors only (the landing laziness check now names the far charts,
  because d09 sits under metro). Open for the owner: whether the warnings stay visible, the chapter link's place, a
  phone chart picker, and `?grafic=` for shared links.
- 2026-12-08 · Owner: no „în lucru" in the article for now (contents, reading bar, chapter rows), and no greyed
  title or picture for an unwritten chapter: the design and layout are being settled. To revisit before publication.
- 2026-12-08 · Owner: a tenth chapter, 3 „România generațiilor"; the others from 3 on move down one (the written
  chapter is now 4, file `04-romania-metropolitana.ro.mdx`, anchor unchanged). Its picture is three generations (a
  child, a grandparent with a cane, a parent pushing a pram); chapter 2 takes back the suitcase-and-plane drawing,
  so the two never look alike. Its summary is a draft written here and needs the authors' wording.
- 2026-12-08 · Owner: nine chapters replace the eight (titles and summaries in `content/<slug>/index.ts`). The written
  chapter is now chapter 3 „România metropolitană" (file `03-romania-metropolitana.ro.mdx`, anchor unchanged); every
  other anchor changed, which is safe while the study is a draft. Chapter pictures: new drawings for 1 (homes of every
  kind), 2 (three generations and a suitcase), 5 (a small town around its clock tower), 6 (a crane and a factory) and
  8 (the end-of-locality sign); the city (3), the village (4), the bus (7) and the town hall (9) kept theirs. The
  contents list now uses CSS columns, so a two-line title no longer opens a gap in the other column.
- 2026-12-08 · Promoted: the article page is the „Sinteză" prototype (`study-page?v=sinteza`), built as generic
  components (`study-article-*`, `study-reading-bar`, `study-chapter-section`, `study-claim` with its card) plus the
  study's own `ARTICLE` (`content/<slug>/article/`: cover city, chapter pictures, highlights, pull-quotes), exported
  by the figures module so hydration waits for nothing new. The coverage figure is one server-rendered tabs view
  (the old static/interactive pair is retired). `?font=serif` was dropped. Measured, nothing needed changing: the
  article's server HTML under `yarn dev` is 38.5 KB gzipped (cover picture 9.6 KB of it); the study's figures-and-art
  module, bundled alone with esbuild as an estimate (a production build has no study chunk while it is a draft), is
  about 50 KB minified / 17 KB gzipped, a quarter of it the claim ledger; the cover geometry computes in about 15 ms
  (Node). The production build carries no draft text or code in `.output/public` and passes `build:validate`.
  Open: the highlights' predicates and the cover key are the study's words and need the authors' agreement before
  publication; English versions of them do not exist yet (the study is Romanian-only).
- 2026-12-08 · Owner: chapter pictures — option „Actual v2" (prototype `chapter-art?v=actual-v2`): today's
  32×16 three-ink style redrawn on one set of rules (shared ground line, one scale); ch6 a bus, ch7 a suitcase and
  plane, ch8 a town hall between dashed limits. Swapped into `CarteVignette` (`study-page.carte.art.tsx`), so
  Sinteză and Carte use it; the isometric options were not chosen. Key-figures band heading is „Câteva date
  interesante". The cover city's limit has no overdraw: buildings in front of it hide it.
- 2026-12-08 · Owner: key-figures band — option „Enunțuri" (prototype `key-figures?v=enunturi`): each share a
  self-explaining sentence naming the territory. No caveat paragraphs in the band; one asterisk links to the
  methodology section „Cum citim cifrele" (`STUDY_HOW_TO_READ_ANCHOR`, `StudyMeta.howToRead`), which carries them.
- 2026-12-08 · Owner: AI use is disclosed explicitly (AI Act art. 50(4)–(5); not relying on the human-review
  exemption). `StudyMeta.aiUse`: a notice under the byline, before the text, saying „generate cu inteligență
  artificială" (the regulation's verb, not „asistat") and naming Claudiu Constantin Bogdan as the person who
  checked the work and holds editorial responsibility; it links to „Cum am folosit inteligența artificială", the
  first section of the methodology page. Roles as the owner stated them: Codex ran the analysis; Claude wrote the
  text and the page; Claude and Gemini proposed designs, Gemini reviewed the register; the owner read and edited
  the text, checked the figures against the sources and reviewed the analysis. `content.test.ts` requires the
  account whenever an author is an AI. Not legal advice.
- 2026-12-08 · Owner: no badges over or beside a title („Ciornă”, „În lucru”); status is said in words
  (DESIGN.md §Draft and translation notices). Page design: owner picked Revistă + Carte, combined as prototype
  `study-page?v=sinteza`; the cover city is being redesigned separately (`city-scene`).
- 2026-12-08 · Owner: no site-wide „Lucrăm încă” band under `/studii` (drafts keep their own band); corrections live
  on a sub-page linked from the article footer (`/studii/<slug>/editii`, built); English interface labels inside a
  Romanian-only article stay as they are; source reuse terms stay a publishing gate; maps reuse the public map
  component (iteration 2); translations land last, then the work is pushed to `dev` at once to avoid catalog
  conflicts.
- 2026-12-08 · Second Codex `gpt-6.2-astra` (high) review of the build plugin and loaders, 7 findings, all fixed:
  the plugin's shortcut missed imports from other features, workers and asset URLs (now three layers, registered for
  workers, and an emitted draft asset fails the build); the hydration preload missed an encoded `/studii` path; two
  studies sharing a figure id would share its interactive view; the alias kept an encoded `/studies` segment;
  `?siruta=true` became SIRUTA 1; the error fallback remounted on every render.
- 2026-12-08 · Codex `gpt-6.2-astra` (high) code review, 11 findings. Fixed: draft chunks in the public build
  (catalog gate + `config/studies-drafts-plugin.ts`, verified by a manual grep of `.output/public`; no automated
  build-output test yet, see gaps); hreflang named on the Romanian page of an untranslated study; the `/studies`
  alias built from the decoded splat (now the encoded path; the query is still the router's reserialised
  `searchStr`, so repeated keys become one value, which no studies contract uses); hydration preload and render
  choosing different chapter languages, and a case-sensitive path match; counts typed into prose (`GEO.units` added, summaries reworded, a content test
  now rejects typed figures); the figure drawing `total − cores` (16,99%) instead of the surroundings claim (17,00%),
  declaring 4 of its 12 claims and omitting surroundings from its table; links dropping `?lang`; a failed interactive
  upgrade reaching the route error page; a single `?compara=` code dropped; the start-up guard as a blocklist (now an
  allowlist). Declined: an empty `<urlset>` instead of 404 for the studies sitemap under the crawl guard, because
  every other child sitemap answers 404 there.
- 2026-12-08 · SIRUTA codes are numbers in the explorer contract: the app's search codec quotes numeric-looking
  strings (`?siruta=%22179132%22` seen in the browser).
- 2026-12-07 · Design direction „Margine” (Fable, high): chapter rail in the left margin, prose on the reading
  measure, figures on the content column's full width. Prototypes stay local in
  `src/development/prototypes/studies/` (`/development/*`).
- 2026-12-07 · Owner approved the architecture (see README §Decisions): `/studii` + `/studies` 301; one long article
  page with anchors; explorer in search params (noindex variants); drafts gated by `status` + `import.meta.env.DEV`,
  work stays local until the owner deploys; static figures upgraded on view; Romanian only at launch with a noindex
  English twin; MDX prose with `<Figure>`/`<Claim>`; launch prep built inert (studies sitemap, CDN nomination,
  downloads after reuse check, markdown for agents).
- 2026-12-07 · Reviews: plan reviewed by Fable (hydration trick and env-flag gate rejected); code review by Codex
  `gpt-6.2-astra` at high; design by Fable at high.
- 2026-12-07 · Percentages print as the site does: `68,40%` (no space), two decimals for study claims.
- 2026-12-07 · Claim ids follow the research register, split by measure (`M01.residents`, `M01.domicile`,
  `M03.employees`, `M03.dwellings`; `.cores` = the 100 municipalities alone, from `metro100/shares.csv`).

## To do: technical analysis page

Owner request, 9 December 2026: a technical section on the study's data analysis, for advanced readers, on its
own page (like methodology and the explorer), where advanced charts can be shown without weighing on the article.
It should cover at least the standard techniques for studying a population. Not started; nothing is designed.

Candidate contents, to confirm with the owner and the research before any chart is drawn:

- **Age and sex structure**: population pyramids (the country, and by kind of territory: municipalities, their
  surroundings, the rest), median age, the ageing index, young, old and total dependency ratios, the sex ratio.
- **Components of change**: natural change and net migration side by side, crude birth and death rates, the rate
  of natural increase, the total fertility rate and age-specific fertility, life expectancy, infant mortality.
- **Migration and registration**: changes of domicile in and out, net migration rates, resident population against
  population by domicile.
- **Distribution and concentration**: density, the Lorenz curve with the Gini or Hoover index, the rank-size
  distribution of localities, urban and rural shares.
- **Over time**: cohorts followed between censuses; a projection only if the research produces one.
- **Method notes on the page**: age standardisation where rates are compared, small numbers, what each source
  counts (residence or domicile) and its reference date.

What it needs first:

- Every figure comes from the claim ledger, like the article's: the research must produce and verify these series
  before the page shows them. None exist in the register today.
- A decision on the page's place: a fourth sub-page (`pages` in `StudyMeta`, its own route and head), its name and
  where the article and the methodology page link to it.
- Chart forms the current figures do not have (pyramid, Lorenz curve, rank-size on a log scale): design them in
  the experiments worktree before they enter `dev`.

## Open questions for the owner

- Typeface: Fable recommends against a serif for studies (one family across the site). Confirm.
- Colour roles: the place roles (municipality, surroundings, rest) map to existing chart tokens today
  (`choropleth-5/3`, `chart-5`). Dedicated `--study-*` tokens, or keep the mapping? Roles not yet drawn by any
  figure stay unassigned.
- „Verifică datele” on a figure points to its row on the methodology page for now; iteration 7 links into
  Transparenta analytics. Agree the interim target.
- The feedback button covers the figure's right margin on desktop: how to fix it (proposal pending).
- Entry points: where is the study linked from at launch (landing, sidebar, entity pages, INS territory pages)?
- Authors and attribution: which names and roles appear on the study?

## Known gaps / to verify before launch

- AI notice, before publishing: (1) the „Ilustrațiile" paragraph names the cover city and the robot portraits,
  which only the Sinteză prototype shows; promote them or drop the paragraph. (2) The notice is on the page but
  not where the study is first seen elsewhere: the share card and description, and any social post or PDF. Art.
  50(5) asks for it at first exposure. (3) Keep the roles in `aiUse` true as the work changes: the next chapters
  and editions must be checked the same way the owner checked this one. (4) Optional: the Commission's EU icon for
  AI content (voluntary; a text label alone is allowed) beside the notice.
- The production page still puts an „În lucru” badge over unwritten chapters (`study-chapter-section.tsx`) and
  the explorer placeholder (`study-explorer-page.tsx`), against the no-badge rule of 8 December 2026. Replaced
  when the Sinteză design is promoted.
- `yarn i18n:extract` on `dev` rewrites ~25k catalog lines that are not ours (strings other sections never
  extracted, reference churn). It shipped with the studies push (owner, 8 December 2026); about 630 of those other
  strings still have an empty `ro` msgstr, which renders the English msgstr. The studies strings are translated.
- Draft-free public assets are checked by hand (`grep` in README §Drafts). Add it to `yarn build:validate` before a
  second study exists.
- Every `StudySource.reuse` is `unverified`: check each against the research `SOURCES.md` and the publisher before
  publishing or shipping downloads.
- Confirm the extracts' SIRUTA codes join `public/geojson/uat-2026-10-28.json` (boundary vintage).
- Budgets to set and measure on a production build: article HTML size, LCP/CLS/INP on mobile, JS before first
  interaction; landing start-up chunks unchanged.
- Playwright spec: a chapter deep link (`#anchor`) after hydration, a sidebar/theme toggle while figures are static,
  find-in-page over the prose.
- Markdown for agents must be generated at build time from the MDX (D3 forbids converting rendered HTML);
  `MARKDOWN_PAGE_PATHS` in `src/server/agent/representation.ts` needs a pattern.
- The built-server cache-header gate (`scripts/check-built-page-cache-headers.mjs`) probes `$slug` routes with a
  sample that has no `slug`; add one before nominating study pages for the CDN.

## Progress log

- 2026-12-08 · Production build measured against the pre-studies build: landing start-up 176 chunks / 1,487 KB raw /
  496 KB gzip (was 175 / 1,478 / 494; the difference is `study-index` and the route tree), no study text at
  start-up, no draft content in `.output/public`, every `/studii` address 404, `/studies/*` 301 with query kept.
  Codex review findings fixed (see Decisions); both new guards proven by mutation. `yarn run check` green; full
  Vitest 17,032 passed.
- 2026-12-07 · Iteration 1 built: routes, registry, contract, heads, gate, guard, sitemap, chapter 2 sample, tests
  (`content.test.ts`, `study-registry.test.ts`, `study-head.test.ts`, `studies-sitemap.test.ts`).
