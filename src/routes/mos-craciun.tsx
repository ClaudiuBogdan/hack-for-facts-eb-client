import { createFileRoute } from '@tanstack/react-router'
import { buildSantaHead } from '@/features/campaigns/mos-craciun/lib/santa-head'
import { CHRISTMAS_ARRIVAL_SCRIPT } from '@/features/campaigns/mos-craciun/lib/christmas-arrival-script'
import { createPublicPageCacheHeaders } from '@/lib/http-cache'

/** The Christmas campaign's page, an invented company's profile. */
export const Route = createFileRoute('/mos-craciun')({
  ssr: true,
  headers: () => createPublicPageCacheHeaders({ sharedMaxAgeSeconds: 3600, staleWhileRevalidateSeconds: 604800 }),
  head: ({ match }) => ({
    ...buildSantaHead((match.context as { readonly locale?: string } | undefined)?.locale === 'en' ? 'en' : 'ro'),
    scripts: [{ children: CHRISTMAS_ARRIVAL_SCRIPT }],
  }),
})
