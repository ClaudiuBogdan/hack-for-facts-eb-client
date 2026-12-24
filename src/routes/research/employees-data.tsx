import { msg } from '@lingui/core/macro'
import { createFileRoute } from '@tanstack/react-router'
import { translatorFor } from '@/lib/i18n'
import { buildRouteHead } from '@/lib/page-head'
import { readRequestOrigin } from '@/lib/ssr/page-response'

export const Route = createFileRoute('/research/employees-data')({
  // The request's origin, so the browser's head re-run names the same canonical as the server's (GSC-001 T2).
  loader: async () => ({ siteUrl: await Promise.resolve().then(() => readRequestOrigin()).catch(() => undefined) }),
  head: ({ loaderData, match }) => {
    if (!loaderData?.siteUrl) return {}
    const t = translatorFor(match.context.locale, '/research/employees-data')
    return buildRouteHead({
      siteUrl: loaderData.siteUrl,
      path: '/research/employees-data',
      // The table and its notes are written in Romanian only: one address, whatever the request's language.
      locale: 'ro',
      languageAlternates: false,
      indexable: true,
      title: `${t._(msg`Personalul din primării și consilii județene`)} — Transparenta.eu`,
      description: t._(msg`Tabel cu posturile ocupate, plafonul legal, angajații la 1.000 de locuitori și cheltuielile din 2024 pentru fiecare primărie și consiliu județean.`),
    })
  },
})
