import { msg } from '@lingui/core/macro'
import { createFileRoute } from '@tanstack/react-router'
import { translatorFor } from '@/lib/i18n'
import { buildRouteHead } from '@/lib/page-head'
import { readRequestOrigin } from '@/lib/ssr/page-response'

export const Route = createFileRoute('/achizitii/metodologie')({
  // The request's origin, so the browser's head re-run names the same canonical as the server's (GSC-001 T2).
  loader: async () => ({ siteUrl: await Promise.resolve().then(() => readRequestOrigin()).catch(() => undefined) }),
  head: ({ loaderData, match }) => {
    if (!loaderData?.siteUrl) return {}
    const t = translatorFor(match.context.locale, '/achizitii/metodologie')
    return buildRouteHead({
      siteUrl: loaderData.siteUrl,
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
