import { createFileRoute } from '@tanstack/react-router'

async function serve({ request, params }: { request: Request; params: { cui: string } }) {
  const { handleCompanyShareImageRequest } = await import('@/server/share-images/company-route')
  return handleCompanyShareImageRequest(request, params.cui)
}

export const Route = createFileRoute('/companies/$cui/share-image.png')({
  server: { handlers: { GET: serve, HEAD: serve } },
})
