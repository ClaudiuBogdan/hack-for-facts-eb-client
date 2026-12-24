import { insDatasetCodeAdmissible, insShareViewSearch } from '@/features/statistics/lib/ins-share-address'
import { parseAppSearch } from '@/lib/router-search-codec'
import type { InsDatasetShareParams } from './adapters/ins-dataset'
import { imageLocale } from './locale'
import { templates } from './registry'
import { shareImages, staticImage } from './service'
import type { InsDatasetShareData } from './templates/ins-dataset'
import type { ShareTemplate } from './types'

type InsDatasetLoad = ShareTemplate<InsDatasetShareParams, InsDatasetShareData>['load']

const SOURCE_DATE = /^\d{4}-\d{2}-\d{2}$/u

/**
 * `/ins/seturi/$cod/share-image.png?<the page's view keys>&v=<source update>&iv=N` (spec 2026-12-06). The code and
 * every view key are checked for their syntax before anything else; anything else gets the static image, with no
 * read, cache key or log of the value. Keys the page does not read never reach the cache key. An image of the set's
 * current source update is kept for a day; one drawn for an older `v` is served but kept nowhere.
 */
export async function handleInsDatasetShareImageRequest(request: Request, code: string, load: InsDatasetLoad = templates['ins-dataset'].load) {
  if (!insDatasetCodeAdmissible(code)) return staticImage(request, templates['ins-dataset'])
  const url = new URL(request.url)
  let parsed: Record<string, unknown>
  try {
    parsed = parseAppSearch(url.search)
  } catch {
    return staticImage(request, templates['ins-dataset'])
  }
  const search = insShareViewSearch(parsed)
  const v = url.searchParams.get('v')
  if (search === null || (v !== null && !SOURCE_DATE.test(v))) return staticImage(request, templates['ins-dataset'])
  const params: InsDatasetShareParams = { code, search, v }
  return shareImages.serve({ request, params, locale: imageLocale(url.searchParams), seconds: 86400, template: { ...templates['ins-dataset'], load } })
}
