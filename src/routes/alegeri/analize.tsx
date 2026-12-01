import { createFileRoute } from '@tanstack/react-router'
import { msg } from '@lingui/core/macro'
import { getSiteUrl } from '@/config/env'
import type { LocalMandates } from '@/features/elections/analytics/lib/mandates'
import { electionsNoStoreHeaders, electionsPageHead } from '@/features/elections/lib/elections-head'
import { translatorFor } from '@/lib/i18n'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'
import { ELECTIONS_ANALYTICS_DEFAULT_VIEW, parseElectionsAnalyticsSearch } from '@/schemas/elections-search'

export interface ElectionsAnalyticsLoaderData {
  /** The local mandates, on a server render whose read succeeded; the page's own query reads them otherwise. */
  readonly mandates?: LocalMandates
}

/**
 * `/alegeri/analize`: the elections' analysis page, one question per view in
 * the address (`tip`, `dupa`, `judet`; Hartă adds `alegere` and `partid`). The local mandates are read on the
 * server under the elections pages' deadline and reach the page already
 * folded into party lines; in the browser the loader starts the read and
 * returns at once. Only the Mandate view draws them (about 780 KB read, S7),
 * so another view reads nothing here; the loader runs again only when the
 * view moves to or from Mandate, never on a county or a section.
 */
export const Route = createFileRoute('/alegeri/analize')({
  ssr: true,
  validateSearch: parseElectionsAnalyticsSearch,
  loaderDeps: ({ search }) => ({ mandates: (search.tip ?? ELECTIONS_ANALYTICS_DEFAULT_VIEW) === 'mandate' }),
  loader: async ({ context, deps, abortController }): Promise<ElectionsAnalyticsLoaderData> => {
    if (!deps.mandates) return {}
    if (!shouldBlockLoaderForSsr()) {
      const hooks = await import('@/features/elections/analytics/hooks/use-elections-analytics')
      void context.queryClient.prefetchQuery(hooks.localMandatesQueryOptions()).catch(() => undefined)
      return {}
    }
    const { readLocalMandatesForSsr } = await import('@/features/elections/analytics/api/elections-analytics-ssr')
    const mandates = await readLocalMandatesForSsr(abortController.signal)
    return mandates ? { mandates } : {}
  },
  headers: electionsNoStoreHeaders,
  // In the request's own language. The bare page is indexed; a reader's own question is answered, not indexed.
  head: ({ match }) => {
    const translator = translatorFor(match.context.locale)
    const search = match.search as Record<string, unknown>
    // Only the page's own keys make a question; the language (`lang`) is the site's, and leaves the page bare.
    const bare = ['tip', 'dupa', 'judet', 'alegere', 'partid', 'candidat', 'referendum'].every((key) => search[key] === undefined)
    // Named for what the page draws today (the SEO session, 2026-11-28): the title grows with the views.
    // The referendums view draws other elections than the local ones: its own title and description (noindex as every view).
    const referendums = search.tip === 'referendum'
    return electionsPageHead({
      title: referendums ? translator._(msg`Referendumurile naționale, 1991–2019 — Transparenta.eu`) : translator._(msg`Analiza alegerilor locale 2024 — Transparenta.eu`),
      description: referendums
        ? translator._(msg`Întrebările referendumurilor naționale din 1991–2019, răspunsurile, validitatea publicată și prezența, pe județe, din rezultatele oficiale.`)
        : translator._(msg`Cine a obținut primăriile și mandatele de consilier la alegerile locale din 2024, pe partide și pe județe, din rezultatele oficiale.`),
      canonical: `${getSiteUrl()}/alegeri/analize`,
      indexed: bare,
    })
  },
})
