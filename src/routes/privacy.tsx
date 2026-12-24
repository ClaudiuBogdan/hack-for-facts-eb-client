import { msg } from '@lingui/core/macro'
import { createFileRoute } from '@tanstack/react-router'
import { translatorFor } from '@/lib/i18n'
import { buildRouteHead } from '@/lib/page-head'
import { readRequestOrigin } from '@/lib/ssr/page-response'

export const Route = createFileRoute('/privacy')({
  // The request's origin, so the browser's head re-run names the same canonical as the server's (GSC-001 T2).
  loader: async () => ({ siteUrl: await Promise.resolve().then(() => readRequestOrigin()).catch(() => undefined) }),
  head: ({ loaderData, match }) => {
    if (!loaderData?.siteUrl) return {}
    const t = translatorFor(match.context.locale, '/privacy')
    return buildRouteHead({
      siteUrl: loaderData.siteUrl,
      path: '/privacy',
      locale: match.context.locale,
      languageAlternates: false,
      indexable: true,
      title: `${t._(msg`Politica de confidențialitate`)} — Transparenta.eu`,
      description: t._(msg`Ce date personale prelucrează Transparenta.eu, în ce scop, cât timp le păstrează, cui le transmite și ce drepturi aveți.`),
    })
  },
  staticData: {
    title: 'Privacy Policy',
  },
})
