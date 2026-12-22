import { createFileRoute } from '@tanstack/react-router'

async function serve({ request, params }: { request: Request; params: { mapId: string } }) {
  const { handleMapShareImage } = await import('@/server/share-images/map-route')
  return handleMapShareImage(request, params.mapId)
}

export const Route = createFileRoute('/maps/public/$mapId_/share-image')({
  server: { handlers: { GET: serve, HEAD: serve } },
})
