import { msg } from '@lingui/core/macro'
import { createFileRoute } from '@tanstack/react-router'
import { translatorFor } from '@/lib/i18n'
import { buildRouteHead } from '@/lib/page-head'
import { readRequestOrigin } from '@/lib/ssr/page-response'

export const Route = createFileRoute('/cookie-policy')({
  // The request's origin, so the browser's head re-run names the same canonical as the server's (GSC-001 T2).
  loader: async () => ({ siteUrl: await Promise.resolve().then(() => readRequestOrigin()).catch(() => undefined) }),
  head: ({ loaderData, match }) => {
    if (!loaderData?.siteUrl) return {}
    const t = translatorFor(match.context.locale, '/cookie-policy')
    return buildRouteHead({
      siteUrl: loaderData.siteUrl,
      path: '/cookie-policy',
      locale: match.context.locale,
      languageAlternates: false,
      indexable: true,
      title: `${t._(msg`Politica privind cookie-urile`)} — Transparenta.eu`,
      description: t._(msg`Ce cookie-uri și ce date păstrate în browser folosește Transparenta.eu: care sunt necesare, care sunt opționale și cum vă schimbați alegerea.`),
    })
  },
  staticData: {
    title: 'Cookie Policy',
  },
})
