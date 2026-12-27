// Real reads of INS sets, made once from the API as the page's route makes them, cut to what the card says: the set, the row of its
// newest figure and one value a period. Links in INS's notes are left out.
import { insShareView } from '@/features/statistics/lib/ins-share-view'
import type { ResolvedDatasetSeries } from '@/features/statistics/lib/detail-series-resolution'
import type { InsDatasetDetails, InsObservation } from '@/schemas/ins'
import type { StatisticsLatestValue } from '@/schemas/statistics'
import { parseStatisticsDatasetDetailSearch } from '@/schemas/statistics-search'
import { insSetCard } from '../adapters/ins-set-card'
import type { ShareImageLocale } from '../types'
import reads from './ins-set-reads.fixture.json'

export type InsSetReadId = keyof typeof reads
export type InsSetRead = {
  readonly search: Record<string, unknown>
  readonly dataset: InsDatasetDetails
  /** The newest figure's own unit, place and part of the set. */
  readonly row: Pick<InsObservation, 'territory' | 'unit' | 'classifications'> & { readonly id: string }
  /** What the page reads beside the rows: the set's axes as the source has them, and its newest value. */
  readonly descriptor: { readonly code: string }
  readonly metadata: object
  readonly latest?: unknown
  /** The part of the set the page chose, where the address names one. */
  readonly representative?: unknown
  /** Period, value and INS's mark on it. */
  readonly points: readonly (readonly [period: string, value: string | null, status?: string])[]
}
/** A copy of its own for each call: a test may change it. */
export const insSetRead = (id: InsSetReadId): InsSetRead => {
  const { dataset, descriptor, metadata, ...read } = structuredClone(reads[id])
  return { ...read, metadata, dataset: { ...dataset, metadata }, descriptor: { ...descriptor, metadata } } as unknown as InsSetRead
}

const periodOf = (iso: string) => {
  const [year, part] = iso.split('-')
  const month = part && !part.startsWith('Q') ? Number(part) : null
  const quarter = part?.startsWith('Q') ? Number(part.slice(1)) : month && Math.ceil(month / 3)
  return { iso_period: iso, year: Number(year), quarter, month, periodicity: month ? 'MONTHLY' : quarter ? 'QUARTERLY' : 'ANNUAL' }
}

/** The card of a read, by the page's own view of it. */
export function insSetCardOf({ search, dataset, row, descriptor, latest, representative, points }: InsSetRead, locale: ShareImageLocale = 'ro') {
  const observations = points.map(([iso, value, status]) => ({ ...row, id: `${row.id}:${iso}`, value, value_status: status ?? null, dataset_code: dataset.code, time_period: periodOf(iso) })) as unknown as InsObservation[]
  const resolved = { nativeContract: 'resolved-v1', series: { nativeContract: 'native-v1', readMode: 'complete', inspectionTruncated: false, sourceDescriptor: descriptor, observations, totalCount: observations.length }, representative: representative ?? null, issues: [] } as unknown as ResolvedDatasetSeries
  const view = insShareView({ dataset, latest: latest ? { ...latest, source: { ...(latest as { readonly source: object }).source, descriptor } } as unknown as StatisticsLatestValue : null, resolved, search: parseStatisticsDatasetDetailSearch(search), locale })
  const newest = view?.state.kind === 'series' ? view.state.latest.period : null
  return view && insSetCard({ view, dataset, sample: observations.find(({ time_period }) => time_period.iso_period === newest) ?? null, search, locale })
}
