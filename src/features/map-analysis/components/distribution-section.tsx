import { useId, useMemo, useState } from 'react'
import { t } from '@lingui/core/macro'
import { X } from 'lucide-react'
import { isFinancialPerCapita } from '@/lib/map-series/financial-groups'
import { cn } from '@/lib/utils'
import type { ClassBand, ReportSeries, ReportVector } from '../model/input'
import { countText, entityNoun, entityNounInSentence, formatBinRange, formatCount, formatShare, formatValue, type EntityKind } from '../stats/format'
import type { Axis } from '../stats/scale'
import { MIN_VALUES, type Histogram, type Summary, type ValueScale } from '../stats/stats'
import { HistogramCaption, HistogramChart } from './histogram'
import { histogramColumns } from './histogram-columns'
import { PlaceTable } from './place-table'
import { LIST_LIMIT, type PlaceName, type SeriesFacts } from './report-layout'
import { MapLink, ReportSection, SectionNote, Segments, ShowAllButton, TableToggle } from './report-parts'

/**
 * „Distribuție”: how the values spread. A histogram on the report's scale with the median and the quartiles, the map's
 * colours under the axis, a summary row, the bin table as its equivalent; a bar's places listed under the chart.
 */

/** A rate per place (per inhabitant, a percentage, any unit „per” something): its mean is not the rate of the whole. */
function isRate(series: ReportSeries): boolean {
  const unit = series.unit ?? ''
  return isFinancialPerCapita(series.definition) || unit.includes('%') || unit.includes('/')
}

/** What the mean is not, in a muted line under the row: pulled up by the largest values; for a rate, not the whole's. */
function meanNote(summary: Summary, series: ReportSeries, kind: EntityKind): string | undefined {
  const nouns = entityNounInSentence(kind)
  const parts = [
    summary.mean > summary.median ? t`The mean is pulled up by the largest values.` : undefined,
    isRate(series) ? t`It is the plain mean across the ${nouns}, not the value of all of them together.` : undefined,
  ].filter((part): part is string => part !== undefined)
  return parts.length > 0 ? parts.join(' ') : undefined
}

function SummaryRow({ summary, series, kind }: Readonly<{ summary: Summary; series: ReportSeries; kind: EntityKind }>) {
  const unit = series.unit
  // In two columns (a phone) the pairs read across: the ends, the quartiles, the two centres. With ties, Q1 and Q3 are
  // values a quarter of the places reach or pass, so the words say „at most” and „at least”.
  const items = [
    { key: 'min', label: t`Minimum`, value: formatValue(summary.min, unit), order: 'order-1' },
    { key: 'q1', label: t`Q1 · a quarter have at most`, value: formatValue(summary.q1, unit), order: 'order-3' },
    { key: 'median', label: t`Median`, value: formatValue(summary.median, unit), strong: true, order: 'order-5' },
    { key: 'q3', label: t`Q3 · a quarter have at least`, value: formatValue(summary.q3, unit), order: 'order-4' },
    { key: 'max', label: t`Maximum`, value: formatValue(summary.max, unit), order: 'order-2' },
    { key: 'mean', label: t`Mean`, value: formatValue(summary.mean, unit), order: 'order-6' },
    { key: 'n', label: entityNoun(kind), value: formatCount(summary.n), order: 'order-7' },
  ]
  const note = meanNote(summary, series, kind)
  return (
    <>
      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t pt-3 @md:grid-cols-4 @4xl:grid-cols-[repeat(7,auto)] @4xl:justify-between">
        {items.map((item) => (
          <div key={item.key} className={cn('min-w-0 @md:order-none', item.order)}>
            <dt className="text-xs text-muted-foreground">{item.label}</dt>
            <dd className={cn('text-sm tabular-nums whitespace-nowrap', item.strong ? 'font-semibold' : 'font-medium')}>{item.value}</dd>
          </div>
        ))}
      </dl>
      {note ? <p className="mt-2 text-xs text-muted-foreground">{note}</p> : null}
    </>
  )
}

/** Fewer than eight values: no histogram to draw, so every value is shown, the largest first. */
function FewValues({ vector, unit, nameOf, onShow }: Readonly<{ vector: ReportVector; unit: string | undefined; nameOf: (key: string) => PlaceName; onShow?: (key: string) => void }>) {
  const max = Math.max(0, ...vector.values)
  const rows = vector.keys.map((key, index) => ({ key, value: vector.values[index]! })).reverse()
  return (
    <ul className="mt-3 border-b" aria-label={t`Every value of the series`}>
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
            {onShow ? <MapLink name={place.name} onClick={() => onShow(row.key)} /> : <span aria-hidden="true" />}
          </li>
        )
      })}
    </ul>
  )
}

function leftOutOfLogText(histogram: Histogram, kind: EntityKind): string | undefined {
  if (histogram.scale !== 'log' || histogram.zeros + histogram.negatives === 0) return undefined
  const zeros = countText(kind, histogram.zeros)
  const negatives = countText(kind, histogram.negatives)
  const parts = [histogram.zeros > 0 ? t`${zeros} with the value 0` : undefined, histogram.negatives > 0 ? t`${negatives} with values below 0` : undefined].filter(
    (part): part is string => part !== undefined,
  )
  const leftOut = parts.join(t` and `)
  return t`${leftOut}: they have no place on a logarithmic scale, so they are counted apart, left of the axis.`
}

export interface DistributionSectionProps {
  readonly facts: SeriesFacts
  readonly histogram: Histogram
  readonly axis: Axis
  readonly band: ClassBand
  readonly width: number
  /** The data allows a logarithmic scale (some value above zero). */
  readonly canLog: boolean
  readonly onScaleChange: (scale: ValueScale) => void
}

export function DistributionSection({ facts, histogram, axis, band, width, canLog, onScaleChange }: Readonly<DistributionSectionProps>) {
  const { series, vector, summary, kind, scale, nameOf, onShow } = facts
  // A bar is chosen among these bins: a re-bin (a resize, a scale from the link) lets it go.
  const [choice, setChoice] = useState<{ readonly histogram: Histogram; readonly column: number } | null>(null)
  const selected = choice !== null && choice.histogram === histogram ? choice.column : null
  const setSelected = (column: number | null) => setChoice(column === null ? null : { histogram, column })
  const [tableOpen, setTableOpen] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const tableId = useId()
  const few = summary.n < MIN_VALUES
  // Every value the same. Not the histogram's `constant`: on a logarithmic scale that says only the values above zero
  // are alike, and the zeros or negatives beside them still have their column.
  const alike = summary.min === summary.max
  const columns = useMemo(() => histogramColumns(histogram, series.unit), [histogram, series.unit])
  const selectedColumn = selected !== null ? columns[selected] : undefined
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
  const noun = entityNoun(kind)
  const nounInSentence = entityNounInSentence(kind)
  const count = countText(kind, summary.n)
  const minValue = formatValue(summary.min, series.unit)
  const unit = series.unit

  return (
    <ReportSection
      id="distribution"
      title={t`Distribution`}
      lead={few ? t`Every value of the series, the largest first.` : t`How many ${nounInSentence} have values in each range.`}
      controls={
        few || alike ? undefined : (
          <>
            <Segments<ValueScale>
              value={scale}
              label={t`Scale of the values`}
              onChange={(next) => {
                setSelected(null)
                onScaleChange(next)
              }}
              options={[
                { value: 'linear', label: t`Linear` },
                { value: 'log', label: t`Logarithmic`, disabled: !canLog },
              ]}
            />
            <TableToggle open={tableOpen} onToggle={() => setTableOpen(!tableOpen)} controls={tableId} />
          </>
        )
      }
    >
      {few ? (
        <>
          <SectionNote>{t`There are only ${count}: too few for a histogram.`}</SectionNote>
          <FewValues vector={vector} unit={series.unit} nameOf={nameOf} onShow={onShow} />
        </>
      ) : alike ? (
        <SectionNote>{t`All ${count} have the same value: ${minValue}.`}</SectionNote>
      ) : (
        <>
          <HistogramChart
            histogram={histogram}
            axis={axis}
            summary={summary}
            unit={series.unit}
            kind={kind}
            band={band}
            width={width}
            selected={selectedColumn ? selected : null}
            onSelect={(column) => {
              setSelected(column)
              setShowAll(false)
            }}
          />
          <HistogramCaption unit={series.unit} axis={axis} band={band} />
          {leftOut ? <p className="mt-2 text-sm text-muted-foreground">{leftOut}</p> : null}
          <SummaryRow summary={summary} series={series} kind={kind} />
          {/* Always there, so a screen reader hears the chosen range's count line, not the list under it. */}
          <p className="sr-only" aria-live="polite">
            {selectedColumn ? `${countText(kind, selectedColumn.count)} · ${selectedColumn.label}` : ''}
          </p>

          {selectedColumn && selectedRange ? (
            <div className="mt-4 border-t pt-3">
              <div className="flex items-start gap-3">
                <p className="min-w-0 flex-1 text-sm">
                  <span className="font-semibold">{countText(kind, selectedColumn.count)}</span>
                  <span className="text-muted-foreground">{` · ${selectedColumn.label}`}</span>
                </p>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  aria-label={t`Close the range's list`}
                  className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </div>
              <div className="mt-1">
                <PlaceTable
                  label={t`The places in the chosen range`}
                  kind={kind}
                  valueHead={t`Value`}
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
                <caption className="sr-only">{t`The histogram's ranges`}</caption>
                <thead className="sticky top-0 bg-background text-xs text-muted-foreground">
                  <tr className="border-b">
                    <th scope="col" className="py-1.5 pr-3 text-left font-normal">
                      {unit ? t`Range (${unit})` : t`Range`}
                    </th>
                    <th scope="col" className="px-3 py-1.5 text-right font-normal">
                      {noun}
                    </th>
                    <th scope="col" className="py-1.5 pl-3 text-right font-normal">
                      {t`Of the total`}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {columns.map((column) => (
                    <tr key={`${column.kind}-${column.bin ?? ''}`} className="border-b last:border-b-0">
                      <th scope="row" className="py-1 pr-3 text-left font-normal tabular-nums">
                        {column.kind === 'bin'
                          ? formatBinRange(histogram.bins[column.bin!]!.x0, histogram.bins[column.bin!]!.x1, column.bin === histogram.bins.length - 1, undefined)
                          : column.label}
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
