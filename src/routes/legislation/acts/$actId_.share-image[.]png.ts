import { createFileRoute } from '@tanstack/react-router'

async function serve({ request, params }: { request: Request; params: { actId: string } }) {
  const { handleLegalActShareImageRequest } = await import('@/server/share-images/legal-act-route')
  return handleLegalActShareImageRequest(request, params.actId)
}

export const Route = createFileRoute('/legislation/acts/$actId_/share-image.png')({
  server: { handlers: { GET: serve, HEAD: serve } },
})
