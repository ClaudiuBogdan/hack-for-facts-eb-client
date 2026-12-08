# Map „Analiză” as a report — prototype rationale (8 Dec 2026)

`/development/map-analysis/report?v=report` builds approach A of `analytics-report-design.md`: a head line and four
sections, read top to bottom. It runs on **served data only**: the published TEST map `73dyMJXG1FLg`, read through the
public read and values queries the map viewer page uses (`useMapViewerPage`). No fixture, no mock.

| URL | Shows |
|---|---|
| `?v=report` | The public page's own shell, opened on Analysis, on the map's default series (the grouped one, four values: the small-n states) |
| `&aSeries=expenses` | Cheltuieli, 3,186 UATs: the full report. Also `population-2021`, `expenses-metro` |
| `&aVs=<series>` | The „față de” series of Relații |
| `&aScale=lin` / `log` | The scale of the report's series |
| `&mode=editor` | The report beside a sketch of the editor's panel, with „Setări analiză” |
| `&alt=1` | The strip plot as a box with fences (the alternative) |

## What is real and what is a stand-in

- **Real:** the data; the public frame (`MapViewerPageShell`, the look the owner approved, with the report in its
  Analysis view, the Map and Table views and the settings working); every reader control; the link to the map.
- **Stand-in:** the editor's side panel is a sketch (its width and tabs only), and so is the editor's map: there the
  link to the map only says which place it would select. The author's settings are page state, not yet a field of the
  map state.

## The page

**Head.** The series picker *is* the head's title („Cheltuieli ▾”), and the line under it carries the rest: period,
unit, „3.186 din 3.186 de UAT-uri au date”, then the source. The design put the series' name in the line and a picker
at the right; that says the name twice, so the picker took the name's place. On the public page it sits under the
editorial title and lines up with its left edge. In the editor „Setări analiză” is at the head's right.

**One series, one scale.** The scale chosen in Distribuție (`aScale`, or the series' own) is the axis of the histogram,
the strip plot, the group strips and the scatter's side. The three strips and the histogram share one axis and the same
left and right margins, so the eye can travel down the page. The „față de” series keeps its own scale.

**Sections** are separated by hairlines, no cards, no shadows. Each has a `text-lg` title, one muted line saying what it
answers, and its controls at the right. Lists use one grid with subgrid rows, so columns line up without fixed widths.

**Places are named.** Every list row has a link to the map (a pin button). In the prototype it puts the map on the
series being analysed, switches to the Map view and selects the place, so its details card opens. The page drops a
selection whenever the map's series changes, so the place is selected once the map is ready on the new series.

### 1. Distribuție
- The histogram, with the median as a strong line named above the plot, Q1 and Q3 as quiet lines, and the middle half
  of the values as a wash behind the bars.
- Under the axis, a 7 px band in **the map's own colours** for this series (the legend's source: the bins preset's
  classes, or its gradient at each value's place, so a gradient is not evenly spaced on a logarithmic axis).
- Liniar | Logaritmic and „Tabel” (the bin table) at the right. A hover or a tap shows a bar's count, range and share;
  a click lists its UATs under the chart (10, then „Arată toate”).
- A summary row: min, Q1, median, Q3, max, mean, count. On a phone it is two columns, paired (the ends, the quartiles,
  the centres).
- Zeros and negatives left out of a logarithmic scale get their own columns to the left of the axis („< 0”, „0”), on
  the same height scale, and a sentence under the chart. The TEST map has none, so this is not in the screenshots.

### 2. Valori neobișnuite
- The headline is the **true count**: „180 de UAT-uri neobișnuite: 179 mult peste, 1 mult sub.” and its share.
- The strip plot on the histogram's axis: the usual zone washed, the two fences named („sub 2,57 mil.”, „peste 84,61
  mil.”), the unusual dots in navy.
- The ranked list (the farthest past its fence first): UAT, county, value, „× mediana”, link. 10, then „Arată toate
  (180)”. Pointing at a row rings its dot in the strip.
- „Regula” opens the rule in words. For a money total a hint says that large values follow a place's size, and links
  to a per-inhabitant series when the map has one, else to Relații (the TEST map has none, so the second).

### 3. Grupuri
- One row per group of the map's active set: the value (the members' sum, the server's per-inhabitant value, or „nu se
  poate aduna”), „N din M membri au date” (an amber dot when partial), and the members as dots on a shared axis.
- Behind each strip, the middle half and the median of **all** UATs: where a typical UAT sits, so „Timișoara și
  vecinii” reads as one very large member and four ordinary ones.
- Rows sort by name, value or members with data. A row opens to its members (name, value, link).
- Values and counts are the model's own `groupAggregates` (`aggregateGroupMembers`, the server's group values), never
  recomputed.

### 4. Relații
- „față de [serie]”: Population when it shares the report series' domain, else the next series of that domain.
- The headline: „Spearman ρ = 0,77 · legătură puternică · 3.186 de UAT-uri cu valori în ambele serii”.
- The scatter, with the trend line and the ten places farthest from it ringed; the first few are named on the chart
  (a name is dropped when it would cover another). „Departe de tendință” lists the ten with their distance in the
  reader's terms: a factor on a logarithmic side („de 9,79 ori peste tendință”), an amount on a linear one.
- A UAT series against a group series says the two cannot be compared.

### States
| State | What shows |
|---|---|
| Fewer than 8 values | Distribuție lists every value with an inline proportion bar; Valori neobișnuite says why it applies no rule |
| All values equal | One sentence; no chart |
| IQR = 0 (half or more alike) | „Cel puțin jumătate au aceeași valoare (…). N au alta.” and their list — never „zero variance” |
| No unusual value | „Nicio valoare neobișnuită: toate stau între praguri.” |
| No active group set | No Grupuri section |
| One series on the map / different domains | Relații says so |
| Fewer than 3 shared places / fewer than 8 | No comparison / the dots without a trend |
| Loading | A skeleton; a failed read is the page's to say |
| Value filters on the map | „Filtrele hărții nu se aplică analizei.” in the head (the TEST map has no rules) |

## Desktop and phone

Layout follows the **report's own width** (container queries and a measured width), not the window's: the editor's
pane is about 730 px in a 1280 window, and the public pane narrows when the settings or the details are open.

| | From 42 rem | Below |
|---|---|---|
| Lists | A table row: rank, name, county, value, extra, link | Two lines: name and value, county and extra; the link spans both |
| Grupuri | A table with sortable heads, the strip in its own column | A block per group, the strip under the numbers; the order in a picker |
| Histogram | 216 px high, 7 ticks | 168 px, 4 ticks; a bar is never under 8 px, so there are fewer bars when needed |
| Strip plot | The two extremes named on the chart | No names on the chart (the list is right under it) |
| Scatter | 420 px high, up to 6 names | Near square, 2 names |
| Summary | 7 across (4 in the editor's pane) | 2 columns, paired |

Touch: a tap on a bar selects it; a tap on a dot shows its tooltip until the next tap; pickers are the phone's own
(`ChoiceSelect`); targets are 36 px or more.

## Chart technique, per chart

| Chart | Technique | Why |
|---|---|---|
| Histogram | Custom SVG | Bars on a continuous (linear or logarithmic) axis, quartile marks, a colour band and detached zero columns on the same axis. Recharts' bar chart is a category axis: it cannot place any of these, and the audit's unreadable rotated range labels came from it. 32 rects are nothing to render. |
| Strip plot | Canvas dots, SVG above | 3,186 dots. One canvas instead of 3,186 nodes; the fences, the names, the axis and the hover ring are a handful of SVG marks. |
| Group strips | Custom SVG | A few dots per row; each is an element with its own 24 px pointer target. |
| Scatter | Canvas dots, SVG grid under and marks over | As the brief asks. The canvas is the plot's measured size × `devicePixelRatio` (a ResizeObserver; a zoom re-reads the ratio), drawn once per data, size or ratio change. Hover draws nothing on the canvas: the ring is SVG. |

Shared: `DotCanvas` reads the colour tokens from CSS once per draw; dots are faint and filled one by one, so density
reads as depth. The hit test is a grid index (24 px cells), at most once a frame, and state changes only when the
nearest dot changes. `@visx/annotation` was not needed: a name with a halo is one `<text>`.

**Colour.** Navy (`--primary`) for every data mark; greys for context (usual dots, grid, washes). Text never wears the
data colour. The only other colours on the page are the map's own, in the class band. Grids are solid hairlines at 7 %.

**Accessibility.** The histogram is a `listbox` of bars (arrows, Home/End, Enter, Escape) with a bin table behind
„Tabel”. The strip, the scatter and the group strips are `aria-hidden`; their lists and tables say the same facts and
carry the links, and the scatter's list is its keyboard path, as the design says. Tooltips repeat what a list holds.

## Statistics rules (`report.stats.ts`, 48 tests; 92 with the axes', the model's and the histogram's)

Every function takes the values sorted ascending, so a bin or a run of unusual values is a range of indexes.

- **Values:** those *before* value filters, turned to numbers once per series.
- **Quantiles:** linear interpolation between ranks (type 7, the spreadsheet's).
- **The series' own scale (`autoScale`)** is logarithmic only when all hold: every value > 0; at least 8 values; max ÷
  min ≥ 10; decile skewness (P90 + P10 − 2·P50) ÷ (P90 − P10) ≥ 0.3; and the log10 values are more even than the raw
  ones. The decile measure is robust: one enormous value does not flip it.
- **Bins:** Freedman–Diaconis count (Sturges when IQR = 0), clamped to 8–40 and to the chart's width, then moved to
  **round edges**: the step is 1, 2, 2.5 or 5 × a power of ten. On a logarithmic scale the same rule runs on log10, so
  each decade is cut into 2, 4, 5 or 10 equal parts (Cheltuieli: 32 bins, ten a decade). The upper edge is exclusive;
  the last bin holds the maximum. Zeros and negatives are never logged: counted apart.
- **Unusual values:** Tukey's fences, k = 1.5, on log10 values when the series' own scale is logarithmic, on raw values
  otherwise. The rule follows the *series*, not the scale the reader switched the chart to, so the count never moves
  with a display choice. Fewer than 8 values: no rule. IQR = 0: the values that differ are counted and listed.
- **Spearman ρ:** Pearson's r of average ranks (ties share a rank); none under 3 pairs or when a side does not vary.
- **Trend:** ordinary least squares on the scales shown (log10 on a logarithmic axis); a pair a logarithmic axis cannot
  show is left out and counted. None under 8 pairs.
- **Residuals:** y − ŷ on the side's scale, ranked by size; the ten largest are listed.
- **Axes** (`report.scale.ts`): ticks on round numbers; a linear axis for values ≥ 0 never starts below zero; a
  logarithmic axis is padded by 4 % and never rounded out to whole decades.

Tests include the audit's failing inputs (`[0,0,0,0,0,0,0,5,1000]`, `[-1000,0,10,100,1000]`, n < 8, all equal, ties) and
a regression on the TEST map's Cheltuieli from the feature's fixture: 3,186 values, 179 far above and 1 far below on
log10, 329 above on raw values, 32 bins.

## The alternative (`&alt=1`): the strip as a box with fences

The design's strip draws every UAT as a jittered dot. With thousands of dots the usual zone is a grey cloud whose
texture carries no information (the histogram above already shows the shape). The alternative draws the usual values as
a box (Q1, median, Q3) with whiskers to the last usual value, and only the unusual UATs as dots. It is the rule's own
picture and it is quieter. Against it: a box plot needs a reader who knows one, and „one dot per UAT” is easier to
explain. Both are built; the design's is the default.

## Open

1. **The default series.** With a group set active the map's default series is the grouped one (4 values), so the
   report opens on the small-n states. The author can set „Seria cu care se deschide” — should new maps also pick a
   better default on their own?
2. **How many is „neobișnuit”.** The rule as designed gives 180 of 3,186 (5.6 %), not the design's example of 27.
   k = 2 gives 126, k = 2.5 gives 83, k = 3 gives 53. The prototype keeps k = 1.5 and shows the true count.
3. **Grupuri** shows whenever the map has an active group set, also for a series that colours UATs (Cheltuieli). The
   design said „only when the map's colouring uses a group set”.
4. **The head:** the picker as the title, at the left (the design: the name in the line, a picker at the right).
5. **One scale for the whole report** from the switch in Distribuție. With Liniar the scatter's trend is the least
   squares line on a linear side and a logarithmic bottom: correct, and a poor fit to look at.
6. **The link to the map** also moves the map to the analysed series. The page drops a selection whenever the map's
   series changes (`SelectionScopeWatch`), so the prototype selects the place only after the map is ready on the new
   series. Production needs the same order, or a rule that a selection made together with the series change is kept.
7. **The colour band** shows the author's colours (yellow to red here), the loudest thing on a navy page.
8. Not on real data, so not in the screenshots: the zero and negative columns, the value-filter line, the
   per-inhabitant hint's link, a not-additive group, a partial group.
9. For production: the `analysisReport` field and its seeding from `analyticsWidgets`; the URL keys on the public
   route; unit overrides in the editor (`displayUnitOverridesBySeriesId`); the coverage universe from the territory
   list on the server path; dark mode's redraw of the canvases (they read the tokens at draw time only).
