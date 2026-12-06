// The INS dataset image's data adapter (spec 2026-12-06): the route loader's own reads, then the page's own view of
// the address (`insShareView`), worded in the image's language. Null where the page shows its retry or refuses the
// address: the engine then serves the static image, uncached.
import { fetchDatasetTier0 } from '@/features/statistics/api/dataset-detail-api'
import { getDatasetDataStatus } from '@/features/statistics/lib/dataset-status'
import { resolveDatasetSeries } from '@/features/statistics/lib/detail-series-resolution'
import type { InsShareViewSearch } from '@/features/statistics/lib/ins-share-address'
import { insShareView } from '@/features/statistics/lib/ins-share-view'
import { detailBootstrapEntity } from '@/features/statistics/lib/source-selection'
import { dynamicActivate } from '@/lib/i18n'
import { parseStatisticsDatasetDetailSearch } from '@/schemas/statistics-search'
import type { InsDatasetShareData } from '../templates/ins-dataset'
import type { ShareImageLocale } from '../types'

export type InsDatasetShareParams = {
  readonly code: string
  readonly search: InsShareViewSearch
  /** The source update the image address named (`v`), or null. */
  readonly v: string | null
}

export async function loadInsDatasetShare({ params, locale, signal }: { readonly params: InsDatasetShareParams; readonly locale: ShareImageLocale; readonly signal: AbortSignal }): Promise<InsDatasetShareData | null> {
  const search = parseStatisticsDatasetDetailSearch(params.search)
  const deps = { teritoriu: search.teritoriu, clasificari: search.clasificari, unitate: search.unitate }
  try {
    const tier0 = await fetchDatasetTier0({ code: params.code, entity: detailBootstrapEntity(deps), signal })
    if (!tier0.dataset) return null
    const resolved = getDatasetDataStatus(tier0.dataset) === 'catalog-only'
      ? null
      : await resolveDatasetSeries({ code: params.code, search: deps, dataset: tier0.dataset, latest: tier0.latest, signal })
    await dynamicActivate(locale)
    const view = insShareView({ dataset: tier0.dataset, latest: tier0.latest, resolved, search, locale })
    if (!view) return null
    return { view, current: params.v !== null && params.v === view.updated }
  } catch {
    // A failed or abandoned read: the static image now, a fresh read on the next request.
    return null
  }
}
