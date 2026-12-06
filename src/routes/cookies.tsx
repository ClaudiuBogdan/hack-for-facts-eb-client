import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { sanitizeRedirect } from '@/features/privacy/lib/safe-redirect'
import { localizedPageUrl } from '@/lib/page-head'
import { readRequestOrigin } from '@/lib/ssr/page-response'

/**
 * `redirect` is where the reader came from. Anything that is not a
 * same-origin path is dropped here, so the page and its return navigation
 * only ever see a value the router can follow.
 */
const searchSchema = z.object({
  redirect: z.unknown().optional().transform(sanitizeRedirect),
})

/** The consent switches, not the policy (that is /cookie-policy): nothing here for a search result, so it stays out of the index. */
const ROBOTS = { name: 'robots', content: 'noindex,follow' }

export const Route = createFileRoute('/cookies')({
  validateSearch: searchSchema,
  loader: async () => ({ siteUrl: await readRequestOrigin() }),
  head: ({ loaderData, match }) => {
    if (!loaderData?.siteUrl) return { meta: [ROBOTS] }
    const href = localizedPageUrl({ siteUrl: loaderData.siteUrl, path: '/cookies', locale: match.context.locale })
    return { meta: [ROBOTS], links: [{ rel: 'canonical', href }] }
  },
  staticData: {
    title: 'Cookie Settings',
  },
})
