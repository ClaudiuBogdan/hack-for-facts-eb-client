import { createFileRoute, notFound, redirect } from '@tanstack/react-router'
import { DA_ROUTE_CACHE } from '@/features/procurement/lib/disclosure-cache'
import { canonicalCompanyCui, normalizeCompanyCui } from '@/features/private-companies/lib/normalize-company-cui'
import { buildPrivateCompanyRouteHead } from '@/features/private-companies/seo/private-company-seo'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'
import { droppedSearchKeys } from '@/lib/route-contract'
import { parsePrivateCompanySearch, privateCompanySearchSchema } from '@/schemas/private-company-profile-search'
import type { PrivateCompanyProfile } from '@/schemas/private-company'

export type PrivateCompanyRouteLoaderData = {
  /** Absent on a client-side navigation — the page's own query supplies it. */
  readonly profile?: PrivateCompanyProfile
  readonly cui: string
  /** D6 (root, scope B): the publication the server read under, and when — its public money carries direct purchases. */
  readonly disclosure?: string | null
  readonly disclosureReadAt?: number
}

export const Route = createFileRoute('/companies/$cui')({
  validateSearch: parsePrivateCompanySearch,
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
    // after hydration, and must render what the server did.
    const dropped = droppedSearchKeys(privateCompanySearchSchema, location.search, search)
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
      const { privateCompanyProfileQueryOptions } = await import('@/features/private-companies/hooks/use-private-company-profile')
      void context.queryClient.prefetchQuery(
        privateCompanyProfileQueryOptions(cui),
      )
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
      return { cui } satisfies PrivateCompanyRouteLoaderData
    }

    // Fetched directly, not through the query client — see the note on the
    // institution loader: seeding the server cache dehydrates the server's
    // `dataUpdatedAt`, which would make every CDN hit refetch on mount.
    const { fetchPrivateCompanyProfile } = await import('@/features/private-companies/api/private-company-api')
    // Read under the publication read first, and stamped: the page drops a seed the open tab no longer accepts (D6).
    const { seededUnder } = await import('@/features/procurement/api/procurement-da-release-status')
    const { profile, disclosure, disclosureReadAt } = await seededUnder(async () => ({ profile: await fetchPrivateCompanyProfile(cui) }))
    if (!profile) {
      throw notFound()
    }
    return { profile, cui, disclosure, disclosureReadAt } satisfies PrivateCompanyRouteLoaderData
  },
  head: ({ params, loaderData }) => {
    const data = loaderData as PrivateCompanyRouteLoaderData | undefined
    if (!data?.profile) {
      // Reached on a client-side navigation, where the profile has not been
      // fetched yet — a CUI placeholder, not "not found". The page corrects it
      // via `useClientDocumentTitle` once the query resolves. The SSR path
      // always has the profile, so crawlers never see this.
      return { meta: [{ title: `CUI ${data?.cui ?? params.cui}` }] }
    }
    return buildPrivateCompanyRouteHead(data.profile)
  },
})
