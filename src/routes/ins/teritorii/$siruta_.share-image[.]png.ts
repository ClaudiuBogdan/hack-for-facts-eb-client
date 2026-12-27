import { createFileRoute } from '@tanstack/react-router'

async function serve({ request, params }: { request: Request; params: { siruta: string } }) {
  const { handleInsPlaceShareImageRequest } = await import('@/server/share-images/ins-place-route')
  return handleInsPlaceShareImageRequest(request, params.siruta)
}

export const Route = createFileRoute('/ins/teritorii/$siruta_/share-image.png')({
  server: { handlers: { GET: serve, HEAD: serve } },
})
