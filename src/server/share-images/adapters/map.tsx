import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { decodePublicMapPayload } from '@/features/advanced-map-analytics/api/advanced-map-analytics-api'
import { AdvancedMapAnalyticsApiError, fetchPublicMapPayload } from '@/features/advanced-map-analytics/api/advanced-map-analytics-transport'
import { publicMapHeadOf } from '@/features/map-viewer/page/map-viewer-public-head'
import { publicMapQueryKey } from '@/features/advanced-map-analytics/hooks/public-map-read'
import type { MapShareData } from '../templates/map'
import { boundaries } from './map-boundaries'
import { MapDrawing } from './map-drawing'

/** The name is the user's own, and of any length. */
const NAME_CHARACTERS = 200
/** The API's answers for a map that is no public one (unpublished, deleted, never there). Any other failure is none. */
const NO_PUBLIC_MAP: ReadonlySet<number> = new Set([400, 403, 404, 410])

export async function loadMapShare({ params: { publicId }, signal }: {
  readonly params: { readonly publicId: string }
  readonly signal: AbortSignal
}): Promise<MapShareData | null> {
  const payload = await fetchPublicMapPayload(publicId, { signal }).catch((error: unknown) => {
    if (error instanceof AdvancedMapAnalyticsApiError && NO_PUBLIC_MAP.has(error.status)) return null
    throw error
  })
  if (payload === null) return null
  // Whole: a map without its figures would be kept as its picture, an empty country.
  const map = decodePublicMapPayload(payload, { whole: true })
  if (map.publicId !== publicId || signal.aborted) return null
  const config = map.lastSnapshot.config
  const title = [...publicMapHeadOf(map)?.title ?? ''].slice(0, NAME_CHARACTERS).join('')
  // Reuse the viewer's server render, including its calculation, filtering and missing-data rules.
  const client = new QueryClient()
  try {
    client.setQueryData(publicMapQueryKey(publicId), map)
    const counties = await boundaries('County')
    const units = await boundaries(config.mapViewType)
    const svg = renderToStaticMarkup(<QueryClientProvider client={client}>
      <MapDrawing publicId={publicId} units={units} counties={counties} />
    </QueryClientProvider>)
    return { title, image: svg ? 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64') : null }
  } finally {
    client.clear()
  }
}
