# Charts pages: inventory before the redesign

Written 2026-11-30 15:21 UTC on branch `feat/charts-redesign-20261130`, from client dev at `2aaca0a64`.

This is the checklist for the redesign of `/charts`, `/charts/new` and `/charts/$chartId`. The task keeps every
feature, URL, URL parameter, data call and behaviour, and changes layout, hierarchy, spacing, typography, controls
and chart presentation. Each numbered line below is something that exists today and must still exist afterwards.
A box is ticked when the redesigned page has it and it was checked in the browser.

How it was made: the route files and every component they import were read (two helper readers listed the series
editors control by control); the pages were then opened on the dev server with sample charts on real dev data, at
1440 px and 360 px. The list, the chart view, the configuration and the annotation editor were seen whole in the
browser; of the series editors only the first screen was captured, so lines S9–S18 rest on the code. Things that
look wrong today are in section 14 and are not changed silently.

## 1. Routes and what the address carries

- [ ] R1. `/charts`: the list of charts saved in this browser. Server-rendered shell; the charts are read from the
  browser after the page loads. Page title, description and canonical come from `src/routes/charts/index.tsx`.
- [ ] R2. `/charts/new`: makes an empty chart with a new id, records `ChartCreated`, and redirects (replacing the
  history entry) to `/charts/<id>?view=config`. A hover preload creates nothing.
- [ ] R3. `/charts/$chartId`: client-only page (`ssr: false`). Its address carries four parameters, validated by
  `chartUrlStateSchema`:
  - `chart`: the whole chart document (title, description, settings, series, annotations);
  - `view`: `overview` (default), `config`, `series-config`, `annotation-config`;
  - `seriesId`, `annotationId`: which series or annotation the editor shows.
- [ ] R4. Opening a chart address saves that chart in the browser's list (the id in the path wins over the id in
  the document). A shared link therefore adds the chart to the visitor's list.
- [ ] R5. Every edit rewrites the address in place (no new history entry, no scroll reset), saves the chart to the
  browser and records `ChartUpdated`. There is no Save button.
- [ ] R6. Undo and redo: Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z, up to 50 steps, with a toast; not while typing in a
  field. The history lives in the page and is lost on reload.

## 2. `/charts`: the list

Head
- [ ] L1. Title „Grafice” with icon, one line of description, counts: total, and favourites when there are any.
- [ ] L2. „Copie de rezervă”: downloads `charts-backup-<time>.json` with all charts and categories; toast.
- [ ] L3. „Restaurează”: picks a `.json` file. Without conflicts it imports at once (toast with the count). With
  charts of the same id it opens „Resolve import conflicts”: counts, a table (id, current title, imported title),
  three choices (skip duplicates, replace, keep both), Cancel and Import; a toast sums up the result.
- [ ] L4. Pasting a backup's text anywhere on the page (outside a field) imports it the same way.
- [ ] L5. „Creează grafic” goes to `/charts/new`.

Finding a chart
- [ ] L6. Search by title and description. `#name` filters by category (prefix of the category's name); several
  `#` words must all match.
- [ ] L7. Sort: newest (default), oldest, title A–Z, title Z–A, favourites first. Remembered in the browser.
- [ ] L8. Tabs: All, Favourites (disabled when there are none), then one per category.
- [ ] L9. Category tab menu („…”): Rename (dialog), Delete (Confirm / Cancel). Deleting the open category returns
  to All; its charts stay.
- [ ] L10. „+” New category: dialog with a name; the new category opens; toast.

A chart card
- [ ] L11. Title (opens the chart), chart type, number of series, last change as relative time.
- [ ] L12. The chart's categories as `#name` chips; a click opens that category's tab.
- [ ] L13. Favourite star: toggles, tooltip, toast.
- [ ] L14. Live preview of the chart (16:9), drawn from real data when the card scrolls into view; a click opens
  the chart. The preview hides data labels, grid, annotations and the difference tool, and shows the „some periods
  are unavailable” line when it applies.
- [ ] L15. Edit (opens `view=config`), Delete (confirmation dialog, then the chart is marked deleted; toast),
  Categories (checkbox menu, only when categories exist), „View” (opens the chart).

States
- [ ] L16. No charts at all: icon, „No charts yet”, button to create the first one.
- [ ] L17. No search result; no favourites yet; empty category (with a hint about the tag menu).
- [ ] L18. Loading: the list's code loads only when the browser has charts (three placeholder cards); each
  preview has its own placeholder; a preview with no series or no data says so.
- [ ] L19. A change made in another tab of the same browser appears without a reload.
- [ ] L20. The floating quick navigation (shared component, desktop only), here and on the chart page: search
  entities (Ctrl/Cmd+K), go to the map (Ctrl/Cmd+M), go to the institutions table (Ctrl/Cmd+T), copy this page's
  link (Ctrl/Cmd+S).

## 3. `/charts/$chartId`: the chart view (`view=overview`)

Head
- [ ] V1. Breadcrumb Charts › Chart; the chart's title as the page title („Untitled Chart” when empty) with the
  type's icon and name; „Configurează” opens `view=config`.

Notices above the chart
- [ ] V2. One line when some periods are unavailable.
- [ ] V3. Data error or warning panel: level, counts, „Show details” (collapsed), „Copy” (copies a text report).
- [ ] V4. „Retry INS data” and „Retry company data”, when a read can be retried.

The chart
- [ ] V5. The chart area holds the title, the chart, the description under it, the population note (when a budget
  execution series is present) and a footer: „Transparenta.eu” linking to this address, and the source
  (Ministerul Finanțelor; for company series the ONRC/ANAF/MF line). This whole area is what the image export
  captures.
- [ ] V6. States: no series (icon, text, „Add Data Series”: adds a series and opens its editor), loading, read
  error with its message, no data, no enabled series, unsupported type.
- [ ] V7. „Informații filtre (N)” under the chart: open or closed is remembered; per enabled series its colour,
  name, a pencil that opens its editor, and one read-only pill per filter. Period pills of an execution series can
  be removed here; entity pills link to the entity's page; excluded values are grouped under „Excluding”.

Beside the chart (under it on a phone), four panels
- [ ] V8. Share: export PNG, export SVG (file named after the title; toasts), copy link (the full address; a short
  link when signed in; „Copied!” for two seconds).
- [ ] V9. Quick configuration: chart type (7 types); switches for data labels and legend; „Show more” adds
  relative values, tooltip, show annotations, edit annotations and the difference tool (open or closed is
  remembered); badges for active series and relative mode.
- [ ] V10. Its „⋮” menu: open the configuration, duplicate the chart (new id, „(Copy)”), copy the chart with its
  data to the clipboard, bulk edit filters (dialog), enable all series, disable all series, delete (Confirm /
  Cancel, then back to the list).
- [ ] V11. Data series: „+” adds a budget execution series with the default filters and a random colour and opens
  its editor; count; one row per series.
- [ ] V12. A series row: drag handle (pointer and keyboard reorder), colour (native picker), name (opens the
  editor), on/off switch, „⋮” menu: configure, show or hide data labels, move up, move down, duplicate, copy,
  enable or disable, delete (Confirm / Cancel).
- [ ] V13. Annotations: „+” adds one and stays on the page; count; one row per annotation with colour, title
  (opens the editor), on/off switch, „⋮” menu: edit, enable or disable, lock or unlock, duplicate, copy, delete.

## 4. Chart configuration (`view=config`)

Shown as a modal over the chart view; „Vezi graficul”, Escape or a click outside returns to the view.
- [ ] C1. Breadcrumb Chart › Chart Config, heading, the chart's title under it, „Vezi graficul”.
- [ ] C2. Chart information: title and description, saved on each keystroke.
- [ ] C3. Global settings: chart type (time series: line, bar, area; aggregated: bar, pie, treemap, sankey);
  default colour (picker and hex field); year range slider (2016–2026, from 2008 when a company series is
  present); switches: grid lines, legend, data labels, relative values, tooltip, show annotations, edit
  annotations.
- [ ] C4. Data series: „Add Series”, „Paste” (series copied from this or another chart), the shortcut tip, and the
  same sortable list as V12.
- [ ] C5. Annotations: the same list as V13.
- [ ] C6. Bulk edit filters: pick one of 14 filter fields, one of the values in use, type the new value; it says
  how many places match; „Replace” asks for confirmation; toast.
- [ ] C7. Delete chart: button, then Confirm / Cancel.

## 5. Series editor (`view=series-config&seriesId=…`)

Common part
- [ ] S1. Breadcrumb Chart › Chart Config › Config, „Vezi graficul”; a missing series says so and offers the way
  back.
- [ ] S2. Name (focused on open; saved after a pause, with „Changing… / Changed”).
- [ ] S3. Series type, eight kinds: budget execution, commitments, calculation, custom data, constant value,
  static dataset, INS, companies. Companies is disabled while the chart has monthly or quarterly series, and a
  warning explains a mixed chart.
- [ ] S4. Active switch; colour (picker and random colour).
- [ ] S5. Create alert (budget execution and static series; opens the alert page), duplicate, copy.
- [ ] S6. Unit field (calculation, custom, constant, static, INS).
- [ ] S7. Advanced settings (closed): data labels on this series; which years get labels; label offset
  (−100…100 px); x-axis prefix to remove; for INS also aggregation (sum, average, first, with help) and „only
  observations with values”.
- [ ] S8. Foot: „Chart Configuration”, delete series (Delete / Cancel).

By series type
- [ ] S9. **Budget execution**: „Filtre” with „Clear all (N)” and one collapsible section per filter, each with
  its count, its chosen values as removable chips and its own „Clear”: revenues or expenses; normalisation (total,
  per capita, % of GDP); currency (RON, EUR, USD); inflation adjustment; period growth; period (yearly, quarterly,
  monthly; dates or interval); entities; main creditor; UAT; county; entity type (old charts only); tags;
  functional classification (with details per code); functional prefixes; economic classification; economic
  prefixes; budget sector; funding source; report type; is UAT; territorial executive; amount range; item amount;
  population range.
- [ ] S10. **Exclude filters** block at the end (opens by itself when it holds values): entities, main creditor,
  UAT, county, entity type, tags, functional and economic classification and prefixes, budget sector, funding
  source.
- [ ] S11. Lists inside a section: search (appears for long lists), endless scroll, checkbox rows, keyboard
  (arrows, Home, End, Space/Enter), loading / empty / no result / error with „Try Again”.
- [ ] S12. **Commitments**: the same, with „Metric” first (14 measures), three report types, no tags, and the
  period kinds limited by the metric.
- [ ] S13. **Calculation**: operation (sum, subtract, multiply, divide); add a series, a number or a nested
  calculation; operand rows with their role (from / subtract, numerator / denominator), reorder and remove; a
  circular reference is refused with a toast; a missing series is flagged.
- [ ] S14. **Custom data**: a year/value table, and „Bulk Edit” (paste year and value lines; toasts).
- [ ] S15. **Constant value**: one number, used for every year.
- [ ] S16. **Static dataset**: searchable list of datasets (choosing one sets the series name and unit), then its
  description, source link and axes.
- [ ] S17. **INS**: dataset search (choosing one names the series and picks a default period and one default value
  per dimension), source link, period, then one searchable multi-select per dimension (classification, territory,
  unit); notice and „Reselect dataset” for an old series saved with territory filters.
- [ ] S18. **Companies**: notices (release withdrawn with „Pin the current release”, read failed with „Retry”,
  mixed monthly/annual, unsuitable chart type, aggregate over several years); figure (21 measures with their
  years); from and to fiscal year; reference year; companies followed; the selection as read-only chips with a
  link to change it on `/companies/analytics`; the pinned release and ONRC edition.

## 6. Annotation editor (`view=annotation-config&annotationId=…`)

- [ ] A1. Heading, „Vezi graficul”; a missing annotation says so.
- [ ] A2. Title (focused on open), subtitle.
- [ ] A3. Colour (picker, random colour, hex shown); switches: enabled, locked, connector, subject, label.
- [ ] A4. Position: X and Y of the point (0–100 %), ΔX and ΔY of the label (−100…100 %).
- [ ] A5. Foot: „Chart Configuration”, copy, duplicate, delete (Delete / Cancel).

## 7. What the chart itself does

- [ ] D1. Seven types: line, bar, area over time; aggregated bar, pie, treemap, sankey.
- [ ] D2. Series with different units get separate Y axes (left, right, alternating) with the unit named; on a
  phone the axis figures move inside the plot.
- [ ] D3. Legend under the chart (long names shortened), grid lines, data labels (whole chart or per series, all
  years or chosen years, with an offset), relative values in percent.
- [ ] D4. Tooltip at the hovered period (desktop; see finding F4): the period as its heading, then each series,
  largest first, with its short value, its full value (the exact figure for company series) and a note when the
  source gives one.
- [ ] D5. Difference tool (line, bar, area): drag across periods to see each series' change and percentage.
- [ ] D6. Annotations: point, connector, label; when editing is on or the annotation is unlocked, both the point
  and the label can be dragged and the new position is saved.
- [ ] D7. Entrance animation of the series.
- [ ] D8. Aggregated charts: one mark per enabled series, with its name and value on the mark (the pie prints
  the share on slices over 5 %), a legend, annotations, and the tooltip on desktop. Each series is added up over
  its own period (see finding F5).
- [ ] D9. Aggregated charts refuse series with different units („Multiple units selected”, naming the units)
  and say so when there is nothing to draw.

## 8. Keyboard and clipboard

- [ ] K1. Undo / redo (R6).
- [ ] K2. With a series row focused: Ctrl/Cmd+C copies it (with the series a calculation depends on), Ctrl/Cmd+X
  cuts it, Ctrl/Cmd+D duplicates it.
- [ ] K3. Ctrl/Cmd+V anywhere on a chart page pastes copied series or copied annotations, from this or another
  chart; toasts.
- [ ] K4. Series can be reordered from the keyboard (drag handle) and by „Move up / down”.
- [ ] K5. Lists in the filter sections: arrows, Home, End, Space/Enter.

## 9. Where each piece of state lives

| State | Where | Survives reload | Shareable |
|---|---|---|---|
| The chart (title, settings, series, annotations) | address (`chart`) and browser storage `saved-charts` | yes | yes, by link |
| Which editor is open (`view`, `seriesId`, `annotationId`) | address | yes | yes |
| Favourite, deleted, categories of a chart | browser storage `saved-charts` | yes | no |
| Categories | browser storage `chart-categories` | yes | only by backup |
| List sort | browser storage `charts-page-sort-by` | yes | no |
| List search text, open tab | the page | no | no |
| „Show more” in quick configuration | browser storage `chart-quick-config-show-more-options` | yes | no |
| Bulk edit dialog open | browser storage `chart-quick-config-bulk-edit-open` | yes | no |
| „Informații filtre” open | browser storage `chart-filters-summary-open` | yes | no |
| Advanced settings open, filter sections open, searches in lists | the page | no | no |
| Undo history, difference selection, focused row | the page | no | no |

## 10. Code that other pages also use

Changing any of these changes pages owned by other sessions; the redesign keeps them as they are or wraps them in
charts-only components, and root is told before one is edited.

| Part | Also used by |
|---|---|
| `ChartPreview` | alert cards and previews, the map's UAT charts (line and bar charts only, never a total-per-series one) |
| `ChartRenderer`, `useChartData` | the challenges' analysis views |
| `chart-coverage-notice` | entity financial trends, challenges |
| `SeriesFilter` | the alert editor, the map's series editor |
| `InsSeriesEditor`, `CalculationEditor` | the map's series editor |
| `DatasetList`, `AxisInfo` | the alert editor |
| `chart-renderer/utils`, `color-utils` | budget explorer, commitments, entity analytics, challenges, chart links |
| `safe-responsive-container` | fourteen charts across entities, maps, parliament, PNRR, INS, commitments |
| `page-schema`, `chartsStore` | chart links, alert links, quick navigation, entity views |
| filter parts under `src/components/filters/` | every page with these filters |
| `FloatingQuickNav` | most pages |
| Generated route tree, locale catalogues, `package.json` | everyone |

## 11. What the tests hold on to

- Playwright `tests/integration/charts-page.spec.ts` and `chart-builder-comprehensive.spec.ts` find things by role
  and by name in both languages (heading „charts|grafice”, search box, sort box, create / backup / restore, „view
  chart”, „delete chart”, „confirm delete”, breadcrumb names), by `view=config` in the address, by the dialog role,
  and by these hooks: `chart-config-heading`, `chart-info-card`, `chart-title-input`, `add-series-button`,
  `#chart-title`, `#chart-description`. `ins-native-saved-chart.spec.ts` opens a saved INS chart.
- 38 unit test files beside the components hold the current markup of the cards, views, editors and renderers.
- `#chart-display-area` is the export target and `#chart-footer-link` its link; both ids are read by code.

## 12. Events sent to analytics

Sent only with consent. A rebuilt card, menu or editor must keep sending the same event with the same properties.

| Event | Sent when |
|---|---|
| `ChartCreated` | `/charts/new` makes a chart |
| `ChartOpened` | a card's preview (`card_preview`) or its „View” (`card_button`) is used; a chart is saved from its address (`saved_to_local_storage`) |
| `ChartViewChanged` | the view changes (`overview`, `config`, `series-config`, `annotation-config`); a card's Edit (`card_footer`) |
| `ChartUpdated` | any edit (with series and annotation counts); bulk edit (`bulk_filter_replace`, with field, from, to, occurrences) |
| `ChartDeleted`, `ChartDuplicated` | from the list or the chart page |
| `ChartFavoritedToggled`, `ChartCategoryToggled` | on a card |
| `ChartSeriesAdded`, `…Deleted`, `…Reordered` (move up / down; not on drag), `…EnabledAll`, `…DisabledAll` | series actions |
| `ChartSeriesDuplicated` | never: the event exists, but every „duplicate” on the pages goes through the clipboard hook, which does not send it |
| `ChartAnnotationAdded`, `…Updated`, `…Deleted`, `…Duplicated` | annotation actions |
| `ChartUndoPerformed`, `ChartRedoPerformed` | the shortcuts |
| `ChartsBackupExported`, `ChartsBackupImported` | backup and restore, with their counts |
| `AlertCreateStarted` | „Create alert” in a series editor (`chart_series`) |

## 13. Ways in and out

- In: links built in `src/lib/chart-links.ts` (an entity's income and expenses, its commitments, the map's top
  entities, the treemap, INS statistics and comparisons, the companies analysis), the alert pages, the landing
  page's groups, the challenges, and any shared chart link.
- Out: an entity's page (filter pills), the alert editor („Create alert”), `/companies/analytics` (change a
  company selection), INS Tempo and Ministerul Finanțelor (sources), the classification details dialog.

## 14. Findings: how it is today (kept, unless the owner decides otherwise)

- F1. Many texts are written in English in the code and never translated: card buttons and the delete dialog,
  category dialogs and their toasts, the backup dialog, breadcrumbs, chart type names in the configuration, bulk
  edit, the copy and paste toasts, „Copy Link / Copied!”, list states („Loading...”), INS pills. Relative dates on
  cards are English („5 days ago”). Two amount labels are Romanian inside English text. The aggregated charts'
  „Multiple units selected” and „No data available” messages are English too.
- F2. Raw values are shown as labels: the chart type on cards (`treemap-aggr`), the first letters of a series' id
  under its name, raw report types and normalisation keys in the filter pills.
- F3. Settings are split: grid lines, default colour and year range exist only in the configuration; the
  difference tool only in quick configuration; five switches exist in both.
- F4. On phones the time-series tooltip is switched off in code, so a figure cannot be read from the chart there.
- F5. An aggregated chart adds up every period its series return; the chart's year range does not limit it
  (`convertToAggregatedData` reads only a series' own `period`, which budget series do not have, and never the
  chart's range). Measured on dev: Cluj-Napoca, „Autorități publice (51)”, 1.56 bn lei with no period on the
  series against 172 mil. lei with 2025 set in the series' period filter, same chart range 2025–2025. The page
  also never prints the range: the title has a subtitle slot that nothing fills, though the user story
  (`docs/user-stories/charts-detail.md`) expects the range there.
- F6. Undo and redo have no buttons; nothing on the page says they exist.
- F7. The editors are modals up to 2,576 px tall on a phone (1,932 px on desktop), without a close button, and a
  click outside closes them.
- F8. „Clear all” in the filters returns to the defaults, so its count never reaches zero.
- F9. Deleting asks in two different ways: a dialog on cards, a menu with Confirm / Cancel everywhere else.
- F10. Icon buttons without a spoken name: Edit and Categories on cards, the „⋮” menus, the pencil, pill „×”,
  calculation row controls, the prefix „add”.
- F11. List search and the open tab are not in the address, so a filtered list cannot be linked or restored.
- F12. Series colours are free or random per series; the design system's navy-then-greys rule does not apply
  unless the user picks so.
- F13. Smaller defects in the editors: the main creditor chip can show `id::<cui>`; county chips show the code;
  emptying an amount writes 0; a failed INS dataset read shows nothing and no retry; INS chips show raw codes; the
  data error panel has light-theme colours only.
- F14. Seen while capturing: one React warning per visit („state update on a component that hasn't mounted yet”);
  no horizontal scroll at 360 px on any captured state.
- F15. Three components are in the folder but no page uses them: `chart-config/SeriesItem`, `DeleteSeriesDialog`
  and `chart-list/ChartSection`.
- F16. **Fixed (c2ff7810c).** Moving a series up or down while „Informații filtre” was open crashed the whole
  page to the error screen. The router returns some of the chart's objects without a prototype after such a
  change, and the filter pills turned every filter value into text. Found by the control-by-control pass on the
  prototypes and reproduced on today's page; fixed in the two filter displays, with a unit test.
- F17. A bar that sticks to the top of the page loses its place while one of its menus is open: an open menu
  locks the page's scroll, the bar goes back to where it sits in the page, and the menu opens off screen. The
  charts pages therefore use no sticky bars with menus.
- F18. In an exported image the legend's last letter drops to a second line („Venitur / i”): the export skips
  the page's fonts, so the words are measured in one face and drawn in another. The same on today's page.
- F19. A dragged annotation is not saved when the mouse is released over a line or a dot (they are drawn above
  the layer that takes the drag), and it is not saved either when the difference tool is on: the press on the
  annotation also starts a difference range, whose shaded area takes the release. Fixed in the redesign's chart
  style (section 15, round 2); today's page and the other pages keep it.
- F20. Annotations are drawn under the lines and dots: a line crosses an annotation's title, and the hover dot
  sits on its text. Today's page and the chart previews. Fixed in the redesign's chart style only; logged for the
  classic style (root, 30 November).
- F21. On a phone the left axis shows no values at all (the mirrored axis is given no width, so its ticks are not
  drawn): a reader sees lines with no scale. Every page that draws these charts on a phone. Fixed in the
  redesign's chart style only.
- F22. An exported image reads an SVG's attributes, not its classes: anything inside the plot coloured or hidden
  by a class comes out in the attribute's colour, or shown. The redesign's chart style sets an attribute for each.

## 15. Round 1: the chart view in two layouts (`view=overview`)

On the real address, behind a development-only switch at the top of the page („Azi / A / B”; it is on the list
page too, where it says the choice shows on a chart's page), kept per browser
and never in a chart's link; `#design=a` or `#design=b` on a chart's address picks one on load and is then taken
out of the address. A production build renders today's page and does not include the new view. Code: `src/components/charts/redesign/`.

- **A**: the chart beside a rail of its controls (series, display, annotations), filling the window; under the
  chart, „Informații filtre”. On a phone: chart first, then the three sections.
- **B**: the chart as a document: a bar above it (type, display, share, configure, more), then the series as a
  table that can list each series' filters in its row, then the annotations.

What both cover, each checked in the browser at 1440 px and 360 px (touch) by a scripted pass, 51 to 53 checks
per layout and width, no script errors, no horizontal scroll: R5, R6, V1, V3–V13, D1 (line, bar), K1–K4, and the
loading, failed-read, no-series and no-enabled-series states. A failed INS read was forced: „Retry INS data”
appears and reads again, as on today's page. Not forced in the browser: the „some periods are unavailable” line
(V2) and „Retry company data”; both are today's components, placed above the figure.

Saved annotations keep their place: the point of the sample chart's annotation sits at the same share of the
plot (45 % across, 55 % down) on today's page and in both layouts at 1440×900, 1280×720 and 360×760, and a drag
saves the same shares in all three. The difference tool gives the same range and panel. Layout A was also
looked at in 1024×768 and 1920×1080 windows.

Not in this round: the editors (`view=config`, `series-config`, `annotation-config` still open today's modals),
the list, `/charts/new`, and the drawing inside the plot (axes, legend, tooltip, annotation marks), which is code
other pages share (round 2 below).

Presentation changes made on purpose, for the owner to accept or refuse:

1. The title appears once, as the figure's heading, left-aligned, with the description under it (today: twice,
   and the description under the plot, centred). An exported image therefore starts with title and description.
2. The source and „Transparenta.eu” sit together at the left of the figure's last line (today: at its two ends).
3. Share is one button with three entries (today: a panel with three buttons).
4. All display switches are visible; „Show more” is gone. The two annotation switches sit in the annotations
   section. Three are reworded to say what they do: „Valori la trecerea cu mouse-ul” (Indiciu), „Mută-le cu
   mouse-ul pe grafic” (Editează adnotări), „Diferența dintre două perioade” (Afișează diferența).
5. Chart types are listed in two named groups: a value per period (line, bars, area) and one total per series
   (bars, disc, treemap, sankey).
6. A series row no longer shows a fragment of its id. Layout B names the series' kind in words. „N afișate”
   replaces the „N Active Series” badge; the „Relative Mode” badge is gone (the switch shows it).
7. Layout B folds „Informații filtre” into the series table („Arată filtrele”, same remembered choice).
8. The way home reads „Acasă / Grafice / Grafic” (today: „Charts › Chart”, untranslated).
9. Every icon button has a spoken name, and the paste listeners are mounted once per page.

Decided by the owner on 30 November 2026:

- Undo and redo buttons (F6): approved. They are in the bar of both layouts and act on the page's one history,
  the same steps as Ctrl+Z and Ctrl+Shift+Z.
- The year range of total-per-series charts (F5): to be fixed as its own change, ahead of the redesign. The rule
  is written first and root approves it before the shared function is touched.
- Layout B, with a polish round on the panel, the layout and the chart (the owner: „I like b but it feels like it
  needs more polish”). The chart's size in B stays as it is („chart size was ok on b”).

### Round 2: the chart and the tables (layout B)

The owner asked to polish „annotation z index, chart style, axes, the series sections”.

The chart: a style switch in the shared renderer, `chart-renderer/chart-style.ts`, a React context whose default
is today's drawing („classic”); only the redesign's figure sets „refined”, so every other page and today's chart
page draw exactly as before (pixel-identical captures of today's page before and after, and a unit test that
fails if the default changes). Root agreed to the opt-in on 30 November. Refined:

- annotations in their own layer above lines, dots and labels (F20), with an opaque label, a quieter point ring,
  the label moved by a small dot on its anchor line, and the two drag handles shown only while the pointer is over
  the chart and never in an exported image; a press on an annotation no longer starts a difference range (F19);
- horizontal hairlines only, no axis lines or tick marks on the value axis, a light baseline, smaller tabular
  tick numbers, the axis sized to its ticks, the unit written once above its axis (today it is turned up the axis
  and runs into the lowest tick), and zero as the one stronger line;
- a left-aligned legend with each series' mark (a short line, or a square for bars and areas), in the muted text
  colour;
- a compact tooltip: the year, then one row per series with its colour, name, value and, smaller, the unrounded
  value (today the panel covers a third of the plot);
- dots only up to 24 points per series, a ringed hover dot, bar tops rounded by 2 px, areas filled at 16 %;
- on a phone the values of the left axis sit inside the plot (F21) and the unit above them.

The tables: a series row reads name, then its kind, with the eye (show or hide, a switch to a screen reader) and
the „⋮” at its end; the drag handle shows on hover from `md`. With „Arată filtrele” each series' filters go under
its name. The two annotation switches sit in the section's head („Pe grafic”, „Mutare cu mouse-ul”; the full
wording is their title). Annotation rows match the series rows.

The population note (budget series) folds into one marker on the source line, „Metodologia populației”; the full
text opens on click, tap or Enter, and closes with Escape. An exported image shows the marker's words only. The
shared note component is unchanged; the charts page uses the same text.

Approved by the owner on 30 November 2026: round 2 as shown, and the folded population note.

Checked: scripted pass on B (desktop and phone, all pass); annotation drag released over empty plot, over a line
and by its label handle, all saved; the difference range still works; the four B links on a laptop and a phone
(line, bars, treemap), no script errors, no horizontal scroll; the exported image.

### F5: the rule for the year-range fix (root agreed on 30 November; on its own branch)

One function changes: `convertToAggregatedData` in `src/components/charts/hooks/useChartData.ts`. Nothing is
edited there before root agrees to this text.

The rule:

1. A total-per-series chart adds, for each series, the points whose year lies inside the chart's year range
   (`config.yearRange`).
2. No range: every point the series returned, which is today's sum. One bound missing: open on that side, as the
   over-time path does (`useChartData.ts:566`). The default range 2016–2026 is never used as a bound: it would cut
   company years from 2008 and older INS years.
3. Monthly and quarterly points count by their year: `2025-03` and `2025-Q1` are inside 2025–2025. The over-time
   path applies the range to yearly charts only, so a monthly line chart ignores it today and a total of the same
   series would be stricter. Root picks: by year for every granularity (recommended), or yearly only, as the
   over-time path.
4. A series with its own period (INS and company series, the top-level `period`): both apply, a point has to be
   inside both. Budget and commitments periods are applied by the API (`filter.report_period`); the range then
   narrows what came back.
5. Gaps (`missingPeriods`) are narrowed by the same test, before the „some periods are unavailable” check and
   before the company guard. A gap outside the range no longer withholds a total; a gap inside it still does.
6. Nothing left: a series that has points, none of them inside the range, is left out with a warning that names
   the years. It is never drawn as 0. A series that returned no points at all keeps today's behaviour.
7. Company figures: the guard asks for one fiscal year. A one-year chart range now meets it without a period on
   the series (today only the series' own period does, and the message says „set this series' period to one
   year”). A consequence for the companies session to agree to.
8. Unchanged in kind, different in number:
   - a constant series has one point per year 2016–2026, so its total today is the value × 11; inside a range it
     is the value × the years of the range;
   - a series of own data: the sum of its points in the range;
   - relative values: the base is the first series' total over the same range;
   - a calculation is still added period by period (a ratio added over several years stays meaningless; a
     one-year range makes it right).
9. Not part of this change: printing the years on the page. Today's page never names them; the new figure can
   (a line under the title), which goes to the owner with the next round.

Who draws a total-per-series chart, checked in the code on 30 November 2026:

- the chart page (today's view and the new one) and the list page's preview cards (`ChartCard` → `ChartPreview`),
  so also any shared link to such a chart;
- not the alerts: `alert-links.ts` builds a line chart and the three previews' `customizeChart` leave the type
  alone;
- not the map: every builder in `chart-links.ts` sets `line` or `bar`;
- not the challenges' analysis: its view state sets `line`; the `bar-aggr` branch in
  `budget-item-analytics.tsx:702` cannot be reached from it, and its test asserts the function is not called.

Which charts change their figures: a saved or shared total-per-series chart whose range is narrower than the
years its series return. A chart with no range, or one that covers every returned year, keeps its figures.

Existing tests: none changes. The four `useChartData.*.test.tsx` files set ranges that contain their fixtures'
years. Tests to add, one per case: the Cluj-Napoca case (yearly points 2016–2025, range 2025–2025, only 2025
counted); no range; one bound; monthly and quarterly points; own period and range together; a gap outside and a
gap inside the range; nothing left; a company series under a one-year range; a constant series; the relative
base. And one look in the browser: the sample treemap against the API's 2025 figures.

## 15b. Round 3: the chart list (`/charts`)

The owner moved the work to the list before the editors („focus on the /charts page design”). Two layouts behind
the same switch („A: galerie, B: tabel”), over today's state and handlers (`src/routes/charts/index.lazy.tsx`
branches to `src/components/charts/redesign/list/`):

- **A**: a gallery, a picture first and the title, kind and last change under it.
- **B**: a table, one row per chart: a small picture, the title with its description and categories, kind, last
  change, the star and the „⋮” menu.

Both: a quiet head („Grafice”, „12 grafice salvate în acest browser, 3 favorite”, „Creează grafic”, backup and
restore in a „…” menu; paste still imports), search and sort on one row, the category tabs as an underlined row with
counts, and each chart's actions in one menu (Deschide, Configurează, Categorii, Șterge with a second step). The
pictures use a third chart style, `thumbnail` (no axes, grid, legend, tooltip, dots or text; opt-in like `refined`).
Card text is Romanian where today's shows „1 series”, „about 4 hours ago”, „View” and type codes such as
„treemap-aggr”. Links to a chart are compressed (`z`).

Checked on 12 sample charts, A and B, 1440 px and 360 px: search, `#category` search, favourites tab, star, menu
entries, categories from the menu, delete after confirmation, the backup menu, compressed links, no horizontal
scroll, no script errors (all pass).

Decided by the owner on 30 November 2026: **B, the table.**

## 16. Sample charts used for the captures

Four charts on the dev API, all about one named institution or one named INS table, with the app's default
exclusions: Cluj-Napoca's income, expenses and balance (line, with a calculation, an annotation and the
difference tool); Cluj-Napoca's education and transport spending per resident (bar); Cluj-Napoca's spending by six
chapters in 2025 (treemap, period set on each series); population by residence, from INS table POP107D with the
editor's own defaults (line). Each was opened on the dev server and draws.
