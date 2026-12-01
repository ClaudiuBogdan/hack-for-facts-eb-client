import { createFileRoute } from '@tanstack/react-router'

/**
 * `/sitemap-<type>-<part>.xml`: one part of a generated detail list, written from the API's keys
 * (`src/server/sitemap/child-sitemaps.ts`). It sits at the root because a sitemap covers only addresses under its own
 * folder. `/sitemap-sections.xml` is a static file in `public/`, served before the app. Any other name answers 404.
 */
async function respond(file: string): Promise<Response> {
  const { respondChildSitemap } = await import('@/server/sitemap/child-sitemaps')
  return respondChildSitemap(file, { env: process.env })
}

export const Route = createFileRoute('/sitemap-{$file}')({
  server: {
    handlers: {
      GET: ({ params }) => respond(params.file),
      HEAD: async ({ params }) => {
        const response = await respond(params.file)
        return new Response(null, { status: response.status, headers: response.headers })
      },
    },
  },
})
