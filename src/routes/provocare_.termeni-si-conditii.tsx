import { createFileRoute } from '@tanstack/react-router'
import { getSiteUrl } from '@/config/env'
import { createPublicPageCacheHeaders } from '@/lib/http-cache'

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
  const canonical = `${siteUrl}/provocare/termeni-si-conditii`
  const title = 'Termeni și condiții provocare Cu ochii pe bugetele locale – Transparenta.eu'
  const description =
    'Termenii și condițiile specifice provocării Cu ochii pe bugetele locale organizate de Funky Citizens prin transparenta.eu.'

  return {
    meta: [
      { title },
      { name: 'description', content: description },
      { name: 'og:title', content: title },
      { name: 'og:description', content: description },
      { name: 'og:url', content: canonical },
      { name: 'robots', content: 'index,follow' },
    ],
    // A link: the `<meta name="canonical">` this page sent named nothing to a search engine.
    links: [{ rel: 'canonical', href: canonical }],
  }
}
