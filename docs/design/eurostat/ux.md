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

**Next** · Evaluate Romanian search with real questions, then expand the most requested comparisons. Offer pinned citations and revision diffs before using refreshed figures in published studies. Regional comparisons require a reviewed NUTS vintage and geographic crosswalk.
