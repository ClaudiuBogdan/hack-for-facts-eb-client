// The INS set image's data adapter (spec 2026-12-06): the route loader's own reads, then the page's own view of the address
// (`insShareView`), and of it the one figure a card can say (`insSetCard`). Null where there is no such set or place, the page refuses the
// address, or no one figure stands for it: the engine then serves the section's card. A read that fails is no answer, and fails here too.
import { fetchDatasetTier0 } from '@/features/statistics/api/dataset-detail-api'
import { getDatasetDataStatus } from '@/features/statistics/lib/dataset-status'
import { resolveDatasetSeries } from '@/features/statistics/lib/detail-series-resolution'
import type { InsShareViewSearch } from '@/features/statistics/lib/ins-share-address'
import { insShareView } from '@/features/statistics/lib/ins-share-view'
import { detailBootstrapEntity } from '@/features/statistics/lib/source-selection'
import { isGraphQLInvalidInput } from '@/lib/graphql/graphql-client'
import { dynamicActivate } from '@/lib/i18n'
import { parseStatisticsDatasetDetailSearch } from '@/schemas/statistics-search'
import { holdsWhole, type InsDatasetShareData } from '../templates/ins-dataset'
import type { ShareImageLocale } from '../types'
import { insSetCard } from './ins-set-card'

export type InsDatasetShareParams = {
  readonly code: string
  readonly search: InsShareViewSearch
  /** The source update the image address named (`v`), or null. */
  readonly v: string | null
}

export async function loadInsDatasetShare({ params, locale, signal }: { readonly params: InsDatasetShareParams; readonly locale: ShareImageLocale; readonly signal: AbortSignal }): Promise<InsDatasetShareData | null> {
  const search = parseStatisticsDatasetDetailSearch(params.search)
  const deps = { teritoriu: search.teritoriu, clasificari: search.clasificari, unitate: search.unitate }
  const read = async () => {
    const { dataset, latest, territoryRefused } = await fetchDatasetTier0({ code: params.code, entity: detailBootstrapEntity(deps), signal })
    if (!dataset) return null
    return { dataset, latest, resolved: getDatasetDataStatus(dataset) === 'catalog-only' ? null : await resolveDatasetSeries({ code: params.code, search: deps, dataset, latest, territoryRefused, signal }) }
  }
  const found = await read().catch((error: unknown) => {
    // A selection the API refuses is refused now and always: no answer to wait for. (A refused place comes back from the first read as `territoryRefused`.)
    if (isGraphQLInvalidInput(error)) return null
    throw error
  })
  if (!found) return null
  const { dataset, latest, resolved } = found
  await dynamicActivate(locale)
  const view = insShareView({ dataset, latest, resolved, search, locale })
  if (!view || view.state.kind !== 'series') return null
  const newest = view.state.latest.period
  const sample = resolved?.series?.observations.find((row) => row.time_period.iso_period === newest) ?? null
  const card = insSetCard({ view, dataset, sample, search: params.search, locale })
  return card && holdsWhole(card) ? { card, current: params.v !== null && params.v === view.updated } : null
}
