import { msg } from '@lingui/core/macro'
import { createFileRoute } from '@tanstack/react-router'
import { getSiteUrl } from '@/config/env'
import { translatorFor } from '@/lib/i18n'
import { buildRouteHead } from '@/lib/page-head'

export const Route = createFileRoute('/agent')({
  // A signed-in reader's own chat: anyone else, a crawler too, is shown only a request to sign in.
  head: ({ match }) => {
    const { locale } = match.context
    const t = translatorFor(locale, '/agent')
    return buildRouteHead({
      siteUrl: getSiteUrl(),
      path: '/agent',
      locale,
      indexable: false,
      title: `${t._(msg`Transparenta Agent`)} — Transparenta.eu`,
      description: t._(msg`Sign in to chat with the agent about Romanian public data.`),
    })
  },
})
