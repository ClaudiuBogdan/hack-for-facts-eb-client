import { createFileRoute } from '@tanstack/react-router'
import { msg } from '@lingui/core/macro'
import { getSiteUrl } from '@/config/env'
import { translatorFor } from '@/lib/i18n'
import { buildRouteHead } from '@/lib/page-head'

/** `/charts`: the charts saved in this browser. The page itself is in `index.lazy.tsx`. */
export const Route = createFileRoute('/charts/')({
  // In the browser, the saved charts' database starts opening alongside the page's code (not awaited: the page never
  // waits on it), so the list's first read finds it open.
  loader: () => {
    if (typeof window === 'undefined') return
    // A failure is left to the page, which loads the store itself and reports it.
    import('@/components/charts/local-store/charts-store')
      .then(({ chartsStore }) => chartsStore.prepare())
      .catch(() => undefined)
  },
  // In the request's own language: the shared Lingui instance may hold another request's.
  head: ({ match }) => {
    const translator = translatorFor(match.context.locale, match.pathname)
    return buildRouteHead({
      siteUrl: match.context.siteUrl ?? getSiteUrl(),
      path: '/charts',
      locale: match.context.locale,
      indexable: true,
      title: translator._(msg`Saved charts – Transparenta.eu`),
      description: translator._(msg`Manage and search your locally saved charts. Create, favorite, categorize, and share your visualizations.`),
    })
  },
})
