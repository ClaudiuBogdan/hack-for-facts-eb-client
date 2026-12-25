import { createFileRoute } from '@tanstack/react-router'

async function serve({ request, params }: { request: Request; params: { billId: string } }) {
  const { handleBillShareImageRequest } = await import('@/server/share-images/parliament-route')
  return handleBillShareImageRequest(request, params.billId)
}

export const Route = createFileRoute('/parlament/proiecte/$billId_/share-image.png')({
  server: { handlers: { GET: serve, HEAD: serve } },
})
