import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { decodePublicMapPayload } from '@/features/advanced-map-analytics/api/advanced-map-analytics-api'
import { fetchPublicMapPayload } from '@/features/advanced-map-analytics/api/advanced-map-analytics-transport'
import { publicMapHeadOf } from '@/features/map-viewer/page/map-viewer-public-head'
import { publicMapQueryKey } from '@/features/advanced-map-analytics/hooks/public-map-read'
import type { MapShareData } from '../templates/map'
import { boundaries } from './map-boundaries'
import { MapDrawing } from './map-drawing'

export async function loadMapShare({ params: { publicId }, signal }: {
  readonly params: { readonly publicId: string }
  readonly signal: AbortSignal
}): Promise<MapShareData | null> {
  const map = decodePublicMapPayload(await fetchPublicMapPayload(publicId, signal))
  if (map.publicId !== publicId || signal.aborted) return null
  const config = map.lastSnapshot.config
  const title = publicMapHeadOf(map)?.title ?? ''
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
