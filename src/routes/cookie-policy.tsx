import { msg } from '@lingui/core/macro'
import { createFileRoute } from '@tanstack/react-router'
import { getSiteUrl } from '@/config/env'
import { translatorFor } from '@/lib/i18n'
import { buildRouteHead } from '@/lib/page-head'

export const Route = createFileRoute('/cookie-policy')({
  head: ({ match }) => {
    const t = translatorFor(match.context.locale, '/cookie-policy')
    return buildRouteHead({
      siteUrl: match.context.siteUrl ?? getSiteUrl(),
      path: '/cookie-policy',
      locale: match.context.locale,
      indexable: true,
      title: `${t._(msg`Politica privind cookie-urile`)} — Transparenta.eu`,
      description: t._(msg`Ce cookie-uri și ce date păstrate în browser folosește Transparenta.eu: care sunt necesare, care sunt opționale și cum vă schimbați alegerea.`),
    })
  },
  staticData: {
    title: 'Cookie Policy',
  },
})
