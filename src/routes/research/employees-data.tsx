import { msg } from '@lingui/core/macro'
import { createFileRoute } from '@tanstack/react-router'
import { getSiteUrl } from '@/config/env'
import { translatorFor } from '@/lib/i18n'
import { buildRouteHead } from '@/lib/page-head'

export const Route = createFileRoute('/research/employees-data')({
  head: ({ match }) => {
    const t = translatorFor(match.context.locale, '/research/employees-data')
    return buildRouteHead({
      siteUrl: match.context.siteUrl ?? getSiteUrl(),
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
