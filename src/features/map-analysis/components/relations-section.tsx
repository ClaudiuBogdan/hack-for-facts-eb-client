import { useId, useMemo, useState, type ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { ChoiceSelect } from '@/components/ui/choice-select'
import type { ReportSeries, ReportVector } from '../model/input'
import { EMPTY_VECTOR, isSameDomain, pairVectors } from '../model/report-model'
import { correlationWord, countText, formatCorrelation, formatCount, formatValue, hasVisibleRelationship, isOnTrend, residualText } from '../stats/format'
import { axisFor } from '../stats/scale'
import { autoScale, fitTrend, MIN_VALUES, rankResiduals, sortNumbers, spearman, type ValueScale } from '../stats/stats'
import { PlaceTable, type PlaceRow } from './place-table'
import { LIST_LIMIT, NARROW_WIDTH, type SeriesFacts } from './report-layout'
import { ReportSection, SectionNote, ShowAllButton, TableToggle } from './report-parts'
import { ScatterChart } from './scatter'

/**
 * „Relații”: how the analysed series relates to a „față de” series of the same places. A scatter with an OLS trend on
 * the scales shown, Spearman's ρ, and the places farthest from the trend listed (the chart's keyboard path).
 *
 * ρ and its word need `MIN_VALUES` pairs, as the trend does: from 3 pairs ρ can only be ±0.5 or ±1, a strong word for
 * chance. The trend and its list are shown only when ρ finds a visible relationship (|ρ| ≥ 0.2).
 */

export interface RelationsSectionProps {
  readonly facts: SeriesFacts
  /** The „față de” series; absent when the map has no other. */
  readonly versus: ReportSeries | undefined
  readonly versusVector: ReportVector
  /** The API gives no values for the „față de” series. */
  readonly isVersusRefused: boolean
  /** The series a reader may compare with: every other series of the map. */
  readonly options: readonly ReportSeries[]
  readonly width: number
  readonly onVersusChange: (seriesId: string) => void
}

export function RelationsSection({ facts, versus, versusVector, isVersusRefused, options, width, onVersusChange }: Readonly<RelationsSectionProps>) {
  const { series, vector, kind, scale, nameOf, onShow } = facts
  const unit = series.unit
  const [activeKey, setActiveKey] = useState<string | undefined>(undefined)
  const [tableOpen, setTableOpen] = useState(false)
  const [showAllPairs, setShowAllPairs] = useState(false)
  const tableId = useId()
  const comparable = versus !== undefined && isSameDomain(versus, series)
  const pairs = useMemo(() => pairVectors(comparable ? versusVector : EMPTY_VECTOR, vector), [comparable, versusVector, vector])
  const narrow = width < NARROW_WIDTH
  const computed = useMemo(() => {
    const n = pairs.keys.length
    if (n < 3) return undefined
    const sortedX = sortNumbers(pairs.x)
    const xScale = autoScale(sortedX)
    // The side's scale is the report series' own choice; a logarithmic one needs values above zero.
    const sortedY = sortNumbers(pairs.y)
    const yScale: ValueScale = scale === 'log' && sortedY[sortedY.length - 1]! > 0 ? 'log' : 'linear'
    const lowestShown = (sorted: Float64Array, axisScale: ValueScale) => (axisScale === 'log' ? (sorted.find((value) => value > 0) ?? 1) : sorted[0]!)
    const ticks = narrow ? 4 : 6
    const xAxis = axisFor(xScale, lowestShown(sortedX, xScale), sortedX[n - 1]!, ticks)
    const yAxis = axisFor(yScale, lowestShown(sortedY, yScale), sortedY[n - 1]!, ticks)
    const rho = n >= MIN_VALUES ? spearman(pairs.x, pairs.y) : undefined
    const related = rho !== undefined && hasVisibleRelationship(rho)
    const fitted = fitTrend(pairs.x, pairs.y, xAxis.scale, yAxis.scale)
    const trend = related ? fitted : undefined
    const leftOut =
      xAxis.scale === 'log' || yAxis.scale === 'log'
        ? pairs.keys.filter((_, index) => (xAxis.scale === 'log' && !(pairs.x[index]! > 0)) || (yAxis.scale === 'log' && !(pairs.y[index]! > 0))).length
        : 0
    // From 8 pairs, ρ is undefined only when a side has one value everywhere: the analysed series' own, or the other's.
    const flat: 'series' | 'versus' | undefined =
      n >= MIN_VALUES && rho === undefined ? (sortedY[0] === sortedY[n - 1] ? 'series' : sortedX[0] === sortedX[n - 1] ? 'versus' : undefined) : undefined
    // A place that reads as „pe tendință” is not far from it: a perfect fit lists none.
    const far = trend ? rankResiduals(trend.residuals, LIST_LIMIT).filter((rank) => !isOnTrend(rank.residual, trend.yScale, unit)) : []
    return { xAxis, yAxis, trend, hidden: fitted !== undefined && !related, far, onTrend: trend !== undefined && far.length === 0, flat, rho, leftOut }
  }, [narrow, pairs, scale, unit])

  // The lists' rows, formatted once per data: pointing at a row (`activeKey`) redraws that row only (`PlaceTable`).
  const versusUnit = versus?.unit
  const pairRows = useMemo<PlaceRow[]>(() => {
    if (!tableOpen) return []
    const count = showAllPairs ? pairs.keys.length : Math.min(LIST_LIMIT, pairs.keys.length)
    // The largest value of the series analysed first (the pairs come in its ascending order).
    return Array.from({ length: count }, (_, offset) => pairs.keys.length - 1 - offset).map((index) => ({
      key: pairs.keys[index]!,
      place: nameOf(pairs.keys[index]!),
      value: formatValue(pairs.y[index]!, unit),
      extra: formatValue(pairs.x[index]!, versusUnit),
    }))
  }, [nameOf, pairs, showAllPairs, tableOpen, unit, versusUnit])
  const farRows = useMemo<PlaceRow[]>(() => {
    if (!computed?.trend) return []
    const trend = computed.trend
    return computed.far.map((rank) => ({
      key: pairs.keys[rank.index]!,
      place: nameOf(pairs.keys[rank.index]!),
      value: formatValue(pairs.y[rank.index]!, unit),
      extra: residualText(rank.residual, trend.yScale, unit),
    }))
  }, [computed, nameOf, pairs.keys, pairs.y, unit])

  const picker =
    options.length > 0 && versus ? (
      <label className="flex items-center gap-2 text-sm">
        <span className="text-muted-foreground">{t`against`}</span>
        <ChoiceSelect
          value={versus.id}
          label={t`The series you compare with`}
          onChange={onVersusChange}
          groups={[{ options: options.map((entry) => ({ value: entry.id, label: entry.label })) }]}
          triggerClassName="h-8 w-auto max-w-56 gap-2 rounded-none border-foreground/25 px-2.5 shadow-none"
        />
      </label>
    ) : undefined

  // The scatter's equivalent for a keyboard or a screen reader: every pair, with both values.
  const controls =
    picker || computed ? (
      <>
        {picker}
        {computed ? <TableToggle open={tableOpen} onToggle={() => setTableOpen(!tableOpen)} controls={tableId} /> : null}
      </>
    ) : undefined

  const seriesLabel = series.label
  const versusLabel = versus?.label ?? ''
  const pairCount = countText(kind, pairs.keys.length)

  let body: ReactNode
  if (!versus) {
    body = <SectionNote>{t`The map has a single series: there is nothing to compare it with.`}</SectionNote>
  } else if (!comparable) {
    body = (
      <SectionNote>
        {series.domain === versus.domain
          ? t`They cannot be compared: “${seriesLabel}” and “${versusLabel}” have one value per group, but of different group sets.`
          : series.domain === 'group'
            ? t`They cannot be compared: “${seriesLabel}” has one value per group, and “${versusLabel}” one per UAT.`
            : t`They cannot be compared: “${seriesLabel}” has one value per UAT, and “${versusLabel}” one per group.`}
      </SectionNote>
    )
  } else if (isVersusRefused) {
    body = <SectionNote>{t`Serie indisponibilă`}</SectionNote>
  } else if (!computed) {
    const shared = formatCount(pairs.keys.length)
    body = <SectionNote>{t`Too few places have values in both series for a comparison (${shared}).`}</SectionNote>
  } else {
    const { xAxis, yAxis, trend, hidden, far, onTrend, flat, rho, leftOut } = computed
    const flatLabel = flat === 'series' ? series.label : versus.label
    const leftOutCount = countText(kind, leftOut)
    const min = MIN_VALUES
    const trendNote = trend
      ? onTrend
        ? t`Every point lies on the trend.`
        : t`The line is the trend on the scales shown. The ringed points are the farthest from it.`
      : hidden
        ? t`No trend line: the two series show no visible relationship.`
        : pairs.keys.length < MIN_VALUES || flat
          ? ''
          : t`Too few points for a trend.`
    body = (
      <>
        <p className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
          {rho === undefined ? null : (
            <>
              <span className="text-base font-semibold tabular-nums">{`Spearman ρ = ${formatCorrelation(rho)}`}</span>
              <span className="text-sm">{correlationWord(rho)}</span>
            </>
          )}
          <span className="text-sm text-muted-foreground">{t`${pairCount} with values in both series`}</span>
        </p>
        {flat ? <p className="mt-1 text-sm text-muted-foreground">{t`We cannot measure the relationship: “${flatLabel}” has the same value in every place.`}</p> : null}
        {pairs.keys.length < MIN_VALUES ? (
          <p className="mt-1 text-sm text-muted-foreground">{t`Too few places with values in both series to measure how they relate: it takes at least ${min}.`}</p>
        ) : null}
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
            labelCount={narrow ? 2 : 6}
            activeKey={activeKey}
          />
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          {trendNote}
          {leftOut > 0 ? ` ${t`${leftOutCount} with values of 0 or less have no place on a logarithmic scale.`}` : ''}
        </p>

        {tableOpen ? (
          <div id={tableId} className="mt-4">
            <PlaceTable
              label={t`The places with values in both series`}
              kind={kind}
              valueHead={series.label}
              extraHead={versus.label}
              rows={pairRows}
              onShow={onShow}
              activeKey={activeKey}
              onActive={setActiveKey}
            />
            <ShowAllButton shown={LIST_LIMIT} total={pairs.keys.length} expanded={showAllPairs} onToggle={() => setShowAllPairs(!showAllPairs)} />
          </div>
        ) : null}

        {trend && far.length > 0 ? (
          <div className="mt-5">
            <h4 className="text-sm font-semibold">{t`Far from the trend`}</h4>
            <div className="mt-1">
              <PlaceTable
                label={t`The places farthest from the trend`}
                kind={kind}
                valueHead={series.label}
                extraHead={t`Against the trend`}
                rows={farRows}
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
    <ReportSection
      id="relations"
      title={t`Relations`}
      lead={versus ? t`How “${seriesLabel}” relates to “${versusLabel}”.` : t`How the series relates to another series of the map.`}
      controls={controls}
    >
      {body}
    </ReportSection>
  )
}
