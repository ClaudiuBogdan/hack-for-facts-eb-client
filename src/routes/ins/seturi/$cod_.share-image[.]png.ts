import { createFileRoute } from '@tanstack/react-router'

async function serve({ request, params }: { request: Request; params: { cod: string } }) {
  const { handleInsDatasetShareImageRequest } = await import('@/server/share-images/ins-dataset-route')
  return handleInsDatasetShareImageRequest(request, params.cod)
}

export const Route = createFileRoute('/ins/seturi/$cod_/share-image.png')({
  server: { handlers: { GET: serve, HEAD: serve } },
})
