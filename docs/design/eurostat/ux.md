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
