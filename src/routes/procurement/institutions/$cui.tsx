import { DA_DISCLOSURE_CACHE, DA_ROUTE_CACHE } from '@/features/procurement/lib/disclosure-cache'
import { z } from 'zod'
import { createFileRoute, notFound } from '@tanstack/react-router'
import { msg } from '@lingui/core/macro'
import { buildRouteHead } from '@/lib/page-head'
import { markRecordUnread, readRequestOrigin, type RecordUnread } from '@/lib/ssr/page-response'
import { getSiteUrl } from '@/config/env'
import { createNoStoreHeaders, createPublicPageCacheHeaders } from '@/lib/http-cache'
import { translatorFor } from '@/lib/i18n'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'
import { parseProcurementBuyerSearch } from '@/schemas/procurement-buyer'
import type { ProcurementBuyerInitialData } from '@/features/procurement/components/buyer/procurement-buyer-page'
import type { BuyerProfile } from '@/features/procurement/lib/buyer-model'
import { procurementBuyerKeys } from '@/features/procurement/lib/buyer-keys'
import { buildInstitutionDocumentTitle } from '@/features/procurement/lib/procurement-page-titles'

const cuiSchema = z
  .string()
  .trim()
  .min(1)
  .regex(/^\d{1,12}$/, 'CUI invalid')

/**
 * One buyer's procurement page. What it describes comes from the URL: a
 * `year` from 2019 through the year in progress — or from the contract
 * awards' floor year when the API serves an earlier one (owner, 1 December
 * 2026); without one, or out of range, the last twelve months SEAP has
 * complete (they end at its cutoff, which the reads wait for). It is fixed
 * here, in the loader, so the server and the browser agree.
 *
 * The profile and the period's largest records are read on the server (kept
 * there ten minutes per buyer and period, under a deadline — see
 * `procurement-buyer-ssr.ts`) and seed the page's queries; on a client-side
 * navigation the loader starts them and returns at once, so the page frame
 * paints and fills in.
 */
export const Route = createFileRoute('/procurement/institutions/$cui')({
  ssr: true,
  // D6: a page left keeps no loader data in the router (root, 19 November 2026): its seed may name a supplier a publish withholds.
  ...DA_ROUTE_CACHE,
  params: {
    parse: (params) => {
      const parsed = cuiSchema.safeParse(params.cui)
      if (!parsed.success) throw notFound()
      return { cui: parsed.data }
    },
  },
  validateSearch: parseProcurementBuyerSearch,
  loaderDeps: ({ search }) => ({ year: search.year }),
  loader: async ({ context, params, deps }): Promise<ProcurementBuyerInitialData & RecordUnread & { readonly siteUrl?: string }> => {
    const { DIRECT_COMPARABLE_FROM, homeYear } = await import('@/features/procurement/lib/home-model')
    const { periodChoice, profileFirstYear } = await import('@/features/procurement/lib/profile-period')
    const latest = homeYear()
    // A year before 2019 is offered only while the API serves the buyer's contract awards from then: the floor is read for it alone.
    const first =
      deps.year !== undefined && deps.year < DIRECT_COMPARABLE_FROM
        ? profileFirstYear((await (await import('@/features/procurement/api/procurement-cutoff')).readCutoffOutcome(latest)).contractFloor)
        : DIRECT_COMPARABLE_FROM
    const choice = periodChoice(deps.year, latest, first)
    if (!shouldBlockLoaderForSsr()) {
      const hooks = await import('@/features/procurement/hooks/use-procurement-buyer')
      void context.queryClient.prefetchQuery(hooks.procurementBuyerQueryOptions(params.cui, choice)).catch(() => undefined)
      void context.queryClient.prefetchQuery(hooks.procurementBuyerRecordsQueryOptions(params.cui, choice)).catch(() => undefined)
      return { choice }
    }
    const siteUrl = await Promise.resolve().then(() => readRequestOrigin()).catch(() => undefined)
    // Read directly, not through the query client: a query created on the
    // server is dehydrated with the server's clock, so a copy served from a
    // shared cache would look stale on mount and read again.
    const { readProcurementBuyerForSsr } = await import('@/features/procurement/api/procurement-buyer-ssr')
    const { seededUnder } = await import('@/features/procurement/api/procurement-da-release-status')
    const read = await seededUnder(() => readProcurementBuyerForSsr(params.cui, choice))
    // An identifier the API refuses as an organisation's has no page.
    if (read.notFound) throw notFound()
    const named = read.profile ? !read.profile.nameUnread : read.name !== undefined
    return { ...read, siteUrl, ...(named ? {} : await markRecordUnread()) }
  },
  // A render with a failed or partial read is served once and read again, never
  // cached for everyone. The document follows the locale and theme cookies.
  headers: ({ loaderData }) =>
    // D6: a render whose publication is unknown is kept nowhere.
    !loaderData?.profile || loaderData.profile.partial || !loaderData.records || !loaderData.disclosure
      ? // The layout's cache headers merge key by key: a CDN directive of its own would outlive this one.
        { ...createNoStoreHeaders(), 'CDN-Cache-Control': 'no-store' }
      : createPublicPageCacheHeaders({
          // D6: within one publish (`disclosure-cache.ts`).
          ...DA_DISCLOSURE_CACHE,
          vary: ['Accept-Encoding', 'Cookie'],
        }),
  // In the request's own language: the shared Lingui instance may hold another
  // request's by the time a head that waited on its loader runs.
  head: ({ params, loaderData, match }) => {
    if (loaderData?.recordUnread) return {}
    const translator = translatorFor(match.context.locale, match.pathname)
    const profile = loaderData?.profile
    // After a period is picked in the browser the loader returns only the choice: any period's profile of the buyer names it.
    const cached = profile
      ? null
      : match.context.queryClient
          .getQueriesData<BuyerProfile>({ queryKey: procurementBuyerKeys.profiles(params.cui) })
          .find(([, data]) => data !== undefined)?.[1]
    const found = profile?.identity.name ?? loaderData?.name ?? cached?.identity.name ?? null
    const name = found && found !== params.cui ? found : null
    // A CUI with no record since 2019 (a supplier's, a mistyped one) is not a page for a search engine.
    // Contracts unread (the API abstaining), or no figure read at all, are unknown: never a reason to keep the page from search engines.
    const noRecords = profile ? profile.awards.count !== null && ![...profile.directYears, ...profile.awardYears].some((point) => (point.count ?? 0) > 0) && !profile.frameworks : false
    // The SSR loader resolved the buyer's name — a CUI-only title is a useless
    // search result. A client-side navigation corrects it once the read lands.
    const title = buildInstitutionDocumentTitle(translator, { cui: params.cui, authorityName: name })
    const description = name
      ? translator._(msg`Achizițiile publice ale instituției ${name}: ce cumpără, de la ce firme, când și cum, din SEAP.`)
      : translator._(msg`Achizițiile publice ale unei instituții: ce cumpără, de la ce firme, când și cum, din SEAP.`)
    // Period changes keep the profile URL. Only public, indexable profiles advertise translations.
    if (noRecords) return { meta: [{ title }, { name: 'robots', content: 'noindex' }, { name: 'description', content: description }], links: [] }
    return buildRouteHead({
      siteUrl: loaderData?.siteUrl ?? getSiteUrl(),
      path: `/procurement/institutions/${params.cui}`,
      locale: match.context.locale,
      title,
      description,
      indexable: true,
      breadcrumb: { above: [{ name: translator._(msg`Achiziții publice`), path: '/procurement' }], name: name ?? `CUI ${params.cui}` },
    })
  },
})
