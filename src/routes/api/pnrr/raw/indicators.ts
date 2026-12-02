import { createFileRoute } from '@tanstack/react-router'

const pnrrProxyModulePromise = import('@/server/handlers/pnrr-data-proxy')
const pnrrOverviewModulePromise = import('@/server/handlers/pnrr-overview')

export const Route = createFileRoute('/api/pnrr/raw/indicators')({
  server: {
    handlers: {
      // A whole raw file is a full export: a signed-in visitor only (owner, 1 December 2026).
      GET: async ({ request }) => {
        const [{ handlePnrrRawDataRequest }, { handleGatedPnrrRawRequest }] = await Promise.all([pnrrProxyModulePromise, pnrrOverviewModulePromise])
        return handleGatedPnrrRawRequest(request, () => handlePnrrRawDataRequest('indicators', request))
      },
      HEAD: async ({ request }) => {
        const [{ handlePnrrRawDataRequest }, { handleGatedPnrrRawRequest }] = await Promise.all([pnrrProxyModulePromise, pnrrOverviewModulePromise])
        const response = await handleGatedPnrrRawRequest(request, () => handlePnrrRawDataRequest('indicators', request))
        return new Response(null, {
          status: response.status,
          headers: response.headers,
        })
      },
    },
  },
})
