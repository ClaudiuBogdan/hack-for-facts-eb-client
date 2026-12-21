# Working on România dincolo de granițele administrative

The Romanian web edition in this folder is the editorial source for the next web and print editions. Start with [the introduction](chapters/00-introducere.ro.mdx). The baseline is the corrected December web text. Older manuscripts and the 12 December PDF preserve earlier versions.

## Choose the file

| Editing | Where |
| --- | --- |
| Introduction, chapters 01–08, conclusions 09 | [chapters](chapters), one `.ro.mdx` file per section |
| Calculation, sources or limits | [methodology](methodology), one `.ro.md` file per note |
| Chart directory label, headline or static note | [visuals](visuals), one file per chart ID. [1990](visuals/1990.ro.md) is the explanation shown for that year. |
| AI disclosure and author credit | [ai.ro.md](ai.ro.md), in that order |
| Post-publication corrections | [errata.ro.md](errata.ro.md), newest entry first |
| Chapter directory and old links | [edition/structure.ts](edition/structure.ts) |
| Technical appendix | [edition/demography.ro.md](edition/demography.ro.md) |
| Title, subtitle, byline, reading time, publication metadata and registered sources | [index.ts](index.ts) and [national-findings.ts](national-findings.ts) |
| Dynamic chart explanations, calculations, controls, tables and drawing code | [findings](findings), [edition/synthesis](edition/synthesis) and [edition/visuals.tsx](edition/visuals.tsx) |

## Edit and review

1. Check `git status --short` in the client. Keep editorial changes separate from renderer or dataset changes. Review one chapter at a time. Use `git diff` for prose and `git diff --cached` for staged changes. A numeric correction deserves its own evidence and review.
2. Write in clear Romanian. Start with a question readers recognize. Explain the national finding, why it matters, what the sources count, and what remains unknown. Cover both urban and rural Romania. Distinguish residence from domicile, reported jobs from employed residents, and modelled access from actual journeys. Describe administrative scenarios without prescribing one.
3. Verify new claims in the research checkout under `experimental/romania-commuting-study`. Record the publisher, series or table, URL, year, geography, denominator, coverage, calculation and limits. Independently check consequential claims. Changes to a conclusion can affect the introduction, synthesis, methodology and [conclusions](chapters/09-concluzii.ro.mdx).
4. Preserve chapter filenames, note identifiers and chart IDs so shared URLs keep working. If changing a chapter title, update the directory title in `edition/structure.ts` too. Check fragments pointing at renamed subheadings. Keep note numbers in order within the methodology groups defined in `edition/support.tsx`.
5. Keep `errata.ro.md` empty until the first correction after publication. Store [draft review notes](../../../../../docs/studies/population-draft-corrections.ro.md) separately. Prepend each correction in the format below, using the current chapter number and method ID. Preserve earlier entries.

```md
## Titlul corecturii

Data corecturii · Ediția afectată

Valoarea anterioară, valoarea corectă, motivul și efectul asupra concluziilor.

> 5 | locuințe-și-muncă
```

## Chapter syntax

The reader uses a small Markdown subset. Blank lines separate paragraphs. Keep a paragraph on one line. Use `###` for subheadings, `**bold**`, inline code, numbered or bulleted lists and pipe tables. A standalone `<br />` inside a block keeps a paragraph break within a single citation group.

Open each numbered chapter with a short question ending in a question mark, then a blank line and a list of two or three findings starting with `- `. Keep citations and the method on that list. These two blocks form the “Pe scurt” summary. Keep the introduction and conclusions separate.

Copy adjacent citations with their paragraph. The source lines follow immediately, without a blank line. The method is the note filename without its numeric prefix and `.ro.md` suffix.

```mdx
Ce măsoară acest indicator?
> Metodă: generații
> [INS, POP105A](http://statistici.insse.ro/tempoins/index.jsp?ind=POP105A&lang=ro&page=tempo3)
```

- A registered source uses `> [source](POP105A)`. Link to a synthesis panel with `> [Vezi distribuția](?v=vizual#distributie)` under a standalone `<References />` block. An internal method uses `> [Calcul](?v=metoda#generații)`. An archive path is displayed as an archive reference. Place `<References />` above a list of links that stands alone.
- Keep a measurement such as `<Claim id="D05.net" display="102.249" />` intact while editing prose. The reader prints the registered value and checks the readable preview. Change the verified register and the preview together. Existing `W…` keys in [reviewed-values.json](edition/reviewed-values.json) preserve the display strings from the original client where a structured claim was unavailable. These keys stay fixed when moving text. They provide a transcription check only. Trace the sources on the paragraph before relying on them. Use a sourced claim for new measurements. The check does not cover every integer, chart note or method.
- Keep `<Explore />` and `<Comparison id="pop" />` or `<Comparison id="metro" />` on their own, separated by blank lines. They appear before the next passage. Only these markers and the documented syntax are supported. The reader does not execute JSX.
- Chart files use `#` for the menu label, `##` for the headline and optional `### Introducere` and `### Notă` sections. Keep `{count}`, `{median}` and `{mean}` where the data supply those values. Check the chart table against the underlying series when changing its interpretation.

## Verify the web edition

From the client root run `yarn dev` and open `/studii/populatia-si-mobilitatea-romaniei`. Check the edited section and its citations, `/metodologie` search, the affected `/sinteza` chart and table, `/editii` and the PDF link. Check narrow screens. Use [the data procedure](edition/README.md) only to refresh data. No regeneration is needed for writing.

```sh
yarn test src/features/studies src/development/prototypes/studies src/routes/studii
yarn run check
git diff --check
```

Check changed reading time and citation totals against the text before updating any expected counts. For renderer changes compare the previous and current text, destinations, numbers and tables, then run `NODE_ENV=production yarn build` and `node scripts/validate-build-output.mjs`. Preserve draft status. Publishing, uploading and changing the public PDF link are separate release steps.

## Print handoff

For the next print edition, freeze an approved client commit. Use its resolved text, references, methods, AI disclosure and relevant corrections to populate an editable print layout. Save a first proof. Manually place the vector map and selected print tables, tune breaks, running heads and page references, then export a fresh PDF. Record each insertion by chapter, nearby heading, asset version and data source so it can be repeated after reflow.

Correct wording and numbers in the editorial files first. Refresh the affected print passages, compare the export against the approved text and chart data, inspect pages at print size, and test links, diacritics and bookmarks. Record the commit, issue date, layout revision, page count and PDF checksum. Preserve previous editions. The current website build generates no PDF.

## Check the first response

Run `yarn studies:validate` after editing. This also runs in `yarn build:app`. The static alternatives in `edition/tables.json` are derived from the interactive tables. After an intentional change to a chart, check its numbers and links against the source, then update only that snapshot with `yarn vitest run src/features/studies/content/populatia-si-mobilitatea-romaniei/edition/chart-tables.test.tsx -u`. Review the diff before committing it with the chart.

With `yarn dev` running, run `node scripts/check-study-delivery.mjs http://127.0.0.1:3000` using the actual preview port. Check the first screen at phone width. The article, citations, methods, chart explanations, data tables, shared locality summary and corrections must work without JavaScript. Check the interactive controls and a direct link to a nested chart after hydration. Keep geography on Play.

## Generate and check a release

Run `NODE_ENV=production yarn build`, then `yarn build:validate`. The image build runs the same study validator and [HTML generator](../../../../../scripts/build-study-pages.ts). Keep the article, visual summary, demographic appendix, methodology and corrections in the same build as their assets. For corrections, rebuild and redeploy the image. Never edit generated HTML or regenerate it separately on each replica.

- This study, once published, produces five HTML files per language for each of the two deployment hosts. Check `.output/server/study-pages/<host>/<slug>/<edition>/<language>/` and its host manifest. The same image moves from development to production. Only the server can read these templates.
- Each template contains the readable text, links and asset references. The server inserts its public browser settings and optional head tags. Check a canonical URL without cookies, then check a dark-theme cookie and a shared Play URL. The latter two use request-time rendering. A missing file or failed checksum also falls back to request-time rendering.
- Keep the publication checks for date, history and source reuse intact. A draft generates no study files and must return 404 on all six routes (including the dynamic local explorer) in a production build. With only drafts the entire output directory is absent. A preview bundles the web edition for manual dev testing and generates static pages only for the dev origin. Follow the [preview procedure](../../../../../docs/studies/README.md#development-preview).
- When upgrading Nitro, check its Vite SSR entry and the packaged server directory against the generator and [reader](../../../../../src/server/study-pages.ts). Verify the HTML before hydration, including CSS and script URLs. Confirm the deployment’s public site and API settings and absence of server-only settings. Cloudflare activation is [tracked separately](../../../../../docs/cloudflare-public-html.md#todo--static-delivery-for-published-studies).

## Four-part edition

Edit the introduction, chapters 01–08 and conclusion 09 in `chapters/`. Keep the approved directory and December aliases in `edition/structure.ts`. The technical appendix lives in `edition/demography.ro.md`. Check its tables against INV-09 and keep the chart percentiles in `edition/lorenz.json` in sync. The PDF has a separate approval cycle.
