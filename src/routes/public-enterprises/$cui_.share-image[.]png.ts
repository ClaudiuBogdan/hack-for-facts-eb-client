import { createFileRoute } from '@tanstack/react-router'

async function serve({ request, params }: { request: Request; params: { cui: string } }) {
  const { handleEnterpriseShareImageRequest } = await import('@/server/share-images/enterprise-route')
  return handleEnterpriseShareImageRequest(request, params.cui)
}

export const Route = createFileRoute('/public-enterprises/$cui_/share-image.png')({
  server: { handlers: { GET: serve, HEAD: serve } },
})
