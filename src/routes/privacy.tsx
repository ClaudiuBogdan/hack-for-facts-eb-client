import { createFileRoute } from '@tanstack/react-router'
import { localizedPageUrl } from '@/lib/page-head'
import { readRequestOrigin } from '@/lib/ssr/page-response'

export const Route = createFileRoute('/privacy')({
  // Indexed under its own address, in the request's language (GSC-001 T2). The request's origin, so the browser's head
  // re-run names the same canonical as the server's.
  loader: async () => ({ siteUrl: await Promise.resolve().then(() => readRequestOrigin()).catch(() => undefined) }),
  head: ({ loaderData, match }) =>
    loaderData?.siteUrl ? { links: [{ rel: 'canonical', href: localizedPageUrl({ siteUrl: loaderData.siteUrl, path: '/privacy', locale: match.context.locale }) }] } : {},
  staticData: {
    title: 'Privacy Policy',
  },
})
