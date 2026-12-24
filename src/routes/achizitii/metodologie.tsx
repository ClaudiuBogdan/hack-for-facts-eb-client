import { msg } from '@lingui/core/macro'
import { createFileRoute } from '@tanstack/react-router'
import { getSiteUrl } from '@/config/env'
import { translatorFor } from '@/lib/i18n'
import { buildRouteHead } from '@/lib/page-head'

export const Route = createFileRoute('/achizitii/metodologie')({
  head: ({ match }) => {
    const t = translatorFor(match.context.locale, '/achizitii/metodologie')
    return buildRouteHead({
      siteUrl: match.context.siteUrl ?? getSiteUrl(),
      path: '/achizitii/metodologie',
      // The method is written in Romanian only: one address, whatever the request's language.
      locale: 'ro',
      languageAlternates: false,
      indexable: true,
      title: `${t._(msg`Cum citim banii din achizițiile publice`)} — Transparenta.eu`,
      description: t._(msg`Valoare atribuită, valoare estimată, plafon de acord-cadru, contracte subsecvente, acte adiționale: ce arată fiecare sumă și de ce nu se adună.`),
    })
  },
  staticData: {
    title: 'Metodologia valorilor din achiziții publice',
  },
})
