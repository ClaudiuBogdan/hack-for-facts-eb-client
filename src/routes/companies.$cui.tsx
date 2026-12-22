import { createFileRoute, notFound, redirect } from '@tanstack/react-router'
import { DA_ROUTE_CACHE } from '@/features/procurement/lib/disclosure-cache'
import { CompanyRouteNotFound } from '@/features/private-companies/components/profile/company-route-not-found'
import { canonicalCompanyCui, normalizeCompanyCui } from '@/features/private-companies/lib/normalize-company-cui'
import { CLOSED_COMPANY_CONTENT_SIGNAL } from '@/features/private-companies/seo/company-profile-access'
import type { CompanySeoSnapshot } from '@/features/private-companies/seo/company-seo-snapshot'
import { buildPrivateCompanyRouteHead } from '@/features/private-companies/seo/private-company-seo'
import type { AnafEvidence } from '@/features/private-companies/api/anaf-secondary'
import { getSiteUrl, isAnafSecondaryLinksEnabled } from '@/config/env'
import { createDegradedHeaders, markResponseDegraded, readRequestOrigin } from '@/lib/ssr/page-response'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'
import { droppedSearchKeys } from '@/lib/route-contract'
import { parsePrivateCompanySearch, privateCompanySearchSchema, type PrivateCompanySearchState } from '@/schemas/private-company-profile-search'
import type { PrivateCompanyProfile } from '@/schemas/private-company'
import { shareImageLang } from '@/lib/share-image-version'

export type PrivateCompanyRouteLoaderData = {
  /** Absent on a client-side navigation — the page's own query supplies it. Without its public money (null in it). */
  readonly profile?: PrivateCompanyProfile
  readonly cui: string
  /** D6 (root, scope B): the publication the server read under, and when — its public money carries direct purchases. */
  readonly disclosure?: string | null
  readonly disclosureReadAt?: number
  /** What the head says, read by the server's loader from the profile it rendered (absent on the client path). */
  readonly seo?: CompanySeoSnapshot
  /** The request's origin, so the head's canonical is the same on the server and in the browser. */
  readonly siteUrl?: string
  /** `timed-out`: the server rendered the shell past the SSR deadline, as a 503. */
  readonly ssrStatus?: 'timed-out' | 'unavailable'
  readonly omitShareImage?: boolean
  readonly anaf?: { readonly title: string; readonly evidence: AnafEvidence | 'failed' }
}

/** Search keys the profile no longer reads: an old link carrying one is moved to the same address without it. */
const RETIRED_SEARCH_KEYS = ['masura'] as const

export const Route = createFileRoute('/companies/$cui')({
  validateSearch: parsePrivateCompanySearch,
  // Registered here, not in the lazy file: beforeLoad refuses a non-CUI before that file loads, and the router picks
  // the not-found page from the routes it has by then (else the root's generic 404 on a server that has not yet
  // rendered a company page).
  notFoundComponent: CompanyRouteNotFound,
  // D6: its public money carries direct purchases — no loader data kept once the page is left. The document itself
  // goes out `no-store` (the layout's headers; this route sets none), stricter than the DA CDN headers.
  ...DA_ROUTE_CACHE,
  // One address per company: "RO1590082", " 1590082" or "01590082" move to /companies/1590082 with a 301 (the API
  // reads them as the same company), and what cannot be a CUI (a personal code among them) is a 404 before any read.
  beforeLoad: ({ params, search, location }) => {
    const cui = canonicalCompanyCui(params.cui)
    if (cui === null) throw notFound()
    if (cui !== params.cui) {
      throw redirect({ to: '/companies/$cui', params: { cui }, search: location.search, hash: location.hash, replace: true, statusCode: 301 })
    }
    // A view value the schema dropped as unreadable (`?plati=x`) leaves the address too: the browser reads the address
    // after hydration, and must render what the server did. So does a key the page no longer reads (`masura`: the
    // band's measure switch is gone, owner's choice), which the schema no longer knows to drop.
    const raw = location.search as Record<string, unknown>
    const dropped = [...droppedSearchKeys(privateCompanySearchSchema, raw, search), ...RETIRED_SEARCH_KEYS.filter((key) => raw[key] !== undefined)]
    if (dropped.length > 0) {
      const kept = Object.fromEntries(Object.entries(location.search as Record<string, unknown>).filter(([key]) => !dropped.includes(key)))
      throw redirect({ to: '/companies/$cui', params: { cui }, search: kept as never, hash: location.hash, replace: true })
    }
  },
  // Awaited on the SSR path only, so crawlers still get a full document with
  // the company's name in the head. In the browser the same await cost a dead
  // click of ~0.3–0.6s on the previous page; `PrivateCompanyRoutePage` already
  // renders `PrivateCompanyPageSkeleton` / `PrivateCompanyNotFound` off its own
  // query, so the client path returns immediately and lets it do the work.
  loader: async ({ context, params }) => {
    const cui = normalizeCompanyCui(params.cui)
    if (!cui) {
      throw notFound()
    }

    // The profile's reads (and their fixtures) load with the loader, not in
    // every page's code: this file is in every route's entry chunk.
    if (!shouldBlockLoaderForSsr()) {
      const { companyPageProfileQueryOptions, companyPublicMoneyQueryOptions } = await import('@/features/private-companies/hooks/use-private-company-profile')
      // The profile without its public money, which the head waits for, and the money beside it, shown when it comes.
      void context.queryClient.prefetchQuery(companyPageProfileQueryOptions(cui))
      void context.queryClient.prefetchQuery(companyPublicMoneyQueryOptions(cui))
      // The SEAP names behind the public money, started beside the profile
      // rather than after the page mounts. Imported here, not at the top:
      // this file is in every route's entry chunk, and the procurement reads
      // belong to the page's.
      void import('@/features/procurement/hooks/use-procurement-data')
        .then(({ procurementSupplierSliceQueryOptions }) =>
          context.queryClient.prefetchQuery(
            procurementSupplierSliceQueryOptions(cui),
          ),
        )
        .catch(() => undefined)
      // A browser navigation has no profile head. Do not attach the site's fallback image to a possible evidence page.
      if (isAnafSecondaryLinksEnabled()) return { cui, omitShareImage: true } satisfies PrivateCompanyRouteLoaderData
      return { cui } satisfies PrivateCompanyRouteLoaderData
    }

    // Fetched directly, not through the query client — see the note on the
    // institution loader: seeding the server cache dehydrates the server's
    // `dataUpdatedAt`, which would make every CDN hit refetch on mount.
    const [{ fetchPrivateCompanyProfile }, { seededUnder }, { createEntityPageSsrDeadline, settleWithinDeadline }] = await Promise.all([
      import('@/features/private-companies/api/private-company-api'),
      import('@/features/procurement/api/procurement-da-release-status'),
      import('@/features/entities/page-core/bootstrap/entity-page-ssr-deadline'),
    ])
    // Read under the publication read first, and stamped: the page drops a seed the open tab no longer accepts (D6).
    // Under the SSR deadline: past it the shell goes out as a 503 and the page reads the company itself; only the
    // API's null is a missing company. Without the public money: the browser reads it after the page (owner,
    // 11 December 2026), as it took seconds for a company paid hundreds of thousands of times and sent those pages
    // out past the deadline.
    const deadline = createEntityPageSsrDeadline()
    const outcome = await settleWithinDeadline(
      seededUnder(async () => ({ profile: await fetchPrivateCompanyProfile(cui, undefined, { publicMoney: false }) })),
      deadline,
    )
    if (outcome.status === 'timed-out') {
      await markResponseDegraded()
      return { cui, ssrStatus: 'timed-out' } satisfies PrivateCompanyRouteLoaderData
    }
    const { profile, disclosure, disclosureReadAt } = outcome.value
    if (!profile) {
      if (!isAnafSecondaryLinksEnabled()) throw notFound()

      // Only a missing profile spends the remaining document budget on ANAF.
      const controller = new AbortController()
      const read = import('@/features/private-companies/api/anaf-secondary')
        .then(({ findAnafEvidence }) => findAnafEvidence(cui, controller.signal))
        .catch(() => 'failed' as const)
      const result = await settleWithinDeadline(read, deadline)
      const evidence = result.status === 'resolved' ? result.value : 'failed'
      if (!evidence) throw notFound()
      const { anafTitle } = await import('@/features/private-companies/lib/anaf-title')
      const anaf = { title: anafTitle(cui), evidence } as const
      if (evidence === 'failed') {
        controller.abort()
        await markResponseDegraded()
        const ssrStatus = result.status === 'timed-out' ? 'timed-out' : 'unavailable'
        return { cui, anaf, omitShareImage: true, ssrStatus } satisfies PrivateCompanyRouteLoaderData
      }
      return { cui, anaf, omitShareImage: true } satisfies PrivateCompanyRouteLoaderData
    }
    const [{ buildCompanySeoSnapshot }, siteUrl] = await Promise.all([
      import('@/features/private-companies/seo/company-seo-snapshot'),
      Promise.resolve()
        .then(() => readRequestOrigin())
        .catch(() => undefined),
    ])
    return {
      profile,
      cui,
      disclosure,
      disclosureReadAt,
      seo: buildCompanySeoSnapshot(profile, cui),
      ...(siteUrl ? { siteUrl } : {}),
    } satisfies PrivateCompanyRouteLoaderData
  },
  // A timeout or failed ANAF check is temporary: no-store and Retry-After.
  // Only an open company keeps the site's AI policy; any other render says no search and no AI input (owner, 1 Dec 2026).
  headers: ({ loaderData }) => {
    const data = loaderData as PrivateCompanyRouteLoaderData | undefined
    return {
      ...(data?.ssrStatus ? createDegradedHeaders() : {}),
      ...(data?.seo?.open === true ? {} : { 'Content-Signal': CLOSED_COMPANY_CONTENT_SIGNAL }),
    }
  },
  // An ANAF document names only the code. A 404 never repeats the address it was given.
  head: ({ loaderData, match }) => {
    const data = loaderData as PrivateCompanyRouteLoaderData | undefined
    if (data?.anaf) return { meta: [{ title: data.anaf.title }, { name: 'robots', content: 'noindex,follow' }] }
    if (!data?.seo) return {}
    return buildPrivateCompanyRouteHead({
      seo: data.seo,
      locale: match.context.locale,
      siteUrl: data.siteUrl ?? getSiteUrl(),
      search: match.search as PrivateCompanySearchState,
      imageLang: shareImageLang(match.search),
    })
  },
})
