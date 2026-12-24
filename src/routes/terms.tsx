import { msg } from '@lingui/core/macro'
import { createFileRoute } from '@tanstack/react-router'
import { translatorFor } from '@/lib/i18n'
import { buildRouteHead } from '@/lib/page-head'
import { readRequestOrigin } from '@/lib/ssr/page-response'

export const Route = createFileRoute('/terms')({
  // The request's origin, so the browser's head re-run names the same canonical as the server's (GSC-001 T2).
  loader: async () => ({ siteUrl: await Promise.resolve().then(() => readRequestOrigin()).catch(() => undefined) }),
  head: ({ loaderData, match }) => {
    if (!loaderData?.siteUrl) return {}
    const t = translatorFor(match.context.locale, '/terms')
    return buildRouteHead({
      siteUrl: loaderData.siteUrl,
      path: '/terms',
      locale: match.context.locale,
      languageAlternates: false,
      indexable: true,
      title: `${t._(msg`Termeni de utilizare`)} — Transparenta.eu`,
      description: t._(msg`Regulile de folosire a platformei Transparenta.eu: conturi, forum, funcții cu AI, citarea sursei și preluarea datelor.`),
    })
  },
})
