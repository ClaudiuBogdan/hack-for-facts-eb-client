import { t } from '@lingui/core/macro'
import type { InsDatasetDetails, InsObservation, InsPeriodicity } from '@/schemas/ins'
import type { StatisticsDatasetDetailSearch } from '@/schemas/statistics-search'
import type { StatisticsLatestValue } from '@/schemas/statistics'
import { comparisonPlaceName } from './comparison-format'
import { datasetDisplayName } from './dataset-names'
import { classificationTypeCode } from './dataset-selection'
import { getDatasetDataStatus } from './dataset-status'
import type { ResolvedDatasetSeries } from './detail-series-resolution'
import { deriveDetailSeriesView, type DetailEmptyReason, type DetailSeriesView } from './detail-series-view'
import { formatDerivedValue, groupWireValue } from './format'
import { insText } from './ins-english'
import { insSourceUpdate } from './ins-share-address'
import { formatHubPeriod } from './period'
import type { SeriesPoint } from './series-stats'
import { resolveDetailSelection } from './source-selection'
import { normalizeRomanianDiacritics } from './territory'
import { shortIndicatorName } from './territory-tiles'
import { figureUnitWord } from './units'
import { describeValueStatus, parseWireDecimal } from './value-status'

export type InsShareFigure = { readonly value: number; readonly text: string; readonly period: string; readonly periodText: string }

/** The page's latest tile: the newest published period, readable or not (`absent`), with its INS flag in words. */
export type InsShareLatest = {
  readonly value: number | null
  readonly text: string
  readonly period: string
  readonly periodText: string
  readonly status: string | null
  readonly absent: boolean
}

export type InsShareRow = { readonly period: string; readonly periodText: string; readonly text: string; readonly status: string | null }

export type InsShareState =
  | {
      readonly kind: 'series'
      /** The page chart's points (capped as the page caps them), oldest first; `null` is a gap. */
      readonly points: readonly { readonly period: string; readonly value: number | null }[]
      readonly latest: InsShareLatest
      /** The page's other tiles; the page hides them when the newest period has no value. */
      readonly peak: InsShareFigure | null
      readonly trough: InsShareFigure | null
      readonly mean: number | null
      readonly meanText: string | null
      /** Every row of the page's year window, oldest first. */
      readonly rows: readonly InsShareRow[]
    }
  | { readonly kind: 'card'; readonly reason: string }

/**
 * What an INS dataset page shows for one address, as data: the share image and the Markdown draw from it, so they
 * can never say other numbers than the page's tiles and chart (spec 2026-12-06, anti-goal 1).
 */
export type InsShareView = {
  readonly code: string
  /** The set's name as the territory page's rows shorten it, in the request's language, Romanian where INS has no English. */
  readonly title: string
  readonly officialName: string
  /** "Târgoviște, Dâmbovița", a county or region alone, or the country: from the rows' own geography first. */
  readonly place: string
  /** The locality's SIRUTA code when the rows are a locality's, else null. */
  readonly siruta: string | null
  /** The same place as an address names it (`siruta:65342`, `cod:DB`, `cod:RO`); null when the rows do not say. */
  readonly territory: string | null
  /** The non-"Total" classification members the page shows, territorial axes left out. */
  readonly filters: readonly string[]
  /** Every non-territorial axis and its member, "Total" included, as the page's selection rail names them. */
  readonly selection: readonly { readonly label: string; readonly value: string }[]
  /** The unit's name as INS publishes it ("Numar persoane"), or null. */
  readonly unitName: string | null
  readonly unitWord: string
  readonly cadence: InsPeriodicity
  /** The source's last update, `YYYY-MM-DD`. */
  readonly updated: string | null
  readonly state: InsShareState
}

/**
 * The page's own decision for one address, in the page's order: `resolveDetailSelection`, then
 * `deriveDetailSeriesView`. Null where the page refuses the address or has no read to show (it then serves its
 * retry): the share image falls back to the static card, uncached.
 *
 * Words come from the active Lingui instance, as the page's: the caller activates `locale` first (`dynamicActivate`).
 */
export function insShareView(input: {
  readonly dataset: InsDatasetDetails
  readonly latest: StatisticsLatestValue | null
  readonly resolved: ResolvedDatasetSeries | null
  readonly search: StatisticsDatasetDetailSearch
  readonly locale: 'ro' | 'en'
}): InsShareView | null {
  const { dataset, latest, resolved, search, locale } = input
  const numberLocale = locale === 'en' ? 'en-GB' : 'ro-RO'
  const name = insText(dataset.name_ro, dataset.name_en, locale) ?? dataset.code
  const base = {
    code: dataset.code,
    title: shortIndicatorName(name),
    officialName: datasetDisplayName({ code: dataset.code, nameRo: dataset.name_ro ?? null, nameEn: dataset.name_en ?? null }, locale),
    updated: insSourceUpdate(dataset.metadata?.source_last_update),
  }

  if (getDatasetDataStatus(dataset) === 'catalog-only') {
    return { ...base, place: t`România`, siruta: null, territory: null, filters: [], selection: [], unitName: null, unitWord: '', cadence: dataset.periodicity?.[0] ?? 'ANNUAL', state: { kind: 'card', reason: t`Set de date fără observații încărcate` } }
  }
  if (!resolved || resolved.series === null) return null

  const selection = resolveDetailSelection({ search, dataset, latest, representative: resolved.representative })
  const { scope, canDerive } = selection
  const view = deriveDetailSeriesView({ series: resolved.series, scope, canDerive, search, answered: true })
  const sample = view.sampleRow
  const shared = {
    ...base,
    ...placeOf(scope.territory, sample),
    filters: selectionOf(dataset, scope.classifications, sample, locale).flatMap((item) => (/^total$/i.test(item.value) ? [] : [item.value])),
    selection: selectionOf(dataset, scope.classifications, sample, locale),
    unitName: insText(sample?.unit?.name_ro, sample?.unit?.name_en, locale),
    unitWord: figureUnitWord(
      { unitSymbol: sample?.unit?.symbol ?? null, unitNameRo: sample?.unit?.name_ro ?? null },
      insText(sample?.unit?.name_ro, sample?.unit?.name_en, locale) ?? sample?.unit?.symbol ?? null,
    ),
    cadence: view.periodicity,
  }

  if (view.emptyReason) return { ...shared, state: { kind: 'card', reason: emptyReasonText(view.emptyReason, view) } }
  if (!canDerive || scope.periodicity === null || view.sourceUnavailable || !view.latestSourceRow) {
    return { ...shared, state: { kind: 'card', reason: t`Seria necesită o selecție din sursă` } }
  }

  const figure = (point: SeriesPoint): InsShareFigure => ({
    value: point.value,
    text: groupWireValue(point.raw, numberLocale),
    period: point.period,
    periodText: formatHubPeriod(point.period),
  })
  const newest = view.latestSourceRow
  const status = newest.value_status ? describeValueStatus(newest.value_status) : null
  const stats = view.windowStats
  const absent = parseWireDecimal(newest.value) === null || stats.latest === null
  const latestTile: InsShareLatest = absent
    ? { value: null, text: '—', period: newest.time_period.iso_period, periodText: formatHubPeriod(newest.time_period.iso_period), status, absent: true }
    : { ...figure(stats.latest!), status, absent: false }

  return {
    ...shared,
    state: {
      kind: 'series',
      points: (view.chartSeries?.points ?? []).map((point) => ({ period: point.period, value: point.value })),
      latest: latestTile,
      peak: absent || !stats.peak ? null : figure(stats.peak),
      trough: absent || !stats.trough ? null : figure(stats.trough),
      mean: absent ? null : stats.mean,
      meanText: absent || stats.mean === null ? null : formatDerivedValue(stats.mean, numberLocale),
      rows: view.windowedRows.map((row) => ({
        period: row.time_period.iso_period,
        periodText: formatHubPeriod(row.time_period.iso_period),
        text: row.value !== null && parseWireDecimal(row.value) !== null ? groupWireValue(row.value, numberLocale) : '—',
        status: row.value_status ? describeValueStatus(row.value_status) : null,
      })),
    },
  }
}

type ResolvedTerritory = { readonly code?: string | null; readonly level?: string; readonly nameRo?: string | null; readonly parentNameRo?: string | null; readonly sirutaCode?: string | null }

/**
 * The place the rows belong to, from their own geography first: a locality pinned through the axes, with no
 * `teritoriu`, is still that locality, and the national row is the country (review finding 2). The address's pin
 * names it only where no row says.
 */
function placeOf(territory: { readonly kind: string; readonly value: string } | null, sample: InsObservation | null): { place: string; siruta: string | null; territory: string | null } {
  const resolved = (sample?.dimensions as { readonly geography?: { readonly resolvedTerritory?: ResolvedTerritory | null } } | undefined)?.geography?.resolvedTerritory
  if (resolved?.level) {
    if (resolved.level === 'NATIONAL') return { place: t`România`, siruta: null, territory: 'cod:RO' }
    const place = comparisonPlaceName(resolved.nameRo ?? sample?.territory?.name_ro ?? '').name
    const county = resolved.level === 'LAU' && resolved.parentNameRo ? normalizeRomanianDiacritics(resolved.parentNameRo.trim()) : null
    // A locality's code is its SIRUTA, also where the row does not say so.
    const siruta = resolved.level === 'LAU' ? (resolved.sirutaCode ?? sample?.territory?.siruta_code ?? resolved.code ?? null) : null
    return {
      place: county && county !== place ? `${place}, ${county}` : place,
      siruta,
      territory: siruta ? `siruta:${siruta}` : resolved.level !== 'LAU' && resolved.code ? `cod:${resolved.code}` : null,
    }
  }
  if (territory === null) return { place: t`România`, siruta: null, territory: 'cod:RO' }
  return { place: comparisonPlaceName(sample?.territory?.name_ro ?? territory.value).name, siruta: territory.kind === 'siruta' ? territory.value : null, territory: `${territory.kind}:${territory.value}` }
}

/** Each non-territorial axis the page pins and its member, in the page's words; the place says the territorial ones. */
function selectionOf(
  dataset: InsDatasetDetails,
  classifications: ReadonlyMap<string, string>,
  sample: InsObservation | null,
  locale: 'ro' | 'en',
): { label: string; value: string }[] {
  const selection: { label: string; value: string }[] = []
  for (const [typeCode] of classifications) {
    const dimension = dataset.dimensions?.find((candidate) => classificationTypeCode(candidate) === typeCode)
    if (dimension?.type === 'TERRITORIAL') continue
    const member = sample?.classifications?.find((classification) => classification.type_code === typeCode)
    const value = insText(member?.name_ro, member?.name_en, locale)
    const label = insText(member?.type_name_ro, member?.type_name_en, locale)
    if (value && label) selection.push({ label, value })
  }
  return selection
}

/** The page's own heading for a band with no figure (`detail-empty-state.tsx`). */
function emptyReasonText(reason: DetailEmptyReason, view: DetailSeriesView): string {
  switch (reason) {
    case 'window':
      return view.yearWindow ? t`Nicio observație între ${view.yearWindow.from} și ${view.yearWindow.to}` : t`Nicio observație`
    case 'cadence':
      return t`Nicio observație la această frecvență`
    case 'territory':
      return t`INS nu publică această serie pentru teritoriul din adresă.`
    case 'selection':
      return t`Combinația de valori din adresă nu are observații publicate.`
    case 'none':
      return t`Nicio observație`
  }
}
