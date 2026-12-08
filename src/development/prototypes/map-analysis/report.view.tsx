import { useId, useMemo, useState, type ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { ArrowDown, ArrowUp, Info, X } from 'lucide-react'
import { ChoiceSelect } from '@/components/ui/choice-select'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Skeleton } from '@/components/ui/skeleton'
import { mapViewerSource } from '@/features/map-viewer/components/map-viewer-source'
import { useMapViewerUatNames } from '@/features/map-viewer/components/map-viewer-table'
import { seriesPeriodText } from '@/features/map-viewer/components/map-viewer-title-meta'
import type { MapViewerTarget } from '@/features/map-viewer/map/map-viewer-layers'
import type { MapViewerModel } from '@/features/map-viewer/model/map-viewer-model'
import { isFinancialPerCapita } from '@/lib/map-series/financial-groups'
import { cn } from '@/lib/utils'
import {
  correlationWord,
  countText,
  entityNoun,
  entityNounOne,
  formatCorrelation,
  formatCount,
  formatFactor,
  formatShare,
  formatTick,
  formatValue,
  residualText,
  unusualCountText,
  type EntityKind,
} from './report.format'
import { GroupRows, type GroupStripContext } from './report.groups'
import { HistogramCaption, HistogramChart, histogramColumns } from './report.histogram'
import {
  buildClassBand,
  buildGroupRows,
  buildReportVector,
  isPopulationSeries,
  isRawMoney,
  memberSeriesIdOf,
  numbersByKey,
  pairVectors,
  perInhabitantSeriesOf,
  reportSeriesOf,
  resolveVersusId,
  type AnalysisReportSettings,
  type ReportSeries,
  type ReportVector,
} from './report.model'
import { MapLink, PLOT_LEFT, PLOT_RIGHT, ReportSection, SectionNote, Segments, ShowAllButton, TableToggle, useElementSize } from './report.parts'
import { axisFor, axisOver, type Axis } from './report.scale'
import { ScatterChart } from './report.scatter'
import {
  MIN_VALUES,
  autoScale,
  buildHistogram,
  findUnusual,
  fitTrend,
  rankResiduals,
  rankUnusual,
  sortNumbers,
  spearman,
  summarize,
  type Histogram,
  type Summary,
  type Unusual,
  type UnusualRank,
  type ValueScale,
} from './report.stats'
import { StripChart, type PlaceName, type StripVariant } from './report.strip'

/**
 * „Analiză” as a report: a head line and four sections, read top to bottom, each answering one question of the
 * reader's (how the values spread, which places are unusual, how the groups compare, how two series relate).
 *
 * One component for the public page's Analysis view and the editor's: it takes the viewer's model for the report's
 * series and draws from the values **before value filters**, as the table does.
 *
 * One series, one scale: the scale the reader picks in „Distribuție” (or the series' own) is the histogram's axis,
 * the strip plot's, the group strips' and the scatter's side.
 */

const LIST_LIMIT = 10

export interface MapAnalysisReportProps {
  /** The viewer's model with the report's series as its active one. */
  readonly model: MapViewerModel
  readonly onSeriesChange: (seriesId: string) => void
  /** The „față de” series the reader asked for; absent: the report's own choice. */
  readonly versusId: string | undefined
  readonly onVersusChange: (seriesId: string) => void
  /** The scale the reader asked for; absent: the series' own. */
  readonly scale: ValueScale | undefined
  readonly onScaleChange: (scale: ValueScale) => void
  /** Selects the place on the map and switches to the map view. */
  readonly onShowOnMap: (target: MapViewerTarget) => void
  readonly settings: AnalysisReportSettings
  /** The editor's „Setări analiză”, at the head's end. */
  readonly headAction?: ReactNode
  /** `&alt=1`: the strip plot as a box with only the unusual dots. */
  readonly stripVariant?: StripVariant
  readonly className?: string
}

function ReportSkeleton() {
  return (
    <div role="status" aria-label={t`Se încarcă…`} className="space-y-6">
      <Skeleton className="h-12 w-72 max-w-full" />
      <Skeleton className="h-64 w-full" />
      <Skeleton className="h-40 w-full" />
    </div>
  )
}

/** One place of a list: its name and county, its value, and one more figure beside it. */
interface PlaceRow {
  readonly key: string
  readonly place: PlaceName
  readonly value: string
  /** The last figure („×215”, „de 4,2 ori peste tendință”); `extraNote` is said to a screen reader before it. */
  readonly extra?: string
  readonly extraNote?: string
  readonly side?: 'low' | 'high'
}

/**
 * A ranked list of places with a link to the map on every row. One grid for the whole list (the rows are subgrids), so
 * the columns line up whatever each row holds. From 42 rem a table row; below, two lines: the name and the value, then
 * the county and the extra figure.
 */
const PLACE_GRID = 'grid grid-cols-[minmax(0,1fr)_auto_2.25rem] gap-x-3 @2xl:grid-cols-[1.5rem_minmax(0,1.3fr)_minmax(0,1fr)_auto_auto_2rem] @2xl:gap-x-5'
const PLACE_LINE = 'col-span-full grid grid-cols-subgrid items-center'

function PlaceTable({
  label,
  kind,
  valueHead,
  extraHead,
  rows,
  onShow,
  activeKey,
  onActive,
}: Readonly<{
  label: string
  kind: EntityKind
  valueHead: string
  extraHead?: string
  rows: readonly PlaceRow[]
  onShow: (key: string) => void
  activeKey?: string
  onActive?: (key: string | undefined) => void
}>) {
  return (
    <div role="table" aria-label={label} className={cn(PLACE_GRID, 'border-b')} onMouseLeave={() => onActive?.(undefined)}>
      <div role="row" className={cn(PLACE_LINE, 'hidden py-1 text-xs text-muted-foreground @2xl:grid')}>
        <span role="columnheader">#</span>
        <span role="columnheader">{entityNounOne(kind)}</span>
        <span role="columnheader">{kind === 'uat' ? t`Județ` : ''}</span>
        <span role="columnheader" className="justify-self-end">
          {valueHead}
        </span>
        <span role="columnheader" className="justify-self-end">
          {extraHead}
        </span>
        <span role="columnheader" />
      </div>
      {rows.map((row, index) => {
        const Icon = row.side === 'high' ? ArrowUp : row.side === 'low' ? ArrowDown : undefined
        return (
          <div
            key={row.key}
            role="row"
            className={cn(PLACE_LINE, 'border-t py-1.5 text-sm @2xl:py-1', activeKey === row.key && 'bg-muted/60')}
            onMouseEnter={() => onActive?.(row.key)}
            onFocus={() => onActive?.(row.key)}
          >
            <span role="cell" className="hidden text-xs text-muted-foreground tabular-nums @2xl:block">
              {index + 1}
            </span>
            <span role="cell" className="col-start-1 row-start-1 min-w-0 truncate font-medium @2xl:col-start-auto @2xl:row-start-auto">
              {row.place.name}
            </span>
            <span role="cell" className="col-start-1 row-start-2 min-w-0 truncate text-xs text-muted-foreground @2xl:col-start-auto @2xl:row-start-auto @2xl:text-sm">
              {row.place.context}
            </span>
            <span role="cell" className="col-start-2 row-start-1 justify-self-end font-medium tabular-nums whitespace-nowrap @2xl:col-start-auto @2xl:row-start-auto">
              {row.value}
            </span>
            <span
              role="cell"
              // Below 42 rem it spans the name's column too, so a long figure never narrows the name above it.
              className="col-span-2 col-start-1 row-start-2 flex items-center justify-self-end gap-1 text-xs text-muted-foreground tabular-nums whitespace-nowrap @2xl:col-span-1 @2xl:col-start-auto @2xl:row-start-auto @2xl:text-sm @2xl:text-foreground"
            >
              {Icon ? <Icon className="size-3.5 text-muted-foreground" aria-hidden="true" /> : null}
              {row.extraNote ? <span className="sr-only">{row.extraNote}</span> : null}
              {row.extra}
            </span>
            <span role="cell" className="col-start-3 row-span-2 row-start-1 @2xl:col-start-auto @2xl:row-span-1 @2xl:row-start-auto">
              <MapLink name={row.place.name} onClick={() => onShow(row.key)} className="@2xl:size-8" />
            </span>
          </div>
        )
      })}
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------------
// 1. Distribuție
// ---------------------------------------------------------------------------------------------------------------------

function SummaryRow({ summary, unit, kind }: Readonly<{ summary: Summary; unit: string | undefined; kind: EntityKind }>) {
  // In two columns (a phone) the pairs read across: the ends, the quartiles, the two centres.
  const items = [
    { label: t`Minim`, value: formatValue(summary.min, unit), order: 'order-1' },
    { label: t`Q1 · un sfert sunt sub`, value: formatValue(summary.q1, unit), order: 'order-3' },
    { label: t`Mediană`, value: formatValue(summary.median, unit), strong: true, order: 'order-5' },
    { label: t`Q3 · un sfert sunt peste`, value: formatValue(summary.q3, unit), order: 'order-4' },
    { label: t`Maxim`, value: formatValue(summary.max, unit), order: 'order-2' },
    { label: t`Medie`, value: formatValue(summary.mean, unit), order: 'order-6' },
    { label: entityNoun(kind), value: formatCount(summary.n), order: 'order-7' },
  ]
  return (
    <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t pt-3 @md:grid-cols-4 @4xl:grid-cols-[repeat(7,auto)] @4xl:justify-between">
      {items.map((item) => (
        <div key={item.label} className={cn('min-w-0 @md:order-none', item.order)}>
          <dt className="text-xs text-muted-foreground">{item.label}</dt>
          <dd className={cn('text-sm tabular-nums whitespace-nowrap', item.strong ? 'font-semibold' : 'font-medium')}>{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Fewer than eight values: no histogram to draw, so every value is shown, the largest first. */
function FewValues({ vector, unit, nameOf, onShow }: Readonly<{ vector: ReportVector; unit: string | undefined; nameOf: (key: string) => PlaceName; onShow: (key: string) => void }>) {
  const max = Math.max(0, ...vector.values)
  const rows = vector.keys.map((key, index) => ({ key, value: vector.values[index]! })).reverse()
  return (
    <ul className="mt-3 border-b">
      {rows.map((row) => {
        const place = nameOf(row.key)
        return (
          <li key={row.key} className="grid grid-cols-[minmax(0,1fr)_auto_2.25rem] items-center gap-x-3 border-t py-1.5 text-sm @2xl:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_8.5rem_2.25rem]">
            <span className="min-w-0 truncate font-medium">{place.name}</span>
            {/* An inline proportion bar: one number against the largest, no chart needed. */}
            <span className="hidden h-2 @2xl:block" aria-hidden="true">
              <span className="block h-full bg-primary" style={{ width: `${max > 0 && row.value > 0 ? Math.max(1, (row.value / max) * 100) : 0}%` }} />
            </span>
            <span className="justify-self-end font-medium tabular-nums whitespace-nowrap">{formatValue(row.value, unit)}</span>
            <MapLink name={place.name} onClick={() => onShow(row.key)} />
          </li>
        )
      })}
    </ul>
  )
}

interface SeriesFacts {
  readonly series: ReportSeries
  readonly vector: ReportVector
  readonly summary: Summary
  readonly kind: EntityKind
  /** The series' own scale (`autoScale`), which the unusual rule uses. */
  readonly ownScale: ValueScale
  /** The scale shown: the reader's choice when the data allows it, else the series' own. */
  readonly scale: ValueScale
  readonly canLog: boolean
  readonly nameOf: (key: string) => PlaceName
  readonly onShow: (key: string) => void
}

function leftOutOfLogText(histogram: Histogram, kind: EntityKind): string | undefined {
  if (histogram.scale !== 'log' || histogram.zeros + histogram.negatives === 0) return undefined
  const parts = [
    histogram.zeros > 0 ? t`${countText(kind, histogram.zeros)} cu valoarea 0` : undefined,
    histogram.negatives > 0 ? t`${countText(kind, histogram.negatives)} cu valori sub 0` : undefined,
  ].filter((part): part is string => part !== undefined)
  const both = parts.join(t` și `)
  return t`${both}: nu au loc pe o scară logaritmică, așa că sunt numărate separat, în stânga axei.`
}

function DistributionSection({
  facts,
  histogram,
  axis,
  width,
  model,
  onScaleChange,
}: Readonly<{ facts: SeriesFacts; histogram: Histogram; axis: Axis; width: number; model: MapViewerModel; onScaleChange: (scale: ValueScale) => void }>) {
  const { series, vector, summary, kind, scale, canLog, nameOf, onShow } = facts
  const [selected, setSelected] = useState<number | null>(null)
  const [tableOpen, setTableOpen] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const tableId = useId()
  const band = useMemo(() => buildClassBand(model), [model])
  const few = summary.n < MIN_VALUES
  const columns = useMemo(() => histogramColumns(histogram, series.unit), [histogram, series.unit])
  // A column from before the bins changed (another scale, another width) is not a column of these bins.
  const selectedColumn = selected !== null && selected < columns.length ? columns[selected] : undefined
  const selectedRange = (() => {
    if (!selectedColumn) return undefined
    if (selectedColumn.kind === 'bin') {
      const bin = histogram.bins[selectedColumn.bin!]!
      return { start: bin.start, end: bin.end }
    }
    // The values left out of a logarithmic scale lead the sorted vector: the negatives, then the zeros.
    return selectedColumn.kind === 'negative' ? { start: 0, end: histogram.negatives } : { start: histogram.negatives, end: histogram.negatives + histogram.zeros }
  })()
  const selectedRows = selectedRange ? Array.from({ length: selectedRange.end - selectedRange.start }, (_, index) => selectedRange.end - 1 - index) : []
  const shownRows = showAll ? selectedRows : selectedRows.slice(0, LIST_LIMIT)
  const leftOut = leftOutOfLogText(histogram, kind)

  return (
    <ReportSection
      id="distributie"
      title={t`Distribuție`}
      lead={few ? t`Toate valorile seriei, de la cea mai mare.` : t`Câte ${entityNoun(kind)} au valori în fiecare interval.`}
      controls={
        few || histogram.constant ? undefined : (
          <>
            <Segments<ValueScale>
              value={scale}
              label={t`Scara valorilor`}
              onChange={(next) => {
                setSelected(null)
                onScaleChange(next)
              }}
              options={[
                { value: 'linear', label: t`Liniar` },
                { value: 'log', label: t`Logaritmic`, disabled: !canLog },
              ]}
            />
            <TableToggle open={tableOpen} onToggle={() => setTableOpen(!tableOpen)} controls={tableId} />
          </>
        )
      }
    >
      {few ? (
        <>
          <SectionNote>{t`Sunt doar ${countText(kind, summary.n)}: prea puține pentru o histogramă.`}</SectionNote>
          <FewValues vector={vector} unit={series.unit} nameOf={nameOf} onShow={onShow} />
        </>
      ) : histogram.constant ? (
        <SectionNote>{t`Toate cele ${countText(kind, summary.n)} au aceeași valoare: ${formatValue(summary.min, series.unit)}.`}</SectionNote>
      ) : (
        <>
          <HistogramChart histogram={histogram} axis={axis} summary={summary} unit={series.unit} kind={kind} band={band} width={width} selected={selectedColumn ? selected : null} onSelect={(column) => {
            setSelected(column)
            setShowAll(false)
          }} />
          <HistogramCaption unit={series.unit} axis={axis} band={band} />
          {leftOut ? <p className="mt-2 text-sm text-muted-foreground">{leftOut}</p> : null}
          <SummaryRow summary={summary} unit={series.unit} kind={kind} />

          {selectedColumn && selectedRange ? (
            <div className="mt-4 border-t pt-3" aria-live="polite">
              <div className="flex items-start gap-3">
                <p className="min-w-0 flex-1 text-sm">
                  <span className="font-semibold">{countText(kind, selectedColumn.count)}</span>
                  <span className="text-muted-foreground">{` · ${selectedColumn.label}`}</span>
                </p>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  aria-label={t`Închide lista intervalului`}
                  className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </div>
              <div className="mt-1">
                <PlaceTable
                  label={t`Locurile din intervalul ales`}
                  kind={kind}
                  valueHead={t`Valoare`}
                  rows={shownRows.map((index) => ({ key: vector.keys[index]!, place: nameOf(vector.keys[index]!), value: formatValue(vector.values[index]!, series.unit) }))}
                  onShow={onShow}
                />
              </div>
              <ShowAllButton shown={LIST_LIMIT} total={selectedRows.length} expanded={showAll} onToggle={() => setShowAll(!showAll)} />
            </div>
          ) : null}

          {tableOpen ? (
            <div id={tableId} className="mt-4 max-h-80 overflow-auto overscroll-contain border-y">
              <table className="w-full text-sm">
                <caption className="sr-only">{t`Intervalele histogramei`}</caption>
                <thead className="sticky top-0 bg-background text-xs text-muted-foreground">
                  <tr className="border-b">
                    <th scope="col" className="py-1.5 pr-3 text-left font-normal">{series.unit ? t`Interval (${series.unit})` : t`Interval`}</th>
                    <th scope="col" className="px-3 py-1.5 text-right font-normal">{entityNoun(kind)}</th>
                    <th scope="col" className="py-1.5 pl-3 text-right font-normal">{t`Din total`}</th>
                  </tr>
                </thead>
                <tbody>
                  {columns.map((column) => (
                    <tr key={`${column.kind}-${column.bin ?? ''}`} className="border-b last:border-b-0">
                      <th scope="row" className="py-1 pr-3 text-left font-normal tabular-nums">
                        {column.kind === 'bin' ? `${formatTick(histogram.bins[column.bin!]!.x0)} – ${formatTick(histogram.bins[column.bin!]!.x1)}` : column.label}
                      </th>
                      <td className="px-3 py-1 text-right tabular-nums">{formatCount(column.count)}</td>
                      <td className="py-1 pl-3 text-right text-muted-foreground tabular-nums">{formatShare(column.count, summary.n)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </>
      )}
    </ReportSection>
  )
}

// ---------------------------------------------------------------------------------------------------------------------
// 2. Valori neobișnuite
// ---------------------------------------------------------------------------------------------------------------------

function RuleNote({ unusual }: Readonly<{ unusual: Unusual }>) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inline-flex h-8 items-center gap-1.5 px-1 text-sm text-muted-foreground hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Info className="size-4" aria-hidden="true" />
          {t`Regula`}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" collisionPadding={12} className="w-80 max-w-[calc(100vw-1.5rem)] space-y-2 p-3 text-sm">
        <p>{t`O valoare este neobișnuită când stă mai departe de sferturi (Q1 și Q3) decât o dată și jumătate distanța dintre ele.`}</p>
        <p className="text-muted-foreground">
          {unusual.scale === 'log'
            ? t`Seria are valori foarte diferite ca mărime, toate peste zero, așa că distanțele se măsoară pe scara logaritmică: contează de câte ori e mai mare o valoare, nu cu cât.`
            : t`Distanțele se măsoară pe valorile ca atare.`}
        </p>
        <p className="text-muted-foreground">{t`Regula și numărul nu se schimbă când alegi altă scară pentru grafic.`}</p>
      </PopoverContent>
    </Popover>
  )
}

function UnusualSection({
  facts,
  axis,
  width,
  unusual,
  ranks,
  stripVariant,
  hint,
}: Readonly<{ facts: SeriesFacts; axis: Axis; width: number; unusual: Unusual; ranks: readonly UnusualRank[]; stripVariant: StripVariant; hint: ReactNode }>) {
  const { series, vector, summary, kind, nameOf, onShow } = facts
  const [showAll, setShowAll] = useState(false)
  const [activeKey, setActiveKey] = useState<string | undefined>(undefined)
  const total = unusual.lowCount + unusual.highCount
  const shown = showAll ? ranks : ranks.slice(0, LIST_LIMIT)
  const lead = t`${entityNoun(kind)} cu valori mult peste sau mult sub celelalte.`

  let body: ReactNode
  if (unusual.status === 'too_few') {
    body = <SectionNote>{t`Sunt doar ${countText(kind, summary.n)}. Regula are nevoie de cel puțin ${MIN_VALUES} ca să poată spune ce este neobișnuit.`}</SectionNote>
  } else if (unusual.status === 'constant') {
    body = <SectionNote>{t`Toate valorile sunt egale: nimic nu iese din rând.`}</SectionNote>
  } else {
    const headline =
      unusual.status === 'concentrated'
        ? t`Cel puțin jumătate au aceeași valoare (${formatValue(summary.median, series.unit)}). ${countText(kind, total)} au alta.`
        : total === 0
          ? t`Nicio valoare neobișnuită: toate stau între praguri.`
          : t`${unusualCountText(kind, total)}: ${formatCount(unusual.highCount)} mult peste, ${formatCount(unusual.lowCount)} mult sub.`
    body = (
      <>
        <p className="text-base font-semibold">{headline}</p>
        {total > 0 ? <p className="mt-0.5 text-sm text-muted-foreground">{t`Adică ${formatShare(total, summary.n)} din ${countText(kind, summary.n)}.`}</p> : null}
        <div className="mt-3">
          <StripChart vector={vector} axis={axis} summary={summary} unusual={unusual} unit={series.unit} nameOf={nameOf} width={width} variant={stripVariant} activeKey={activeKey} />
        </div>
        {hint}
        {total > 0 ? (
          <div className="mt-4">
            <PlaceTable
              label={t`Valorile neobișnuite, de la cea mai îndepărtată`}
              kind={kind}
              valueHead={t`Valoare`}
              extraHead={t`Față de mediană`}
              rows={shown.map((rank) => {
                const value = vector.values[rank.index]!
                return {
                  key: vector.keys[rank.index]!,
                  place: nameOf(vector.keys[rank.index]!),
                  value: formatValue(value, series.unit),
                  extra: summary.median > 0 ? formatFactor(value / summary.median) : '–',
                  extraNote: rank.side === 'high' ? t`mult peste` : t`mult sub`,
                  side: rank.side,
                }
              })}
              onShow={onShow}
              activeKey={activeKey}
              onActive={setActiveKey}
            />
            <ShowAllButton shown={LIST_LIMIT} total={ranks.length} expanded={showAll} onToggle={() => setShowAll(!showAll)} />
          </div>
        ) : null}
      </>
    )
  }

  return (
    <ReportSection id="neobisnuite" title={t`Valori neobișnuite`} lead={lead} controls={unusual.status === 'ok' || unusual.status === 'concentrated' ? <RuleNote unusual={unusual} /> : undefined}>
      {body}
    </ReportSection>
  )
}

// ---------------------------------------------------------------------------------------------------------------------
// 4. Relații
// ---------------------------------------------------------------------------------------------------------------------

function RelationsSection({
  facts,
  versus,
  versusVector,
  options,
  width,
  onVersusChange,
}: Readonly<{ facts: SeriesFacts; versus: ReportSeries | undefined; versusVector: ReportVector; options: readonly ReportSeries[]; width: number; onVersusChange: (seriesId: string) => void }>) {
  const { series, vector, kind, scale, nameOf, onShow } = facts
  const [activeKey, setActiveKey] = useState<string | undefined>(undefined)
  const comparable = versus !== undefined && versus.domain === series.domain
  const pairs = useMemo(() => (comparable ? pairVectors(versusVector, vector) : pairVectors({ keys: [], values: new Float64Array(0) }, vector)), [comparable, versusVector, vector])
  const computed = useMemo(() => {
    const n = pairs.keys.length
    if (n < 3) return undefined
    const sortedX = sortNumbers(pairs.x)
    const xScale = autoScale(sortedX)
    // The side's scale is the report series' own choice; a logarithmic one needs values above zero.
    const sortedY = sortNumbers(pairs.y)
    const yScale: ValueScale = scale === 'log' && sortedY[sortedY.length - 1]! > 0 ? 'log' : 'linear'
    const lowestShown = (sorted: Float64Array, axisScale: ValueScale) => (axisScale === 'log' ? (sorted.find((value) => value > 0) ?? 1) : sorted[0]!)
    const ticks = width < 520 ? 4 : 6
    const xAxis = axisFor(xScale, lowestShown(sortedX, xScale), sortedX[n - 1]!, ticks)
    const yAxis = axisFor(yScale, lowestShown(sortedY, yScale), sortedY[n - 1]!, ticks)
    const trend = fitTrend(pairs.x, pairs.y, xAxis.scale, yAxis.scale)
    const leftOut = xAxis.scale === 'log' || yAxis.scale === 'log' ? pairs.keys.filter((_, index) => (xAxis.scale === 'log' && !(pairs.x[index]! > 0)) || (yAxis.scale === 'log' && !(pairs.y[index]! > 0))).length : 0
    return { xAxis, yAxis, trend, far: trend ? rankResiduals(trend.residuals, LIST_LIMIT) : [], rho: spearman(pairs.x, pairs.y), leftOut }
  }, [pairs, scale, width])

  const picker =
    options.length > 0 && versus ? (
      <label className="flex items-center gap-2 text-sm">
        <span className="text-muted-foreground">{t`față de`}</span>
        <ChoiceSelect
          value={versus.id}
          label={t`Seria cu care compari`}
          onChange={onVersusChange}
          groups={[{ options: options.map((entry) => ({ value: entry.id, label: entry.label })) }]}
          triggerClassName="h-8 w-auto max-w-56 gap-2 rounded-none border-foreground/25 px-2.5 shadow-none"
        />
      </label>
    ) : undefined

  let body: ReactNode
  if (!versus) {
    body = <SectionNote>{t`Harta are o singură serie: nu este nimic cu care s-o compari.`}</SectionNote>
  } else if (!comparable) {
    body = (
      <SectionNote>
        {series.domain === 'group'
          ? t`Nu pot fi comparate: „${series.label}” are o valoare pentru fiecare grup, iar „${versus.label}” una pentru fiecare UAT.`
          : t`Nu pot fi comparate: „${series.label}” are o valoare pentru fiecare UAT, iar „${versus.label}” una pentru fiecare grup.`}
      </SectionNote>
    )
  } else if (!computed) {
    body = <SectionNote>{t`Prea puține locuri au valori în ambele serii pentru o comparație (${formatCount(pairs.keys.length)}).`}</SectionNote>
  } else {
    const { xAxis, yAxis, trend, far, rho, leftOut } = computed
    body = (
      <>
        <p className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
          {rho === undefined ? null : (
            <>
              <span className="text-base font-semibold tabular-nums">{t`Spearman ρ = ${formatCorrelation(rho)}`}</span>
              <span className="text-sm">{correlationWord(rho)}</span>
            </>
          )}
          <span className="text-sm text-muted-foreground">{t`${countText(kind, pairs.keys.length)} cu valori în ambele serii`}</span>
        </p>
        <div className="mt-3">
          <ScatterChart
            pairs={pairs}
            xAxis={xAxis}
            yAxis={yAxis}
            trend={trend}
            far={far}
            xLabel={versus.label}
            yLabel={series.label}
            xUnit={versus.unit}
            yUnit={series.unit}
            nameOf={nameOf}
            width={width}
            labelCount={width < 520 ? 2 : 6}
            activeKey={activeKey}
          />
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          {trend ? t`Linia este tendința pe scările afișate. Punctele cu contur sunt cele mai îndepărtate de ea.` : t`Prea puține puncte pentru o tendință.`}
          {leftOut > 0 ? ` ${t`${countText(kind, leftOut)} cu valori de 0 sau mai mici nu au loc pe o scară logaritmică.`}` : ''}
        </p>

        {trend && far.length > 0 ? (
          <div className="mt-5">
            <h4 className="text-sm font-semibold">{t`Departe de tendință`}</h4>
            <div className="mt-1">
              <PlaceTable
                label={t`Locurile cele mai îndepărtate de tendință`}
                kind={kind}
                valueHead={series.label}
                extraHead={t`Față de tendință`}
                rows={far.map((rank) => ({
                  key: pairs.keys[rank.index]!,
                  place: nameOf(pairs.keys[rank.index]!),
                  value: formatValue(pairs.y[rank.index]!, series.unit),
                  extra: residualText(rank.residual, trend.yScale, series.unit),
                }))}
                onShow={onShow}
                activeKey={activeKey}
                onActive={setActiveKey}
              />
            </div>
          </div>
        ) : null}
      </>
    )
  }

  return (
    <ReportSection id="relatii" title={t`Relații`} lead={versus ? t`Cum se leagă „${series.label}” de „${versus.label}”.` : t`Cum se leagă seria de o altă serie a hărții.`} controls={picker}>
      {body}
    </ReportSection>
  )
}

// ---------------------------------------------------------------------------------------------------------------------
// The report
// ---------------------------------------------------------------------------------------------------------------------

export function MapAnalysisReport({
  model,
  onSeriesChange,
  versusId,
  onVersusChange,
  scale: requestedScale,
  onScaleChange,
  onShowOnMap,
  settings,
  headAction,
  stripVariant = 'dots',
  className,
}: Readonly<MapAnalysisReportProps>) {
  const names = useMapViewerUatNames(model.mapViewType)
  const [measure, size] = useElementSize<HTMLDivElement>()
  const width = size.width

  const allSeries = useMemo(() => reportSeriesOf(model), [model])
  const series = allSeries.find((entry) => entry.id === model.activeSeriesId)
  const rawBySeriesId = model.tableData.unfilteredValuesBySeriesId
  const vector = useMemo(() => buildReportVector(series ? rawBySeriesId.get(series.id) : undefined), [rawBySeriesId, series])
  const summary = useMemo(() => summarize(vector.values), [vector])
  const ownScale = useMemo(() => autoScale(vector.values), [vector])
  const canLog = (summary?.max ?? 0) > 0
  const scale: ValueScale = requestedScale === 'log' ? (canLog ? 'log' : 'linear') : (requestedScale ?? ownScale)

  // The histogram decides the value axis every chart of this series shares. A bar is never under 8 px wide.
  const plotWidth = Math.max(0, width - PLOT_LEFT - PLOT_RIGHT)
  const maxBins = Math.floor(plotWidth / 8)
  const histogram = useMemo(() => buildHistogram(vector.values, { scale, maxBins: Math.max(8, maxBins) }), [maxBins, scale, vector])
  const tickTarget = width < 520 ? 4 : 7
  const axis = useMemo<Axis>(() => {
    const first = histogram.bins[0]
    const last = histogram.bins[histogram.bins.length - 1]
    if (first && last && last.x1 > first.x0) return axisOver(scale, first.x0, last.x1, tickTarget)
    return axisFor(scale, summary?.min ?? 0, summary?.max ?? 1, tickTarget)
  }, [histogram, scale, summary, tickTarget])

  const unusual = useMemo(() => findUnusual(vector.values, ownScale), [ownScale, vector])
  const ranks = useMemo(() => rankUnusual(vector.values, unusual), [unusual, vector])

  const groups = model.activeGroupWorkspace?.groups
  const groupLabels = useMemo(() => new Map((groups ?? []).map((group) => [group.id, group.label?.trim() || group.id])), [groups])
  const nameOf = useMemo(() => {
    const metadata = names.metadata
    return (key: string): PlaceName => {
      const group = groupLabels.get(key)
      if (group !== undefined) return { name: group, context: '' }
      const place = metadata.get(key)
      return place ? { name: place.uatName, context: place.countyName } : { name: `UAT ${key}`, context: '' }
    }
  }, [groupLabels, names.metadata])

  // „Grupuri”: the members' values come from the per-UAT series the groups are made from.
  const memberSeriesId = series ? memberSeriesIdOf(series) : undefined
  const memberVector = useMemo(() => (memberSeriesId === undefined ? undefined : memberSeriesId === series?.id ? vector : buildReportVector(rawBySeriesId.get(memberSeriesId))), [memberSeriesId, rawBySeriesId, series?.id, vector])
  const memberValues = useMemo(() => (memberVector ? numbersByKey(memberVector) : undefined), [memberVector])
  const groupRows = useMemo(() => buildGroupRows(model, memberValues), [memberValues, model])
  const memberSeries = allSeries.find((entry) => entry.id === memberSeriesId)
  const stripContext = useMemo<GroupStripContext | undefined>(() => {
    if (!memberVector || memberVector.values.length === 0) return undefined
    const memberSummary = summarize(memberVector.values)
    if (!memberSummary) return undefined
    // The report's own series: its axis, as above. A grouped series' source: that series' own scale.
    const own = memberSeriesId === series?.id
    const memberScale = own ? scale : autoScale(memberVector.values)
    const lowest = memberScale === 'log' ? (memberVector.values.find((value) => value > 0) ?? 1) : memberSummary.min
    return {
      axis: own ? axis : axisFor(memberScale, lowest, memberSummary.max, 4),
      unit: memberSeries?.unit ?? series?.unit,
      q1: memberSummary.q1,
      median: memberSummary.median,
      q3: memberSummary.q3,
    }
  }, [axis, memberSeries?.unit, memberSeriesId, memberVector, scale, series?.id, series?.unit])

  // „Relații”.
  const resolvedVersusId = useMemo(() => resolveVersusId(allSeries, series?.id, versusId, settings.defaultVersusId), [allSeries, series?.id, settings.defaultVersusId, versusId])
  const versus = allSeries.find((entry) => entry.id === resolvedVersusId)
  const versusVector = useMemo(() => buildReportVector(versus ? rawBySeriesId.get(versus.id) : undefined), [rawBySeriesId, versus])

  if (model.status === 'error' || model.status === 'unavailable') return null
  if (model.status !== 'ready' || !names.ready) {
    return (
      <div ref={measure} className={cn('@container w-full max-w-5xl', className)}>
        <ReportSkeleton />
      </div>
    )
  }
  if (!series) {
    return (
      <div ref={measure} className={cn('@container w-full max-w-5xl', className)}>
        <SectionNote>{t`Harta nu are nicio serie pe care s-o analizăm.`}</SectionNote>
      </div>
    )
  }

  const kind: EntityKind = series.domain === 'group' ? 'group' : model.mapViewType === 'County' ? 'county' : 'uat'
  const universe = Math.max(vector.keys.length, series.domain === 'group' ? (groups?.length ?? 0) : names.metadata.size)
  const onShow = (key: string) => onShowOnMap(series.domain === 'group' ? { kind: 'group', groupId: key } : { kind: 'uat', siruta: key })
  const period = seriesPeriodText(series.id, model.mapState.series)
  const filtersOn = model.mapState.valueFilters.rules.some((rule) => rule.enabled)
  const meta = [period, series.unit, t`${formatCount(vector.keys.length)} din ${countText(kind, universe)} au date`].filter((part): part is string => Boolean(part))
  const shown = settings.sections
  const hasGroups = (groups?.length ?? 0) > 0
  const perInhabitant = perInhabitantSeriesOf(allSeries, series)
  const sizeHint =
    isRawMoney(series) && unusual.highCount > 0 ? (
      <p className="mt-3 text-sm text-muted-foreground">
        {t`Valorile mari țin adesea de mărimea localității.`}{' '}
        {perInhabitant ? (
          <button type="button" onClick={() => onSeriesChange(perInhabitant.id)} className="inline text-left font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">
            {t`Vezi seria pe locuitor: ${perInhabitant.label}`}
          </button>
        ) : shown.relations && versus && isPopulationSeries(versus) && versus.domain === series.domain ? (
          <button
            type="button"
            onClick={(event) => event.currentTarget.closest('[data-analysis-report]')?.querySelector('[data-report-section="relatii"]')?.scrollIntoView({ block: 'start' })}
            className="inline text-left font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t`Vezi mai jos cine iese din rând față de populație`}
          </button>
        ) : null}
      </p>
    ) : null

  const facts: SeriesFacts | undefined = summary ? { series, vector, summary, kind, ownScale, scale, canLog, nameOf, onShow } : undefined

  return (
    <div ref={measure} data-analysis-report="" className={cn('@container w-full max-w-5xl', className)}>
      <header className="flex flex-wrap items-start gap-x-4 gap-y-2 pb-5">
        <div className="min-w-0 flex-1 basis-72">
          <h2 className="sr-only">{t`Analiză: ${series.label}`}</h2>
          <ChoiceSelect
            value={series.id}
            label={t`Seria analizată`}
            onChange={onSeriesChange}
            groups={[{ options: allSeries.map((entry) => ({ value: entry.id, label: entry.label })) }]}
            triggerClassName="-ml-2 h-10 w-auto max-w-full gap-2 border-transparent bg-transparent px-2 text-lg font-semibold shadow-none hover:bg-muted"
          />
          <p className="mt-0.5 text-sm text-muted-foreground" data-report-meta="">
            {meta.join(' · ')}
          </p>
          <p className="text-sm text-muted-foreground">{mapViewerSource(model).text}</p>
          {filtersOn ? <p className="mt-1 text-sm text-muted-foreground">{t`Filtrele hărții nu se aplică analizei.`}</p> : null}
        </div>
        {headAction}
      </header>

      {!facts ? (
        <SectionNote className="border-t pt-6">{t`Seria nu are nicio valoare.`}</SectionNote>
      ) : width === 0 ? null : (
        <div key={series.id}>
          {shown.distribution ? <DistributionSection facts={facts} histogram={histogram} axis={axis} width={width} model={model} onScaleChange={onScaleChange} /> : null}
          {shown.unusual ? <UnusualSection facts={facts} axis={axis} width={width} unusual={unusual} ranks={ranks} stripVariant={stripVariant} hint={sizeHint} /> : null}
          {shown.groups && hasGroups ? (
            <ReportSection id="grupuri" title={t`Grupuri`} lead={t`${model.activeGroupWorkspace?.label ?? ''}: fiecare grup și membrii lui, pe aceeași scară.`}>
              <GroupRows
                rows={groupRows}
                unit={series.unit}
                valueLabel={isFinancialPerCapita(series.definition) ? t`Pe locuitor` : t`Total`}
                strip={stripContext}
                stripLabel={memberSeries ? t`${memberSeries.label}, pe UAT` : t`Membrii, pe UAT`}
                nameOf={nameOf}
                onShowGroup={(groupId) => onShowOnMap({ kind: 'group', groupId })}
                onShowPlace={(key) => onShowOnMap({ kind: 'uat', siruta: key })}
              />
            </ReportSection>
          ) : null}
          {shown.relations ? (
            <RelationsSection
              facts={facts}
              versus={versus}
              versusVector={versusVector}
              options={allSeries.filter((entry) => entry.id !== series.id)}
              width={width}
              onVersusChange={onVersusChange}
            />
          ) : null}
        </div>
      )}
    </div>
  )
}
