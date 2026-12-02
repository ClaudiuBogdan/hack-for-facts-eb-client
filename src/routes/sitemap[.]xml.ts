import { createFileRoute } from '@tanstack/react-router'

/**
 * `/sitemap.xml`: the sitemap index. It lists the sections (`/sitemap-sections.xml`) and, on production, every part
 * of the API's detail lists (`src/server/sitemap/child-sitemaps.ts`). The module loads on request, so the route
 * tree carries none of it.
 */
async function respond(): Promise<Response> {
  const { respondSitemapIndex } = await import('@/server/sitemap/child-sitemaps')
  return respondSitemapIndex({ env: process.env })
}

export const Route = createFileRoute('/sitemap.xml')({
  server: {
    handlers: {
      GET: () => respond(),
      HEAD: async () => {
        const response = await respond()
        return new Response(null, { status: response.status, headers: response.headers })
      },
    },
  },
})
