import { startTransition, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { cn } from '@/lib/utils'
import type { AnalysisReportSettings } from '@/schemas/advanced-map-analytics'
import { resolveReportSeriesId, type MapAnalysisInput, type ReportSeries, type ReportVector } from '../model/input'
import { EMPTY_VECTOR, groupValueKind, isPopulationSeries, isRawMoney, memberSeriesIdOf, perInhabitantSeriesOf, placesOnMap, resolveVersusId, type GroupValueKind } from '../model/report-model'
import { countText, entityNounInSentence, formatCount, type EntityKind } from '../stats/format'
import { axisFor, axisOver, type Axis } from '../stats/scale'
import { autoScale, buildHistogram, countUnusualForPresets, findUnusual, rankUnusual, summarize, unusualRuleScale, type ValueScale } from '../stats/stats'
import { DistributionSection } from './distribution-section'
import type { GroupStripContext } from './group-strip'
import { GroupsSection } from './groups-section'
import { RelationsSection } from './relations-section'
import { ReportHead } from './report-head'
import { NARROW_WIDTH, PLOT_LEFT, PLOT_RIGHT, REPORT_DEFAULT_WIDTH, type PlaceName, type SeriesFacts } from './report-layout'
import { SectionNote } from './report-parts'
import { UnusualSection } from './unusual-section'
import { resolveUnusualK } from './unusual-k'
import { useElementWidth } from './use-element-width'

/**
 * „Analiză” as a report: a head line and four sections, read top to bottom, each answering one question of the
 * reader's (how the values spread, which places are unusual, how the groups compare, how two series relate). One
 * component for the editor's Analysis view and the public page's: it reads a `MapAnalysisInput`, never a host's model.
 *
 * One series, one scale: the scale the reader picks in „Distribuție” (or the series' own) is the histogram's axis, the
 * strip plot's, the group strips' and the scatter's side.
 */

/** The reader's choices; absent: the author's default, else the report's own. The public page keeps them in the link. */
export interface MapAnalysisReader {
  readonly seriesId?: string
  /** The „față de” series of „Relații”. */
  readonly versusId?: string
  readonly scale?: ValueScale
  /** The unusual rule's k (1–6, step 0,5). */
  readonly k?: number
}

/** A place to select on the map: a UAT (or county) by its code, or a group of the active set by its id. */
export interface MapAnalysisShowTarget {
  readonly kind: 'place' | 'group'
  /**
   * The series the map shows it on, always one of the input's: the analysed series when it has values for that kind;
   * else, for a group, the grouped series made from the analysed one whose groups' values are the rows', and for a
   * place, the per-UAT series a grouped one is made from; else the analysed series.
   */
  readonly seriesId: string
  /** A SIRUTA (or county) code for a place, a group id for a group. */
  readonly key: string
}

export interface MapAnalysisReportProps {
  /**
   * Built by the host for the analysed series (`resolveReportSeriesId`): its class band and group rows are that series'.
   * The host keeps it, and every part of it (`series`, `vectors` and each vector, `uatMeta`, `groups.rows`), the same
   * object from one render to the next until the data changes: every statistic and both canvases are memoised on those
   * identities, so a rebuilt input recomputes the histogram, the fences, the trend and redraws the dots on each render.
   */
  readonly input: MapAnalysisInput
  readonly settings: AnalysisReportSettings
  readonly reader: MapAnalysisReader
  /** The reader's choices that change; the others stay. A new `seriesId` asks the host for that series' input. */
  readonly onReaderChange: (next: Partial<MapAnalysisReader>) => void
  readonly onShowOnMap: (target: MapAnalysisShowTarget) => void
  /** Whether the host can show such a target; absent, every one. A group pin it cannot show is not offered. */
  readonly canShowOnMap?: (target: Pick<MapAnalysisShowTarget, 'kind' | 'seriesId'>) => boolean
  /** The editor's „Setări analiză”, at the head's right. */
  readonly authorControls?: ReactNode
  readonly className?: string
}

/** The sections, in their order: Distribution, Unusual values, Groups, Relations. */
const SECTION_COUNT = 4

const subscribeToNothing = () => () => {}

/**
 * How many sections are drawn, counted in their order. On the server, and in the render that hydrates its HTML, all of
 * them. Mounted in the browser (a switch to Analysis, the editor), Distribution first and then one more per render, each
 * in a transition of its own: the work is spread over several tasks, never one long one that freezes a phone. A section
 * comes below the ones drawn, so nothing drawn moves.
 */
function useSectionsDrawn(): number {
  // False on the server and in the hydration render (the server's snapshot), true in a render that mounts in the browser.
  const inBrowser = useSyncExternalStore(subscribeToNothing, () => true, () => false)
  const [drawn, setDrawn] = useState(() => (inBrowser ? 1 : SECTION_COUNT))
  useEffect(() => {
    if (drawn < SECTION_COUNT) startTransition(() => setDrawn(drawn + 1))
  }, [drawn])
  return drawn
}

/** The group value column's head, by what the value is (`groupValueKind`). */
function groupValueLabel(kind: GroupValueKind): string {
  if (kind === 'per_inhabitant') return t`Per inhabitant`
  if (kind === 'first') return t`First member`
  if (kind === 'value') return t`Value`
  return t`Total`
}

export function MapAnalysisReport({ input, settings, reader, onReaderChange, onShowOnMap, canShowOnMap, authorControls, className }: Readonly<MapAnalysisReportProps>) {
  // The sections are drawn for a default width until measured, so the server's HTML has them (`REPORT_DEFAULT_WIDTH`).
  const [measure, width, measured] = useElementWidth<HTMLDivElement>(REPORT_DEFAULT_WIDTH)
  const drawn = useSectionsDrawn()
  const shown = settings.sections
  // A section's statistics are computed once it is drawn.
  const unusualDrawn = shown.unusual && drawn > 1
  const groupsDrawn = shown.groups && drawn > 2

  const seriesId = resolveReportSeriesId(input, reader.seriesId, settings.defaultSeriesId)
  const series = input.series.find((entry) => entry.id === seriesId)
  const uatMeta = input.uatMeta
  // Only the map's places count: a value for a code the map has no place for is left out (a group series is the groups').
  const onTheMap = (found: ReportVector | undefined, domain: ReportSeries['domain'] | undefined) => (found && domain === 'uat' ? placesOnMap(found, uatMeta) : found)
  const vector = onTheMap(series ? input.vectors.get(series.id) : undefined, series?.domain) ?? EMPTY_VECTOR
  const summary = useMemo(() => summarize(vector.values), [vector])
  const ownScale = useMemo(() => autoScale(vector.values), [vector])
  // The unusual rule's scale is decided on the values above zero; a zero or a negative is counted apart from the rule.
  const ruleScale = useMemo(() => unusualRuleScale(vector.values), [vector])
  const canLog = (summary?.max ?? 0) > 0
  const scale: ValueScale = reader.scale === 'log' ? (canLog ? 'log' : 'linear') : (reader.scale ?? ownScale)

  // The histogram decides the value axis every chart of this series shares. A bar is never under 8 px wide.
  const plotWidth = Math.max(0, width - PLOT_LEFT - PLOT_RIGHT)
  const maxBins = Math.max(8, Math.floor(plotWidth / 8))
  const histogram = useMemo(() => buildHistogram(vector.values, { scale, maxBins }), [maxBins, scale, vector])
  const tickTarget = width < NARROW_WIDTH ? 4 : 7
  const axis = useMemo<Axis>(() => {
    const first = histogram.bins[0]
    const last = histogram.bins[histogram.bins.length - 1]
    if (first && last && last.x1 > first.x0) return axisOver(scale, first.x0, last.x1, tickTarget)
    // One value binned (every value alike, or on a logarithmic scale every value above zero): an axis around it.
    return axisFor(scale, first?.x0 ?? summary?.min ?? 0, last?.x1 ?? summary?.max ?? 1, tickTarget)
  }, [histogram, scale, summary, tickTarget])

  // The rule follows the series' own scale, never the one shown, so the count does not move with a display choice.
  const k = resolveUnusualK(reader.k, settings.unusualK)
  const unusual = useMemo(() => (unusualDrawn ? findUnusual(vector.values, ruleScale, k) : undefined), [k, ruleScale, unusualDrawn, vector])
  const ranks = useMemo(() => (unusual ? rankUnusual(vector.values, unusual) : undefined), [unusual, vector])
  const presetCounts = useMemo(() => (unusualDrawn ? countUnusualForPresets(vector.values, ruleScale) : undefined), [ruleScale, unusualDrawn, vector])

  const groupRows = input.groups?.rows
  const domain = series?.domain
  const nameOf = useMemo(() => {
    const groupLabels = new Map((groupRows ?? []).map((row) => [row.id, row.label]))
    const placeOf = (key: string): PlaceName | undefined => {
      const place = uatMeta.get(key)
      return place ? { name: place.name, context: place.county } : undefined
    }
    const groupOf = (key: string): PlaceName | undefined => {
      const label = groupLabels.get(key)
      return label === undefined ? undefined : { name: label, context: '' }
    }
    return (key: string): PlaceName => (domain === 'group' ? (groupOf(key) ?? placeOf(key)) : (placeOf(key) ?? groupOf(key))) ?? { name: `UAT ${key}`, context: '' }
  }, [domain, groupRows, uatMeta])

  // „Grupuri”: the members' values come from the per-UAT series the groups are made from: the host's, which it reads
  // even when the map does not offer that series, else the map's own series of that id.
  const memberSeriesId = series ? memberSeriesIdOf(series) : undefined
  const hostMember = input.groups?.member?.id === memberSeriesId ? input.groups?.member : undefined
  const memberSeries: ReportSeries | undefined = hostMember ?? input.series.find((entry) => entry.id === memberSeriesId)
  const memberVector =
    memberSeriesId === undefined ? undefined : memberSeriesId === series?.id ? vector : onTheMap(hostMember?.vector ?? input.vectors.get(memberSeriesId), 'uat')
  const memberUnit = memberSeries?.unit ?? series?.unit
  const stripContext = useMemo<GroupStripContext | undefined>(() => {
    if (!groupsDrawn || !memberVector || memberVector.values.length === 0) return undefined
    const memberSummary = summarize(memberVector.values)
    if (!memberSummary) return undefined
    // The report's own series: its axis, as above. A grouped series' source: that series' own scale.
    const own = memberVector === vector
    const memberScale = own ? scale : autoScale(memberVector.values)
    const lowest = memberScale === 'log' ? (memberVector.values.find((value) => value > 0) ?? 1) : memberSummary.min
    return {
      axis: own ? axis : axisFor(memberScale, lowest, memberSummary.max, 4),
      unit: memberUnit,
      q1: memberSummary.q1,
      median: memberSummary.median,
      q3: memberSummary.q3,
      zeroLane: memberScale === 'log' && !(memberVector.values[0]! > 0),
    }
  }, [axis, groupsDrawn, memberUnit, memberVector, scale, vector])

  // „Relații”.
  const versusId = resolveVersusId(input.series, series?.id, reader.versusId, settings.defaultVersusId)
  const versus = input.series.find((entry) => entry.id === versusId)
  const versusVector = onTheMap(versus ? input.vectors.get(versus.id) : undefined, versus?.domain) ?? EMPTY_VECTOR
  const versusOptions = useMemo(() => input.series.filter((entry) => entry.id !== series?.id), [input.series, series?.id])

  if (!series) {
    return (
      <div ref={measure} data-analysis-report="" className={cn('@container w-full max-w-5xl', className)}>
        <SectionNote>{t`The map has no series to analyse.`}</SectionNote>
      </div>
    )
  }

  const kind: EntityKind = series.domain === 'group' ? 'group' : input.placeKind === 'county' ? 'county' : 'uat'
  const universe = Math.max(vector.keys.length, series.domain === 'group' ? (groupRows?.length ?? 0) : uatMeta.size)
  const covered = formatCount(vector.keys.length)
  // No places known (their names could not be read): every value counts, and the head claims no share of the map.
  const placesKnown = series.domain === 'group' || uatMeta.size > 0
  const universeText = placesKnown ? countText(kind, universe) : `? ${entityNounInSentence(kind)}`
  const ownKind = series.domain === 'group' ? 'group' : 'place'
  const valueKind = groupValueKind(series, memberSeries)
  // The series that shows the other kind, when the map offers it: the grouped series made from this one whose groups'
  // values are those the rows show (not „first member” beside a total), or the one this grouped series is made from.
  const groupedSeriesId =
    series.domain === 'group'
      ? series.id
      : input.series.find((entry) => entry.domain === 'group' && memberSeriesIdOf(entry) === series.id && groupValueKind(entry, memberSeries) === valueKind)?.id
  const placeSeriesId = series.domain === 'group' ? input.series.find((entry) => entry.id === memberSeries?.id)?.id : series.id
  const show = (target: MapAnalysisShowTarget['kind'], key: string) =>
    onShowOnMap({ kind: target, seriesId: (target === 'group' ? groupedSeriesId : placeSeriesId) ?? series.id, key })
  // A pin the host cannot show is not offered, in any section (the editor shows a group only on a series of its set).
  const pinsFor = (target: MapAnalysisShowTarget['kind']) =>
    canShowOnMap?.({ kind: target, seriesId: (target === 'group' ? groupedSeriesId : placeSeriesId) ?? series.id }) ?? true
  const onShow = pinsFor(ownKind) ? (key: string) => show(ownKind, key) : undefined
  const groupPins = pinsFor('group')
  const placePins = pinsFor('place')
  const perInhabitant = perInhabitantSeriesOf(input.series, series)
  const perInhabitantLabel = perInhabitant?.label ?? ''
  const linkClass = 'inline text-left font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring'
  const sizeHint =
    isRawMoney(series) && (unusual?.highCount ?? 0) > 0 ? (
      <p className="mt-3 text-sm text-muted-foreground">
        {t`Large values often follow the size of the place.`}{' '}
        {perInhabitant ? (
          <button type="button" onClick={() => onReaderChange({ seriesId: perInhabitant.id })} className={linkClass}>
            {t`See the per-inhabitant series: ${perInhabitantLabel}`}
          </button>
        ) : shown.relations && drawn > 3 && versus && isPopulationSeries(versus) && versus.domain === series.domain ? (
          <button
            type="button"
            onClick={(event) => event.currentTarget.closest('[data-analysis-report]')?.querySelector('[data-report-section="relations"]')?.scrollIntoView({ block: 'start' })}
            className={linkClass}
          >
            {t`See below which places stand out against the population`}
          </button>
        ) : null}
      </p>
    ) : null

  const facts: SeriesFacts | undefined = summary ? { series, vector, summary, kind, scale, nameOf, onShow } : undefined
  const memberLabel = memberSeries?.label ?? ''
  const refused = input.refusedSeriesIds?.has(series.id) ?? false
  const groups = input.groups

  return (
    <div ref={measure} data-analysis-report="" className={cn('@container w-full max-w-5xl', className)}>
      <ReportHead
        series={series}
        options={input.series}
        onSeriesChange={(next) => onReaderChange({ seriesId: next })}
        coverage={refused ? '' : t`${covered} of ${universeText} have data`}
        sourceLabel={input.sourceLabel}
        hasValueFilters={input.hasValueFilters}
        authorControls={authorControls}
      />

      {!facts ? (
        <SectionNote className="border-t pt-6">{refused ? t`Serie indisponibilă` : t`The series has no values.`}</SectionNote>
      ) : (
        // Keyed by the series: a bar, a list or a point chosen on one series is not one of the next. Until measured, the
        // charts drawn for the default width are clipped to the report (a phone's first paint, before hydration).
        <div key={series.id} className={measured ? undefined : 'overflow-x-clip'}>
          {shown.distribution ? (
            <DistributionSection facts={facts} histogram={histogram} axis={axis} band={input.classBand} width={width} canLog={canLog} onScaleChange={(next) => onReaderChange({ scale: next })} />
          ) : null}
          {unusual && ranks && presetCounts ? (
            <UnusualSection facts={facts} axis={axis} width={width} unusual={unusual} ranks={ranks} presetCounts={presetCounts} onKChange={(next) => onReaderChange({ k: next })} hint={sizeHint} />
          ) : null}
          {groupsDrawn && groups && groups.rows.length > 0 ? (
            <GroupsSection
              workspaceLabel={groups.workspaceLabel}
              rows={groups.rows}
              unit={series.unit}
              memberUnit={memberUnit}
              valueLabel={groupValueLabel(valueKind)}
              showPartial={valueKind !== 'first'}
              strip={stripContext}
              stripLabel={memberSeries ? t`${memberLabel}, per UAT` : t`Members, per UAT`}
              nameOf={nameOf}
              onShowGroup={groupPins ? (key) => show('group', key) : undefined}
              onShowPlace={placePins ? (key) => show('place', key) : undefined}
            />
          ) : null}
          {shown.relations && drawn > 3 ? (
            <RelationsSection facts={facts} versus={versus} versusVector={versusVector} isVersusRefused={input.refusedSeriesIds?.has(versus?.id ?? '') ?? false} options={versusOptions} width={width} onVersusChange={(next) => onReaderChange({ versusId: next })} />
          ) : null}
        </div>
      )}
    </div>
  )
}
