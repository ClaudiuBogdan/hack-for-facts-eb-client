import { msg } from '@lingui/core/macro'
import { createFileRoute } from '@tanstack/react-router'
import { getSiteUrl } from '@/config/env'
import { translatorFor } from '@/lib/i18n'
import { buildRouteHead } from '@/lib/page-head'

export const Route = createFileRoute('/privacy')({
  head: ({ match }) => {
    const t = translatorFor(match.context.locale, '/privacy')
    return buildRouteHead({
      siteUrl: match.context.siteUrl ?? getSiteUrl(),
      path: '/privacy',
      locale: match.context.locale,
      indexable: true,
      title: `${t._(msg`Politica de confidențialitate`)} — Transparenta.eu`,
      description: t._(msg`Ce date personale prelucrează Transparenta.eu, în ce scop, cât timp le păstrează, cui le transmite și ce drepturi aveți.`),
    })
  },
  staticData: {
    title: 'Privacy Policy',
  },
})
