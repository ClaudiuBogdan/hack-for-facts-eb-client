import { createFileRoute } from '@tanstack/react-router'
import { getSiteUrl } from '@/config/env'
import { createPublicPageCacheHeaders } from '@/lib/http-cache'
import { buildRouteHead } from '@/lib/page-head'

export const Route = createFileRoute('/provocare_/termeni-si-conditii')({
  ssr: true,
  headers: () =>
    createPublicPageCacheHeaders({
      browserMaxAgeSeconds: 0,
      sharedMaxAgeSeconds: 600,
      staleWhileRevalidateSeconds: 3600,
    }),
  head: ({ match }) => buildBudgetChallengeTermsHead(match.context.siteUrl ?? getSiteUrl()),
})

/** The terms are in Romanian only: one address, whatever the request's language. */
function buildBudgetChallengeTermsHead(siteUrl: string) {
  return buildRouteHead({
    siteUrl,
    path: '/provocare/termeni-si-conditii',
    locale: 'ro',
    title: 'Termeni și condiții provocare Cu ochii pe bugetele locale – Transparenta.eu',
    description: 'Termenii și condițiile specifice provocării Cu ochii pe bugetele locale organizate de Funky Citizens prin transparenta.eu.',
    indexable: true,
    languageAlternates: false,
  })
}
