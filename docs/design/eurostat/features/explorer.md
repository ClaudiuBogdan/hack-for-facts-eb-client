# Romania in the EU

**Owner** · Client statistics and visualization. [Reader needs](../ux.md) · [Local setup and architecture](../design.md)

## Reading the comparison

**Decision** · Start at `/development/eurostat/explorer` with Romania and the published EU-27 aggregate. Show the balance with its source sign. A negative value means net borrowing. Eurostat’s [ESA general government measure](https://ec.europa.eu/eurostat/cache/metadata/en/gov_10dd_esms.htm) differs from the national cash execution measure.

**Decision** · Compare observations in the same year, unit and statistical definition. When no year is specified, use the latest common year. A deliberately selected gap must remain visible. Show the number of member states reporting, use competition ranks for ties and exclude the EU aggregate. Report Romania minus its peer in percentage points, or index points for purchasing power.

## Selection and discovery

**Decision** · The shareable fields are `indicator`, `peer`, `year` and `view`. Use `view=map` for the geographic map or omit it for the chart. For example, [education spending versus Poland in 2024](http://127.0.0.1:4617/development/eurostat/explorer?indicator=GF09&peer=PL&year=2024) selects a COFOG function. The search dialog, hover state and an optional live response are private to the tab. A new tab opens with the saved sample.

**Decision** · Start with an immediately legible chart, then offer the complete index on demand. Searching for “șomaj” should lead to the unemployment comparison. A product without a reviewed comparison opens its official table. The original standalone experiment included a raw dimension-code form. Keep that in the experiment until dimensions have readable labels and the app can distinguish valid joint selections from individual codes.

**Decision** · The page renders from the sample on the server. An explicit refresh makes one credential-free direct request, with no referrer. While it runs, leave the prior figures visible. Adopt the response only when every indicator it carries passes validation. Include the dataset identifier, retrieval date, source update and status flags in the CSV. Preserve every member and the published aggregate.

### What a shared link preserves

**Decision** · The link carries the selection. A fresh page opens the saved sample. If the link omits the year, the latest common year can differ between the sample and the refreshed version. To share the exact figures after refreshing, send the CSV. It covers the displayed indicator for all available countries and years, with the version in the `copy` column. A failed retry leaves the previous successful version available for export. The change count covers the current indicator, per country and year, so a change to both a value and its flag counts once.

## Data contract

**Fact** · The [sample files](../../../../src/development/prototypes/eurostat/fixtures/) are Eurostat Statistics responses retrieved on 29 December 2026. Each requests annual data from 2015 for the 27 member states and `EU27_2020`. The latter is Eurostat's aggregate. Every dataset retains its own update date and flags.

| Dataset | Selections | Display |
| --- | --- | --- |
| [gov_10dd_edpt1](https://ec.europa.eu/eurostat/databrowser/view/gov_10dd_edpt1/default/table?lang=en) | S13, B9 and GD | Balance and consolidated gross debt, % GDP |
| [gov_10a_main](https://ec.europa.eu/eurostat/databrowser/view/gov_10a_main/default/table?lang=en) | S13, TE and TR | Spending and revenue, % GDP |
| [gov_10a_exp](https://ec.europa.eu/eurostat/databrowser/view/gov_10a_exp/default/table?lang=en) | S13, TE, GF02, GF07, GF09 and GF10 | Defence, health, education and social protection, % GDP |
| [ilc_peps01n](https://ec.europa.eu/eurostat/databrowser/view/ilc_peps01n/default/table?lang=en) | Total age and sex | Risk of poverty or social exclusion, % population |
| [une_rt_a](https://ec.europa.eu/eurostat/databrowser/view/une_rt_a/default/table?lang=en) | Sex total, ages 15–74 | Unemployment, % labour force |
| [tec00114](https://ec.europa.eu/eurostat/databrowser/view/tec00114/default/table?lang=en) | GDP, VI_PPS_EU27_2020_HAB | GDP per capita in purchasing power standards, EU-27 = 100 |

**Fact** · The captured [English table of contents](https://ec.europa.eu/eurostat/api/dissemination/catalogue/toc/txt?lang=en) contains 10,641 product placements. Grouping by code yields 7,752 distinct products. The [metabase](https://ec.europa.eu/eurostat/api/dissemination/catalogue/metabase.txt.gz) lists RO for 6,459 products and both RO and EU27_2020 for 4,612. Country filters check geographic codes, never joint availability. The catalogue’s end date can exceed the last comparable year.

**Decision** · Keep the official title and code, all topic paths and separate Romanian aliases. The compact catalogue pairs product rows with a path dictionary. Each row holds code, title, type, data and structure dates, first and last periods, source count, path indices and a geography mask (1 for RO, 2 for EU27_2020). Refresh both files together and check duplicates before replacing the sample.

## Review cases

- The opening comparison shows −7.8% and −3.1% for 2025, a −4.7 percentage point gap. Romania ranks 27th of 27 by descending balance.
- Education defaults to 2024 at 4% versus 4.7%. Romania’s 2025 result is absent. In 2025 public revenue has 26 reporting members.
- Romanian GDP per capita in PPS is 79 in 2025 and provisional. Display the flag and use index points for differences.
- A zero plots at zero. Missing values and breaks interrupt a line. Source flags remain recoverable in the table or export.
- A failed, delayed or malformed response leaves the last usable comparison intact. No automatic retry loop. Readers should see which version they are viewing.
- Verify that a keyboard user can choose the year and peer and reach the exact numbers. At narrow widths the comparison comes before the ranking, and neither requires horizontal page scrolling.

**Scope** · This is a local design prototype with real data. There is no production integration, live SLA, complete translation, scheduled sync or guarantee of availability across the full catalogue. Follow [Eurostat’s reuse guidance](https://ec.europa.eu/eurostat/help/copyright-notice) on attribution, translations and modified figures before publishing.

## First prototype · 29 December 2026

**Decision** · Keep the single [explorer](http://127.0.0.1:4617/development/eurostat/explorer?v=explore) in the client shell. The opening version put a full 27-row list before the mobile source actions. The compact version shows the leaders, Romania and nearby ranks, the peer and the last member, with a way to expand the list. Fixed numeric columns keep zero aligned even with negative values and flags.

**Decision** · Keep an explicitly selected year through peer and indicator changes. [2025 social protection](http://127.0.0.1:4617/development/eurostat/explorer?indicator=GF10&peer=NL&year=2025) has a single reporting member. Suppress ranks when fewer than two members report and offer a move to the latest year where both countries have values. Never fill gaps silently.

**Fact** · Directly fetching the Vite asset URL for the local JSON index returned an HTML 404. Loading the index as a lazy raw module restored all 7,752 products and kept them out of the initial chart. The reviewed indicators remain available when loading the full index fails.

## Visual review · 29 December 2026

**Fact** · The first client prototype repeated the selected year across three figures, then separated the two series from a long country list. Romania’s position could fall below the fold. The owner asked for a substantial design improvement. These are prototype choices, with no production approval.

**Two approaches reviewed**

- **Country tiles** gave every member the same space and brought Romania into the first screen. A tile’s fill is hard to read when one scale spans several years and extreme outliers. Early fills also ran through the labels.
- **The connected chart and ranking** put the comparison, its history and the current position together. A line leads from each country’s value to the corresponding name, keeping dense labels apart. The first rendering put too many competing lines on a phone.

**Discovery** · The catalogue and related indicators preview the saved comparison with the selected peer. They use the year typed in search, then the pinned year, then each indicator’s latest common year. A year within the response can have missing observations. Show those gaps and name the last shared year. A year outside the response gets a notice alongside the fallback. Refreshed values are private to the tab and the previews identify their saved basis.

**Current behavior** · The chart opens with the selected pair. Use the tabs above the plot to add country lines or yearly distributions. The guide beside the control explains the current display. Each country line stops at gaps and breaks, with a mark for a single isolated observation. The filled dot identifies Romania. Selecting a country or changing the year updates the same comparison on both views.

**Distribution** · Each tick represents a reporting member. Equal values overlap. The band spans the medians of the lower and upper halves, omitting the overall middle value when the count is odd. Hide the band when fewer than half of members report. The aggregate never contributes a tick or a rank.

**Map** · The [geographic view](http://127.0.0.1:4617/development/eurostat/explorer?view=map) uses the same fixed breaks across years. Compute fifths of reported member values across the years in the current response, excluding the EU aggregate. For a signed balance, shade deficits by magnitude and separate nonnegative values. Each revision can change the thresholds. Missing observations use a striped fill. See [asset generation and coverage](../design.md#geographic-asset).

**Walkthrough** · At 390 px, choosing Poland and 2024 for education showed 4% versus 5.6% of GDP and a tied rank of 24 out of 27. The map kept the selection. Moving forward to 2025 showed two missing values. The common-year action returned to 2024 with Poland still selected. A separate narrow review exposed a clipped Netherlands selector. At 320 px the chart and map switch now gets a separate row.

**Review scope** · Visual inspection in Chromium, including light and dark themes, and the client type and lint checks. No unit or end-to-end suites. The layout review used local captures with external requests blocked. Recheck direct access and the translation catalogs before any public release.

**Refresh walkthrough** · In an isolated 390 px preview, a simulated response changed one value and its provisional flag. A subsequent simulated 503 preserved both, along with the version and count of one changed observation. The downloaded CSV contained 308 rows marked `live`. Reopening the URL restored the saved value, flag and 308-row `saved` export. The exercise used no upstream requests and changed no fixtures.

## Reading ranks and differences · 30 December 2026

**Decision** · Rank countries by the published number, highest first. A rank describes the value, without judging performance. For a budget balance, a larger deficit means a lower signed value. Count only member states with observations, exclude the EU aggregate and give equal values the same rank.

**Examples from the saved data**

- [Unemployment in 2025](http://127.0.0.1:4617/development/eurostat/explorer?indicator=UNE&year=2025) was 6.1% of the labour force in Romania and Italy. Eleven members had higher rates, so both ranked 12th. The first position was the highest unemployment rate. Romania was farthest from the EU rate in 2017, 2.2 percentage points below it. The closest year was 2025, 0.1 points above it.
- [Revenue in 2025](http://127.0.0.1:4617/development/eurostat/explorer?indicator=TR&year=2025) was 35.6% of GDP in Romania. It ranked 24th among 26 reporting members. Denmark lacked a value.
- [Romania and Poland](http://127.0.0.1:4617/development/eurostat/explorer?indicator=B9&peer=PL&year=2025) switched order during the period. Romania’s balance was 2.1 percentage points above Poland’s in 2015. The greatest absolute distance was 5.5 points below Poland in 2021. The closest was 0.1 points below in 2016.
- [Romania and Hungary](http://127.0.0.1:4617/development/eurostat/explorer?indicator=B9&peer=HU&year=2017) both had a balance of −2.5% of GDP in 2017, a gap of zero. Equal extreme distances open the latest matching year.

## Map legend · 30 December 2026

**Decision** · At each nonzero boundary the value belongs to the band farther from zero. State which endpoint is included. Zero joins the nonnegative band on the balance map. Spoken labels describe the same comparisons in Romanian. The data, thresholds and colors are unchanged.

**Saved examples** · [Spain’s balance in 2025](http://127.0.0.1:4617/development/eurostat/explorer?view=map&indicator=B9&peer=ES&year=2025) was −2.4% of GDP, in the band above −3.4% through −2.4% inclusive. [Malta’s education spending in 2024](http://127.0.0.1:4617/development/eurostat/explorer?view=map&indicator=GF09&peer=MT&year=2024) was 4.7%, in the band from 4.7% inclusive up to 5% exclusive. [Poland’s debt in 2023](http://127.0.0.1:4617/development/eurostat/explorer?view=map&indicator=GD&peer=PL&year=2023) was 49.5%, in the band from 49.5% inclusive up to 68.8% exclusive.

**Previous tile prototype** · Checked the same examples in light and dark Chromium. Tile values, flags and selection marks fit at 320–390 px and around the type-size changes at map widths of 320 and 576 px. The review included Greece’s 209.4% debt, provisional Dutch spending and Luxembourg’s provisional PPS index.

## Historical comparisons · 30 December 2026

**Decision** · The closest and farthest years describe the absolute gaps between published observations in years with both values. Keep those observations visible. The gaps alone do not establish convergence or divergence under a single definition. Show caveats for the selected pair, using the current response for the main summary and the saved response for previews.

**Examples from the saved data**

- [Unemployment in Denmark](http://127.0.0.1:4617/development/eurostat/explorer?indicator=UNE&peer=DK) has breaks in 2016, 2017 and 2023. Across the 11 paired observations, the largest gap is in 2015 and the smallest in 2019. Looking only at 2023–25 would give different years. The chart and miniature lines already stop before a break.
- [Poverty or social exclusion in France](http://127.0.0.1:4617/development/eurostat/explorer?indicator=AROPE&peer=FR) has breaks in 2020 and 2022. The farthest and closest years lie on different sides of both breaks.
- [Unemployment in Spain](http://127.0.0.1:4617/development/eurostat/explorer?indicator=UNE&peer=ES) is marked `d` for 2021–25. Eurostat labels this a differing definition. That flag alone does not date a break in the series.
- [Revenue in Denmark](http://127.0.0.1:4617/development/eurostat/explorer?indicator=TR&peer=DK&year=2024) lacks 2024 and 2025, leaving nine shared years through 2023. The [balance against Poland](http://127.0.0.1:4617/development/eurostat/explorer?indicator=B9&peer=PL) has all eleven years without a break or differing definition.

## Shared links · 30 December 2026

**Decision** · An omitted field uses the normal default. When an unsupported choice would silently change the comparison, explain the substitution beside the controls. Keep the incoming address until the reader chooses to repair it. Repair pins the displayed fallback for an invalid indicator, country or malformed year. A year omitted in the original link still follows the latest common year. Preserve valid settings and unrelated search parameters. An explicit year in the series is valid even if the selected countries have no value that year.

**Review example** · For the saved 2024 debt figures, Greece (`EL`) is 153.5% of GDP and the EU aggregate is 80.3%. A link with `peer=GR` previously displayed the latter silently. No alias is inferred. The reader can choose Greece explicitly.

## Review follow-up · 30 December 2026

**Release consistency** · A local simulation changed the Romanian balance and debt in a single response and added a provisional flag to the balance. With `AbortSignal.any` unavailable in the preview, the debt export picked up the change without another request. A simulated 503 left both live exports intact. Restoring the saved balance also restored the saved debt. A second simulation switched from revenue to spending while a request was pending. Both exports showed the same release after one request. No sample files changed. Check on a physical older iPhone before release.

**Sample cross-check** · Across 28 geographies and 11 years, revenue less spending equalled the separately published balance in 241 cases. Another 65 differed by 0.1 percentage point of GDP. Denmark lacked comparable totals in 2024 and 2025. This describes the saved sample and sets no tolerance for future revisions.

**Interpretation** · The [EU-SILC definition](https://ec.europa.eu/eurostat/statistics-explained/SEPDF/cache/36566.pdf) combines poverty risk, severe material and social deprivation, and very low household work intensity. People meeting multiple conditions count once. The [GDP volume index](https://ec.europa.eu/eurostat/databrowser/view/tec00114/default/table?lang=en) compares countries relative to the EU average. Differences are in index points. Changes over time need care and GDP per person does not directly measure household well-being.

**Visual review** · The all-country lines now keep two isolated unemployment observations and nine isolated poverty or social exclusion observations visible. The 2025 education distribution shows one tick without a band. In the previous tile design at 375 × 844, all eight rows of the 2024 debt map fit above the bottom dock with Greece selected. Secondary detail follows the tiles. Longer notices or smaller screens can still require scrolling. From 2015 to 2025 the Romanian unemployment dot moves left as the reported rate falls from 8.4% to 6.1%.

**Check with readers** · Ask readers whether Romania’s 2020 balance was typical, then ask them to follow a third country. Compare the distribution and lines in different orders before treating the default as a settled preference. Try the phone map by asking readers to choose a peer and find the previous year’s gap. Watch for incorrect years and repeated scrolling to recover the answer.

## Progressive disclosure · 31 December 2026

**Decision** · Keep the selected figures, short comparison and chart or map visible. Remove the permanent side panels. The title opens the indicator picker. The comparison country opens the peer picker. Year arrows and the year list work in both views. The chart guide explains the active mode on request. Gaps, material flags, link corrections and live version warnings stay visible when relevant.

**Chart interaction** · On desktop, pointing at a year reveals its figures in a tooltip. The selected year still controls the headline, chart labels, highlighted points, ranking, table and URL. Click or tap the chart to select a year. Keyboard users can move the selection with the arrow keys, Home and End. The chart and map share the selection and use the segmented switch from the [budget map](../../../../src/features/budget-map/components/map-page.tsx).

**Details** · **Clasament** is open by default. Only the active tab shows its content. Selecting the active tab again leaves it open. The rank link in the comparison brings the ranking into view. **Distanță** contains the year-on-year change, closest and farthest years and caveats. **Tabel** contains the values and CSV, with the selected year brought into view horizontally. **Sursa** contains the definition, attribution, current API request and version controls. **Indicatori** lists the other comparisons. Choosing a country, year or indicator inside a section returns to the result.

**Map** · Point to a country or focus it to read the value. Activate it to compare, then activate it again to return to the EU aggregate. On phones the two selected countries are outlined and named in the comparison above. Use the country picker for small targets. **Praguri și note** explains exact intervals, missing countries and flags.

**Local walkthrough** · In Chromium the chart opened without requesting the map modules. Approaching the map control can preload them. Opening the map, returning to the chart and reopening the map requested the geometry once. All 27 members had visible paths. Romania stays fixed and 26 peers are selectable. Keyboard selection of Bulgaria updated the comparison and reselecting Cyprus restored EU-27. The 320 px layout kept the view switch, year controls and detail row within the page. At 390 px the table opened on 2025 and followed the selection to 2020.

**Interaction walkthrough** · With [Austria and 2019 selected](http://127.0.0.1:4617/development/eurostat/explorer?indicator=B9&peer=AT&year=2019), moving the mouse to 2020 kept Romania at −4.4% in the headline and showed −9.3% in the tooltip. Clicking selected 2020 in the comparison, ranking and address. The preview closed on Escape or pointer exit. On a 320 px touch viewport a tap selected a year directly. The table tab stayed active across the switch to the map and back. The education preview for Spain in 2025 identified both missing values.
