import { useId } from 'react'
import { sourceRowSelection } from '@/lib/ins/source-series'
import { t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { AlertTriangle, ArrowLeftRight } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import type { InsDatasetDetails, InsDimension } from '@/schemas/ins'
import type {
  StatisticsDatasetDetailSearch,
  StatisticsLatestValue,
  StatisticsRelatedDataset,
} from '@/schemas/statistics'
import { useScopeLabels } from '../../hooks/use-scope-labels'
import {
  classificationTypeCode,
  type DetailSearchPatch,
  type EffectiveScope,
} from '../../lib/dataset-selection'
import { buildCompareSearch } from '../../lib/detail-compare-link'
import { detailChartOptions } from '../../lib/detail-chart-link'
import { detailMapOptions } from '../../lib/detail-map-link'
import { datasetDisplayName } from '../../lib/dataset-names'
import type { ResolvedDatasetSeries } from '../../lib/detail-series-resolution'
import { deriveDetailSeriesView } from '../../lib/detail-series-view'
import { statisticsTheme } from '../../lib/statistics-theme'
import { hasAnyValue } from '../../lib/time-series'
import { parseWireDecimal } from '../../lib/value-status'
import { DETAIL_ACTION_CLASS, DETAIL_ACTION_LABEL_CLASS, DETAIL_ACTIONS_CLASS } from './detail-actions'
import { DetailChartLink } from './detail-chart-link'
import { DetailMapLink } from './detail-map-link'
import { DetailDefinition } from './detail-definition'
import { DetailEmptyState } from './detail-empty-state'
import { DetailExportButton, DetailExportNote } from '../detail-export-button'
import { DetailMetadataSection } from './detail-metadata-section'
import { DetailObservationsChart } from './detail-observations-chart'
import { DetailObservationsTable } from './detail-observations-table'
import { DetailRelatedDatasets } from './detail-related-datasets'
import { DetailScopePrompt } from './detail-scope-prompt'
import { DetailScopeSentence } from './detail-scope-sentence'
import { DetailSeriesSummary } from './detail-series-summary'
import { DetailSeriesSkeleton } from './detail-skeletons'
import { DetailTier0Hero } from './detail-tier0-hero'
import { knownLatestFigure } from '../../lib/detail-loading'
import { insText } from '../../lib/ins-english'

/** What the body reads off the series query. */
export type DetailSeriesQuery = {
  readonly data: ResolvedDatasetSeries | undefined
  readonly isPending: boolean
  readonly isError: boolean
  readonly isSuccess: boolean
  readonly refetch: () => unknown
}

type Props = {
  readonly dataset: InsDatasetDetails
  /** The definition in the reader's language, when INS published one. */
  readonly definition: string | null
  readonly search: StatisticsDatasetDetailSearch
  readonly scope: EffectiveScope
  readonly latest: StatisticsLatestValue | null
  readonly seriesQuery: DetailSeriesQuery
  readonly canDerive: boolean
  /** True when this page, not the server, chose the axes the series shows. */
  readonly unresolvedDimensions: readonly InsDimension[]
  readonly related: readonly StatisticsRelatedDataset[]
  readonly relatedTotalCount: number | null
  readonly onSearchChange: (patch: DetailSearchPatch) => void
}

/**
 * The rail, the series band, the definition, the notes and the appendix:
 * everything under the header once the dataset is known and has data.
 *
 * The band's facts are one pure derivation (`deriveDetailSeriesView`) and
 * its labels one hook (`useScopeLabels`); this component only lays them out.
 */
export function DetailBody({
  dataset,
  definition,
  search,
  scope,
  latest,
  seriesQuery,
  canDerive,
  unresolvedDimensions,
  related,
  relatedTotalCount,
  onSearchChange,
}: Props) {
  const tableHeadingId = useId()
  const { i18n } = useLingui()
  const answered = seriesQuery.isSuccess
  const series = seriesQuery.data?.series ?? undefined
  const view = deriveDetailSeriesView({ series, scope, canDerive, search, answered })
  const labels = useScopeLabels({ dataset, scope, sampleRow: view.sampleRow, answered })

  const missingClassificationLabels = unresolvedDimensions.map(
    (dimension) =>
      insText(
        dimension.classification_type?.name_ro ?? dimension.label_ro,
        dimension.classification_type?.name_en ?? dimension.label_en,
      ) ??
      classificationTypeCode(dimension),
  )
  if (scope.unitCode === null) missingClassificationLabels.push(t`Unitate de măsură`)
  if (scope.periodicity === null) missingClassificationLabels.push(t`Frecvență`)

  const hasGeographyAxis = dataset.dimensions.some((dimension) => dimension.type === 'TERRITORIAL')
  const compareSearch = buildCompareSearch({
    dataset,
    scope,
    sampleRow: view.sampleRow,
    periodicity: view.periodicity,
    complete: missingClassificationLabels.length === 0,
  })

  // The series on screen, as a chart the chart page can edit: only what the page itself draws, exactly.
  const title = datasetDisplayName({ code: dataset.code, nameRo: dataset.name_ro ?? null, nameEn: dataset.name_en ?? null }, i18n.locale)
  const chartOptions = detailChartOptions({
    dataset,
    title,
    territoryLabel: labels.territoryLabel,
    unitWord: labels.summaryUnitWord || labels.unitLabel || '',
    scope,
    sampleRow: view.sampleRow,
    periodicity: view.periodicity,
    points: view.chartSeries?.points ?? [],
    drawn:
      view.chartSeries !== null &&
      hasAnyValue(view.chartSeries) &&
      missingClassificationLabels.length === 0 &&
      series?.inspectionTruncated !== true,
  })

  // The same selection on a map of every town (or county): offered only where INS publishes the set by place.
  const mapOptions = detailMapOptions({
    dataset,
    title,
    unitWord: labels.summaryUnitWord || labels.unitLabel || '',
    scope,
    periodicity: view.periodicity,
    // The map drops the page's place, so its rows (or their absence) do not decide it.
    complete: missingClassificationLabels.length === 0,
  })

  // A read that answered with nothing is a fact to name, not a selection to
  // finish; the prompt is for a selection the rows can still complete — and
  // while the read is still resolving, nothing is known to prompt about.
  const showPrompt =
    !seriesQuery.isPending && (!canDerive || scope.periodicity === null) && view.emptyReason === null

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
      {/*
        The selection is a standing rail, not a strip above the figure.

        This page is used twice: once to read a number, then many times to move
        around inside the same matrix — another county, another classification,
        another window. Sticky on the left, the axes stay reachable while the
        notes and the table scroll past, and the figure never moves.

        Tier 1 renders WHENEVER the dataset is loaded: the scope controls are
        the way OUT of an unresolved state, so they can never hide behind it.
        Below `lg` the same panel opens in one bottom sheet. An open section
        can outgrow the screen, so the rail scrolls on its own and the page
        never has to.
      */}
      <aside className="lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:self-start lg:overflow-y-auto lg:overscroll-contain">
        <DetailScopeSentence
          dataset={dataset}
          search={search}
          scope={scope}
          canDerive={canDerive}
          unresolvedDimensions={unresolvedDimensions}
          territoryLabel={labels.territoryLabel}
          classificationLabels={labels.classificationLabels}
          unitLabel={labels.unitLabel}
          observedSpan={view.observedSpan}
          yearWindow={view.yearWindow}
          onChange={onSearchChange}
        />
      </aside>

      <div className="min-w-0 space-y-8">
        <section className={statisticsTheme.band}>
          <div className={cn(statisticsTheme.bandBody, 'space-y-5')}>
            {showPrompt ? (
              <DetailScopePrompt missingClassificationLabels={missingClassificationLabels} />
            ) : null}

            {seriesQuery.isPending ? (
              <DetailSeriesSkeleton
                known={knownLatestFigure({ latest, canDerive, periodicity: scope.periodicity, search })}
              />
            ) : null}

            {seriesQuery.isError ? (
              <>
                {/* POST B failing must not discard POST A: the resolved latest
                    value stays on screen, the retry sits beside it. */}
                {canDerive && latest && latest.hasData ? (
                  <DetailTier0Hero latest={latest} />
                ) : null}
                <Alert variant="destructive">
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                  <AlertTitle>
                    <Trans>Nu am putut încărca seria de date</Trans>
                  </AlertTitle>
                  <AlertDescription className="space-y-3">
                    <Button variant="outline" size="sm" onClick={() => void seriesQuery.refetch()}>
                      <Trans>Reîncearcă</Trans>
                    </Button>
                  </AlertDescription>
                </Alert>
              </>
            ) : null}

            {answered && view.latestSourceRow ? (
              <DetailSeriesSummary
                stats={view.windowStats}
                unitWord={labels.summaryUnitWord}
                valueStatus={view.latestSourceRow.value_status ?? null}
                absent={
                  // The latest PUBLISHED cell, not the latest readable one.
                  parseWireDecimal(view.latestSourceRow.value) === null
                    ? {
                        period: view.latestSourceRow.time_period.iso_period,
                        valueStatus: view.latestSourceRow.value_status ?? null,
                      }
                    : null
                }
              />
            ) : null}

            {answered &&
            canDerive &&
            scope.periodicity !== null &&
            view.sourceUnavailable &&
            view.emptyReason === null ? (
              <Alert>
                <AlertTitle>
                  <Trans>Seria necesită o selecție din sursă</Trans>
                </AlertTitle>
                <AlertDescription>
                  <Trans>
                    Observațiile includ alternative sau calificări geografice.
                    Inspectează datele din tabel înainte de a le compara.
                  </Trans>
                </AlertDescription>
              </Alert>
            ) : null}

            {view.yearWindowOutside && view.observedSpan ? (
              <div role="status" className={cn(statisticsTheme.note, 'flex flex-wrap items-center justify-between gap-3')}>
                <span>
                  {view.yearWindowOutside.from === view.yearWindowOutside.to ? (
                    <Trans>
                      Anul {view.yearWindowOutside.from} din adresă este în afara seriei; se arată tot
                      intervalul {view.observedSpan.from}–{view.observedSpan.to}.
                    </Trans>
                  ) : (
                    <Trans>
                      Anii {view.yearWindowOutside.from}–{view.yearWindowOutside.to} din adresă sunt
                      în afara seriei; se arată tot intervalul {view.observedSpan.from}–
                      {view.observedSpan.to}.
                    </Trans>
                  )}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onSearchChange({ din: undefined, pana: undefined })}
                >
                  <Trans>Șterge anii din adresă</Trans>
                </Button>
              </div>
            ) : null}

            {view.emptyReason ? (
              <DetailEmptyState
                reason={view.emptyReason}
                yearWindow={view.yearWindow}
                observedSpan={view.observedSpan}
                onSearchChange={onSearchChange}
              />
            ) : null}

            {view.chartSeries && hasAnyValue(view.chartSeries) ? (
              <DetailObservationsChart
                series={view.chartSeries}
                title={t`Evoluție în timp`}
                // The same word the figure uses — „număr", „%" — not
                // INS's own spelling of the unit („Numar").
                unitLabel={labels.summaryUnitWord || labels.unitLabel || null}
                // The extremes the summary names are marked where they
                // happened; the mean gives the line a reference; the tint
                // reads the series as a quantity rather than a path.
                area
                annotate
                mean
                stats={view.windowStats}
                height="h-80"
                // The year picked on a place's page, marked on the whole series.
                markedPeriod={search.perioada ?? null}
              />
            ) : null}

            {series?.inspectionTruncated ? (
              <p role="status" className={statisticsTheme.note}>
                <Trans>
                  Sunt disponibile mai multe observații. Tabelul arată o
                  pagină de explorare; restrânge selecția sau alege seria unui
                  rând pentru istoricul complet.
                </Trans>
              </p>
            ) : null}
          </div>

          {/* What the reader can take away, in the band's own closing strip:
              the export's note opposite the actions. The strip lays out on
              its OWN width — a container query, not a breakpoint: beside the
              rail at 1024px the band is narrower than a phone in landscape.
              Comparing territories is offered only where the matrix has a
              territory to vary — a national series has one. */}
          {answered && series ? (
            <div className="@container border-t border-border/70 px-4 py-3 md:px-5">
              <div className="flex flex-col gap-3 @2xl:flex-row @2xl:items-center @2xl:justify-between @2xl:gap-6">
                {/* Only why the export is off: the owner removed the note on what a complete CSV keeps (4 Dec). */}
                {view.windowedRows.length > 0 && !view.completeSourceSelection ? (
                  <div className="min-w-0 max-w-md">
                    <DetailExportNote complete={false} />
                  </div>
                ) : null}
                <div role="group" aria-label={t`Acțiuni pentru serie`} className={cn(DETAIL_ACTIONS_CLASS, 'shrink-0 self-start @2xl:ml-auto @2xl:self-auto')}>
                  <DetailExportButton
                    datasetCode={dataset.code}
                    sourceDescriptor={series.sourceDescriptor}
                    observations={view.windowedRows}
                    disabled={view.windowedRows.length === 0}
                    complete={view.completeSourceSelection}
                    showNote={false}
                    segmentClassName={DETAIL_ACTION_CLASS}
                    segmentLabelClassName={DETAIL_ACTION_LABEL_CLASS}
                  />
                  <DetailChartLink options={chartOptions} />
                  <DetailMapLink options={mapOptions} />
                  {hasGeographyAxis ? (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button variant="ghost" size="sm" asChild className={DETAIL_ACTION_CLASS}>
                          <Link to="/ins/comparatii" search={compareSearch} aria-label={t`Compară teritorii`}>
                            <ArrowLeftRight aria-hidden="true" />
                            <span className={DETAIL_ACTION_LABEL_CLASS}>
                              <Trans>Compară</Trans>
                            </span>
                          </Link>
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>{t`Compară teritorii`}</TooltipContent>
                    </Tooltip>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}
        </section>

        {/* What the matrix measures, read AFTER the figure: a definition before
            the number is an obstacle, and after it is an answer. */}
        {definition ? <DetailDefinition text={definition} /> : null}

        {/* What INS publishes about the matrix: rendered whatever the series
            state, because methodology and continuity explain the data even when
            the selection is unresolved. */}
        <DetailMetadataSection dataset={dataset} />

        {/* The appendix, LAST, in sections of the same shape as the notes
            above — a heading and its content, nothing to open. The table and
            the related sets are what a reader consults once the figure and
            the notes have told them what they are looking at. The matrix's
            axes, its territorial coverage and its provenance had rows here
            too: the rail names every axis and its territory list is the
            coverage, and the source, its date and the way back to INS are in
            the line under the title. */}
        {answered && series && view.windowedRows.length > 0 ? (
          <section aria-labelledby={tableHeadingId} className="space-y-3">
            <h2 id={tableHeadingId} className={statisticsTheme.sectionLabel}>
              <Trans>Tabelul seriei</Trans>
            </h2>
            <DetailObservationsTable
              labelledBy={tableHeadingId}
              observations={view.windowedRows}
              sourceDescriptor={series.sourceDescriptor}
              onSelectSource={
                series.sourceDescriptor
                  ? (observation) => {
                      const selected = sourceRowSelection(series.sourceDescriptor, observation)
                      if (selected)
                        onSearchChange({
                          // Empty means „no pins", and the canonical way to say
                          // that is to leave the parameter out — the same
                          // normalisation `editSourcePin` does when the last pin
                          // is cleared. A matrix with no classification axes
                          // would otherwise get `?clasificari=[]` in its URL.
                          clasificari:
                            selected.clasificari.length > 0 ? [...selected.clasificari] : undefined,
                          unitate: selected.unitate,
                          // The row pins every axis, its geography included,
                          // and a pinned geography names the territory itself.
                          ...(hasGeographyAxis ? { teritoriu: undefined } : {}),
                        })
                    }
                  : undefined
              }
            />
          </section>
        ) : null}

        <DetailRelatedDatasets
          related={related}
          totalCount={relatedTotalCount}
          contextCode={dataset.context_code ?? null}
        />
      </div>
    </div>
  )
}
