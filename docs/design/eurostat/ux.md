# Eurostat user needs

**Source** · The 29 December 2026 prototype brief asks for direct browser access, local discovery and comparisons that remain useful during an outage. There is no separate interview study. The jobs below are design hypotheses.

**Assumption** · A reader starts with a question about Romania. Start with a useful comparison and let them change one thing at a time. Make the underlying table easy to find for the reader who already knows its code.

| Reader | Job | What helps |
| --- | --- | --- |
| Journalist | Check a claim about Romania’s place in the EU | Signed values, rank direction, ties, reporting countries, same year |
| Public finance analyst | Compare expenditure with a peer | Explicit sector and unit, consistent series, downloadable data |
| Citizen | Find an indicator without knowing its English title | Romanian search terms and a short list of ready comparisons |
| Researcher | Check a figure or look beyond the short list | Dataset code, flags, source date, original table and exact filters |

**Decision** · The [first version](features/explorer.md) covers national annual indicators. It keeps the published EU aggregate separate from member rankings. A blank year stays blank even when a neighboring year has data. Membership in a catalogue never establishes that an observation exists.

**Decision** · An explicit refresh may send the requested dimensions and reader’s IP to Eurostat. Ordinary chart interactions and local search should work from the saved files. A shared selection must not imply a frozen revision of a live response.

**Next** · Compare the [illustrative searches](#romanian-discovery-review) with questions from readers before expanding the comparisons. Offer pinned citations and revision diffs before using refreshed figures in published studies. Regional comparisons require a reviewed NUTS vintage and geographic crosswalk.

## Romanian discovery review

**Illustrative examples** · On 29 December 2026 we compared the old and new rankings on the same saved catalogue using 118 hand-written search strings. This included accent pairs, inflections, common phrases, narrower measures and 24 code spellings (21 distinct products). This is a focused review, with no claim about overall relevance.

| Example | Previous first suggestion | Revised destination |
| --- | --- | --- |
| cheltuieli cu pensiile | All social protection expenditure | Pension expenditure as % of GDP, `tps00103` |
| pensionari | All social protection expenditure | Pension beneficiaries, `spr_pns_ben` |
| taxe și impozite | Total government revenue | National accounts tax aggregates, `gov_10a_taxag` |
| cheltuieli cu spitalele | All health expenditure | Expenditure by provider, `hlth_sha11_hp` |
| șomaj în rândul tinerilor | No result | Youth unemployment rate by sex, `tesem140` |
| rata șomajului / rata somajului | Rate chart only | Rate chart and the source catalogue, starting with `tps00203` |

**Decision** · A chart shortcut needs a title, an unambiguous product code or a reviewed name. Otherwise Enter moves to the result list. Keep the official dataset title visible. A table may require selecting the provider, tax type, age or unit in Eurostat. The catalogue suggests a place to investigate and does not guarantee a figure for every combination.

**Limits** · “Pensii” now lists spending, breakdowns by type and beneficiaries first. “Pensie medie” and “pensii private” have no direct match in this review. A failed search does not establish that the source has no such data. All 24 code examples kept their exact product first.

**Keyboard walkthrough** · Press `/` to open search. Enter or ArrowDown on a dataset query waits for matching results, then focuses the first row without opening an external page. Another edit or Escape cancels the pending move. With no matches the field keeps focus and the dialog offers search advice. In local Chromium, delaying the catalogue reproduced a lost Enter for “pensii”. After the fix, focus reached `tps00103`. Immediately replacing “pensii” with `GOV_10A_TAXAG` focused the new tax table. Escape returned to the search trigger.

## Search follow-up · 30 December 2026

**Examples from the same saved index** · These are illustrative questions, with no search traffic or participant data. The result is a starting point for the named measure. Confirm the unit, geography and period in the official table.

| Query | Earlier issue | Current first destination |
| --- | --- | --- |
| șomaj România 2024 | No match | Choose the unemployment chart for 2024 with the current peer |
| preț chirie | Land rental first, housing at position 31 | Housing rental index by dwelling type, `prc_hri_dwe_m` |
| venit mediu | Environmental taxes | Mean and median income, `ilc_di03` |
| salariu mediu | No match | Average full-time adjusted salary per employee, `nama_10_fte` |
| inflație | Food first | All-items HICP, `teicp000`. Use “rata inflației” for `tec00118` |
| speranța de viață | No match | Life expectancy by age and sex, `demo_mlexpec` |

**Interaction** · Romania or a year mentioned alongside a subject is visible in the results. Only a selected chart applies a single requested year. A context phrase requires an explicit choice. The official tables remain suggestions by subject, with separate geographic filters. Search keeps product codes intact. Choosing an indicator focuses the comparison, while Escape returns to the search trigger.

**Review limits** · In the repeated lookup check, all 24 spellings of 21 codes still ranked the exact product first. “Apă” now gives water products and “apărare” still offers defence spending. The catalogue remains a guide to official tables. “Salariu mediu brut” did not produce a match and “chiria” can surface arrears before a rental index. Multi-year comparisons still use the chart. The year shortcut accepts one distinct year.

**Phone walkthrough** · With Spain selected in 2025, “șomaj România 2024” moved keyboard focus to a row showing 5.4% and 11.4% with Spain’s definition flag. Selecting the row kept Spain and opened 2024. The education preview for 2025 showed two gaps and identified 2024 as the latest common year.

## Opening a dataset · 1 January 2027

A reader can open a catalogue result on Transparenta.eu, check its coverage, follow the source and return to the same search. Each result links to `/eurostat/$code` with the catalogue publication that answered the search. An unpinned address requests the current catalogue. Browser Back restores the query from `q`. An unavailable code or publication has its own missing-page state.

The page keeps the period, geographic codes and source update in view. A code in a catalogue never guarantees observations for each year. The original title stays beside its translation so readers can recognise the official table. A short description is visible when supplied. Longer text expands in place. The separate source line links to Eurostat and identifies the access date. Its disclosure contains the [reuse terms](https://ec.europa.eu/eurostat/help/copyright-notice), copyright, translation responsibility and original link. A translated title gets an explicit unofficial translation label.

- Use the selected release's `metadata.unofficialRo` in Romanian. Show the translated title and narrowest topic in search. Keep full paths, publication id and reuse terms in one disclosure. Store the return query in browser history so shared links carry only the dataset and release. English stays available in the original fields. The 47 exact-text title mappings remain a fallback for older servers. Never send text to a model from the browser.
- The API reads the catalogue capture from the matching flow file in the release manifest. For the first shared publication only, the client can also use its verified capture day, 1 January 2027, when served by the older API. All 7,771 main flows in that snapshot had matching DOI identifiers. The 11 Comext products use source links only. Future releases need explicit DOI evidence. The source update date is never used as the access date.
- Shared dev contains metadata only. For releases with values, the page reads one series at a time, keeping the publication fixed across filters, pagination and CSV. Codes are Eurostat’s own. It never aggregates rows or replaces absent values with zero.

The local preview read the shared catalogue. Browser checks included a Romanian title, the original English fallback, Back, a pinned result, narrow layouts and source disclosure. A separate local replay of the archived pilot file for `GOV_10DD_EDPT1` showed Romania’s `A / PC_GDP / S13 / B9` values of −9.2 in 2024 and −7.8 in 2025. Missing periods and an absent combination rendered differently. This check covers the client against the saved data. The pilot observations remain local.

### Dataset comparisons

A published dataset with a defined comparison opens the same chart, map, year
and peer controls as the main explorer. The dataset code determines the default
indicator. Choosing an indicator from another dataset updates the address and
keeps the release. The source tab gives the dataset title and coverage. Under
the table, opening all series fetches one filtered row at a time. A dataset
without a comparison keeps its own catalogue page and any available raw series.
A catalogue-only pin continues to describe exactly that older release.
