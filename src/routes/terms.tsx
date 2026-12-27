import { msg } from '@lingui/core/macro'
import { createFileRoute } from '@tanstack/react-router'
import { getSiteUrl } from '@/config/env'
import { translatorFor } from '@/lib/i18n'
import { buildRouteHead } from '@/lib/page-head'

export const Route = createFileRoute('/terms')({
  head: ({ match }) => {
    const t = translatorFor(match.context.locale, '/terms')
    return buildRouteHead({
      siteUrl: match.context.siteUrl ?? getSiteUrl(),
      path: '/terms',
      locale: match.context.locale,
      indexable: true,
      title: `${t._(msg`Termeni de utilizare`)} — Transparenta.eu`,
      description: t._(msg`Regulile de folosire a platformei Transparenta.eu: conturi, forum, funcții cu AI, citarea sursei și preluarea datelor.`),
    })
  },
})
