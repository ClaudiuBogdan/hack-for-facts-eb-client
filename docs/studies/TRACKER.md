# Studies — implementation tracker

Flagship: „România dincolo de granițele administrative” (`/studii/populatia-si-mobilitatea-romaniei`), status
**draft**. Architecture and rules: [README.md](README.md). Newest entries first in each section.

## Iterations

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

## Decisions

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
