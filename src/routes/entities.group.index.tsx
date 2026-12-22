import { msg } from '@lingui/core/macro'
import { createFileRoute } from '@tanstack/react-router'
import { getSiteUrl } from '@/config/env'
import { NEW_GROUP_PATH, newGroupSearchSchema } from '@/features/entity-groups/lib/new-group-search'
import { translatorFor } from '@/lib/i18n'
import { buildRouteHead, localizedPageUrl } from '@/lib/page-head'
import { readRequestOrigin } from '@/lib/ssr/page-response'

/** The page that puts a group together. Its draft is in the address (`?cuis=`, `&name=`); the server reads no data for it. */
export const Route = createFileRoute('/entities/group/')({
  validateSearch: newGroupSearchSchema,
  // Only the request's origin, so the head's canonical is the same on the server and in the browser.
  loader: async (): Promise<{ readonly requestSiteUrl: string | undefined }> => ({
    requestSiteUrl: await Promise.resolve()
      .then(() => readRequestOrigin())
      .catch(() => undefined),
  }),
  // A reader's own tool: kept out of the index and of the sitemap, as the group pages it leads to.
  head: ({ match }) => {
    const locale = match.context.locale
    // In the request's own language: the shared Lingui instance may hold another request's.
    const translator = translatorFor(locale, match.pathname)
    const siteUrl = match.loaderData?.requestSiteUrl ?? getSiteUrl()
    const path = NEW_GROUP_PATH
    const head = buildRouteHead({
      siteUrl,
      path,
      locale,
      title: `${translator._(msg`Grup nou de instituții`)} — Transparenta.eu`,
      // The page's own sentence.
      description: translator._(msg`Alege cel puțin două instituții publice și vezi-le veniturile și cheltuielile la un loc.`),
      indexable: false,
    })
    // `buildRouteHead` names no canonical for a page kept out of the index; this one names its address without the draft.
    return { ...head, links: [...head.links, { rel: 'canonical', href: localizedPageUrl({ siteUrl, path, locale }) }] }
  },
})
