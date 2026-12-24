import { DA_DISCLOSURE_CACHE, DA_ROUTE_CACHE } from '@/features/procurement/lib/disclosure-cache'
import { z } from 'zod'
import { createFileRoute, notFound } from '@tanstack/react-router'
import { msg } from '@lingui/core/macro'
import { buildRouteHead } from '@/lib/page-head'
import { markRecordUnread, readRequestOrigin, readRequestSignal, type RecordUnread } from '@/lib/ssr/page-response'
import { getSiteUrl } from '@/config/env'
import { createNoStoreHeaders, createPublicPageCacheHeaders } from '@/lib/http-cache'
import { translatorFor } from '@/lib/i18n'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'
import { parseProcurementSupplierSearch } from '@/schemas/procurement-supplier'
import type { ProcurementSupplierInitialData } from '@/features/procurement/components/supplier/procurement-supplier-page'
import { buildSupplierDocumentTitle } from '@/features/procurement/lib/procurement-page-titles'
import { procurementSupplierKeys } from '@/features/procurement/lib/supplier-keys'
import type { SupplierProfile } from '@/features/procurement/lib/supplier-model'
import { soldDirectly } from '@/features/procurement/lib/supplier-sold'

const cuiSchema = z
  .string()
  .trim()
  .min(1)
  .regex(/^\d{1,12}$/, 'CUI invalid')

/**
 * One firm's procurement page. What it describes comes from the URL: a
 * `year` from 2019 through the year in progress; without one, or out of
 * range, the last twelve months SEAP has complete. It is fixed here, in the
 * loader, so the server and the browser agree.
 *
 * The profile and the period's largest direct purchases are read on the server
 * (kept there ten minutes per firm and period, under a deadline — see
 * `procurement-supplier-ssr.ts`) and seed the page's queries; on a client-side
 * navigation the loader starts them and returns at once, so the page frame
 * paints and fills in.
 */
export const Route = createFileRoute('/procurement/suppliers/$cui')({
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
  validateSearch: parseProcurementSupplierSearch,
  loaderDeps: ({ search }) => ({ year: search.year }),
  loader: async ({ context, params, deps }): Promise<ProcurementSupplierInitialData & RecordUnread & { readonly siteUrl?: string }> => {
    const { homeYear } = await import('@/features/procurement/lib/home-model')
    const { periodChoice } = await import('@/features/procurement/lib/profile-period')
    const choice = periodChoice(deps.year, homeYear())
    if (!shouldBlockLoaderForSsr()) {
      const hooks = await import('@/features/procurement/hooks/use-procurement-supplier')
      void context.queryClient.prefetchQuery(hooks.procurementSupplierQueryOptions(params.cui, choice)).catch(() => undefined)
      void context.queryClient.prefetchQuery(hooks.procurementSupplierDirectQueryOptions(params.cui, choice)).catch(() => undefined)
      return { choice }
    }
    const siteUrl = await Promise.resolve().then(() => readRequestOrigin()).catch(() => undefined)
    const reader = await Promise.resolve().then(() => readRequestSignal()).catch(() => undefined)
    // Read directly, not through the query client: a query created on the
    // server is dehydrated with the server's clock, so a copy served from a
    // shared cache would look stale on mount and read again.
    const { readProcurementSupplierForSsr } = await import('@/features/procurement/api/procurement-supplier-ssr')
    const { seededUnder } = await import('@/features/procurement/api/procurement-da-release-status')
    const read = await seededUnder(() => readProcurementSupplierForSsr(params.cui, choice, reader))
    // An identifier the API refuses as an organisation's (a foreign or malformed key in a ranking) has no page.
    if (read.notFound) throw notFound()
    const { profile, named } = read
    // Whether a firm with no direct purchase belongs in the index hangs on its contract awards (`head`). While they can't
    // be asked about, the page's robots line is not known.
    const awardsDecide = profile ? !profile.withheld && !soldDirectly(profile) : named?.soldDirectly === false
    const unsettled = awardsDecide && read.awarded === undefined
    return { ...read, siteUrl, ...((profile ? profile.nameUnread : !named) || unsettled ? await markRecordUnread() : {}) }
  },
  // A render with a failed or partial read is served once and read again, never
  // cached for everyone. The document follows the locale and theme cookies.
  headers: ({ loaderData }) =>
    // D6: a render whose publication is unknown is kept nowhere. A firm with no direct purchase whose awards could not
    // be asked about carries a robots line that may be wrong: served once, read again. A withheld code's page (PROC-DG0B)
    // is kept nowhere either: the API stores no supplier-scoped answer.
    !loaderData?.profile || loaderData.profile.partial || loaderData.profile.withheld || !loaderData.direct || !loaderData.disclosure || (!soldDirectly(loaderData.profile) && loaderData.awarded === undefined)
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
    // After a period is picked in the browser the loader returns only the choice: any period's profile of the firm names it.
    const cached = profile
      ? null
      : match.context.queryClient
          .getQueriesData<SupplierProfile>({ queryKey: procurementSupplierKeys.profiles(params.cui) })
          .find(([, data]) => data !== undefined)?.[1]
    const found = profile?.name ?? loaderData?.named?.name ?? cached?.name ?? null
    const name = found && found !== params.cui ? found : null
    // A CUI with neither a direct purchase since 2019 nor a published contract award (a buyer's, a mistyped one) is not a
    // page for a search engine. A firm with awards alone is indexed as any supplier's page (owner, D5, via root 28 November
    // 2026); the server asks only whether it has any (`awarded`), and a code the API refuses (withheld, a person's) has none.
    // A code the API answers as withheld (D6, or not shown by its names view: PROC-DG0B) is never indexed, whatever it won.
    // A server render whose profile failed goes by the reads that did answer (`named`), or is a 503 with no head of its
    // own (above). A client navigation's loader returns only the choice.
    const noRecords = profile
      ? profile.withheld === true || (!soldDirectly(profile) && loaderData?.awarded !== true)
      : loaderData?.named?.soldDirectly === false && loaderData.awarded !== true
    const title = buildSupplierDocumentTitle(translator, { cui: params.cui, supplierName: name })
    const description = name
      ? translator._(msg`${name} ca furnizor al statului: ce instituții cumpără de la firmă, ce vinde, unde, cum câștigă și cu cine, din SEAP.`)
      : translator._(msg`O firmă ca furnizor al statului: ce instituții cumpără de la ea, ce vinde, unde, cum câștigă și cu cine, din SEAP.`)
    // Period changes keep the profile URL. Only public, indexable profiles advertise translations.
    if (noRecords) return { meta: [{ title }, { name: 'robots', content: 'noindex' }, { name: 'description', content: description }], links: [] }
    return buildRouteHead({
      siteUrl: loaderData?.siteUrl ?? getSiteUrl(),
      path: `/procurement/suppliers/${params.cui}`,
      locale: match.context.locale,
      title,
      description,
      indexable: true,
      breadcrumb: { above: [{ name: translator._(msg`Achiziții publice`), path: '/procurement' }], name: name ?? `CUI ${params.cui}` },
    })
  },
})
