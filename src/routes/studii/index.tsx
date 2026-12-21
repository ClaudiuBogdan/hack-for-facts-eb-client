import { createFileRoute } from '@tanstack/react-router'
import { msg } from '@lingui/core/macro'
import { getSiteUrl } from '@/config/env'
import { createPublicPageCacheHeaders } from '@/lib/http-cache'
import { translatorFor } from '@/lib/i18n'
import { studyImage } from '@/features/studies/lib/study-head'
import { buildRouteHead } from '@/lib/page-head'
import { readRequestOrigin } from '@/lib/ssr/page-response'
import { isBareAddress } from '@/features/studies/lib/study-route-head'

/**
 * `/studii` — the studies catalogue. Its content is the registry's, bundled
 * with the build: the server reads nothing, so the page renders at once and
 * every render of the same build is the same document.
 */
export const Route = createFileRoute('/studii/')({
  ssr: true,
  loader: async () => {
    const [{ loadStudyCatalogue }, requestSiteUrl] = await Promise.all([
      import('@/features/studies/lib/study-page-loader'),
      Promise.resolve()
        .then(() => readRequestOrigin())
        .catch(() => undefined),
    ])
    return { ...(await loadStudyCatalogue()), requestSiteUrl }
  },
  // Nominated for the shared HTML cache (`docs/cloudflare-public-html.md`); inert until the path is allowlisted.
  headers: ({ loaderData }) =>
    loaderData?.studies.some((study) => study.status === 'published')
      ? createPublicPageCacheHeaders({ canonicalHtml: true, sharedMaxAgeSeconds: 300, staleWhileRevalidateSeconds: 3600 })
      : {},
  head: ({ loaderData, match }) => {
    if (!loaderData) return {}
    const locale = match.context.locale === 'en' ? 'en' : 'ro'
    const translator = translatorFor(locale, match.pathname)
    const siteUrl = loaderData.requestSiteUrl ?? getSiteUrl()
    return buildRouteHead({
      siteUrl,
      image: studyImage(loaderData.studies[0], siteUrl, 'catalogue'),
      path: '/studii',
      locale,
      title: `${translator._(msg`Studii`)} — Transparenta.eu`,
      description: translator._(
        msg`Analize Transparenta.eu pe date publice verificate: unde trăiesc, muncesc și se deplasează românii, cu sursele și metodele fiecărei cifre.`,
      ),
      // Indexed once it lists a published study; a local build listing drafts only is not.
      indexable: loaderData.studies.some((study) => study.status === 'published') && isBareAddress(match.search),
    })
  },
})
