import { msg, plural } from '@lingui/core/macro'
import type { QueryClient } from '@tanstack/react-query'
import { createFileRoute, notFound, redirect } from '@tanstack/react-router'
import { getSiteUrl } from '@/config/env'
import { MAX_GROUP_MEMBERS, groupPath, parseGroupCuis } from '@/features/entity-groups/lib/group-address'
import { groupSearchSchema, readGroupView } from '@/features/entity-groups/lib/group-search'
import { translatorFor } from '@/lib/i18n'
import { buildRouteHead, localizedPageUrl } from '@/lib/page-head'
import { withDeadline } from '@/lib/ssr/deadline-signal'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'

export type GroupRouteLoaderData = {
  readonly cuis: readonly string[]
  /** More codes than `MAX_GROUP_MEMBERS`: nothing was read. */
  readonly tooMany: boolean
  /** `partial` when a server read failed or passed its deadline: the browser reads it again. */
  readonly serverRead: 'complete' | 'partial'
  /** The confirmed members, when the identity was read: the head counts them, as the page's title does. */
  readonly memberCount: number | undefined
}

type PrefetchOutcome = Pick<GroupRouteLoaderData, 'serverRead' | 'memberCount'>

/** A query function whose signal also fires at what is left of the deadline, so the API request does not outlive the response. */
function underDeadline<C extends { readonly signal: AbortSignal }, T>(queryFn: ((context: C) => T) | undefined, remainingMs: () => number | undefined): (context: C) => T {
  return (context) => {
    if (queryFn === undefined) throw new Error('A group read has no query function.')
    return queryFn({ ...context, signal: withDeadline(context.signal, remainingMs()) ?? context.signal })
  }
}

/**
 * The identity, then the key figures of the confirmed members (every money read is theirs, never the address's list)
 * beside the newest whole year, which decides whether the page's year is partial. Imported on demand: this file is in every page's start-up code (docs/route-contracts.md).
 */
async function prefetchGroupReads(queryClient: QueryClient, cuis: readonly string[], rawSearch: unknown): Promise<PrefetchOutcome> {
  const [
    { groupIdentityQueryOptions, groupMemberCuis, groupSeriesQueryOptions },
    { latestCompleteYearQueryOptions },
    { buildChallengeEntityAnalysisTrendPeriod },
    { createEntityPageSsrDeadline, remainingDeadlineMs, settleWithinDeadline },
  ] = await Promise.all([
    import('@/features/entity-groups/api/group-queries'),
    import('@/lib/api/budget-as-of'),
    import('@/features/challenges/components/analysis/challenge-entity-analysis-queries'),
    import('@/features/entities/page-core/bootstrap/entity-page-ssr-deadline'),
  ])
  const view = readGroupView(groupSearchSchema.parse(rawSearch))
  const identity = groupIdentityQueryOptions(cuis)
  const wholeYear = latestCompleteYearQueryOptions()
  const trendPeriod = buildChallengeEntityAnalysisTrendPeriod({ periodType: view.periodType, selectedYear: view.year })
  // The key the page builds from the same members: the server's answer is the browser's.
  const seriesFor = (members: readonly string[]) => groupSeriesQueryOptions({ cuis: members, reportType: view.reportType, measure: view.measure }, trendPeriod)

  // A client navigation never waits (src/lib/ssr/loader-blocking.ts): the page reads the same options itself.
  if (!shouldBlockLoaderForSsr()) {
    void queryClient.prefetchQuery(wholeYear)
    const known = queryClient.getQueryData(identity.queryKey)
    if (known !== undefined) {
      const members = groupMemberCuis(known, cuis)
      if (members.length >= 2) void queryClient.prefetchQuery(seriesFor(members))
      return { serverRead: 'complete', memberCount: members.length }
    }
    void queryClient
      .fetchQuery(identity)
      .then((identities) => {
        const members = groupMemberCuis(identities, cuis)
        return members.length >= 2 ? queryClient.prefetchQuery(seriesFor(members)) : undefined
      })
      .catch(() => undefined)
    return { serverRead: 'complete', memberCount: undefined }
  }

  // The entity page's SSR deadline, one for both reads: Start sends no HTML until every loader has resolved.
  const deadline = createEntityPageSsrDeadline()
  const remainingMs = () => (deadline === undefined ? undefined : remainingDeadlineMs(deadline))
  let series: ReturnType<typeof seriesFor> | undefined
  let settled = false
  const reads = (async () => {
    const identities = await queryClient.fetchQuery({ ...identity, queryFn: underDeadline(identity.queryFn, remainingMs) })
    const members = groupMemberCuis(identities, cuis)
    // Fewer than two members is a message page: no key figures to read. Past the deadline, the browser reads them.
    if (members.length < 2 || settled) return
    series = seriesFor(members)
    // Each keeps its answer when the other fails.
    const answers = await Promise.allSettled([
      queryClient.fetchQuery({ ...series, queryFn: underDeadline(series.queryFn, remainingMs) }),
      queryClient.fetchQuery({ ...wholeYear, queryFn: underDeadline(wholeYear.queryFn, remainingMs) }),
    ])
    for (const answer of answers) if (answer.status === 'rejected') throw answer.reason
  })()
  const outcome = await settleWithinDeadline(reads, deadline).catch(() => ({ status: 'failed' }) as const)
  settled = true
  const identities = queryClient.getQueryData(identity.queryKey)
  const memberCount = identities === undefined ? undefined : groupMemberCuis(identities, cuis).length
  if (outcome.status === 'resolved') return { serverRead: 'complete', memberCount }

  // What did not arrive leaves the server's cache: the response carries nothing half-read, and the browser reads it.
  for (const { queryKey } of series === undefined ? [identity] : [identity, series, wholeYear]) {
    if (queryClient.getQueryState(queryKey)?.status === 'success') continue
    await queryClient.cancelQueries({ queryKey, exact: true })
    queryClient.removeQueries({ queryKey, exact: true })
  }
  return { serverRead: 'partial', memberCount }
}

export const Route = createFileRoute('/entities/group/$cuis')({
  validateSearch: groupSearchSchema,
  // One address per group: the CUIs sorted, without duplicates, dashed. No CUI at all is a 404 before any read, one CUI
  // is its entity page in one hop, and any other spelling moves to the canonical one (a part that is no CUI is dropped).
  beforeLoad: ({ params, location }) => {
    const { cuis, isCanonical } = parseGroupCuis(params.cuis)
    const [first] = cuis
    if (first === undefined) throw notFound()
    if (cuis.length === 1) {
      throw redirect({ to: '/entities/$cui', params: { cui: first }, search: location.search, hash: location.hash, replace: true, statusCode: 301 })
    }
    if (!isCanonical) {
      throw redirect({ to: '/entities/group/$cuis', params: { cuis: cuis.join('-') }, search: location.search, hash: location.hash, replace: true, statusCode: 301 })
    }
  },
  loader: async ({ context, params, location }): Promise<GroupRouteLoaderData> => {
    const { cuis } = parseGroupCuis(params.cuis)
    const tooMany = cuis.length > MAX_GROUP_MEMBERS
    // The reads refuse a list this long: none is built.
    if (tooMany) return { cuis, tooMany, serverRead: 'complete', memberCount: undefined }
    // Never throws for a read: a failed or late one is the browser's to read again.
    const { serverRead, memberCount } = await prefetchGroupReads(context.queryClient, cuis, location.search).catch(() => ({ serverRead: 'partial' as const, memberCount: undefined }))
    return { cuis, tooMany, serverRead, memberCount }
  },
  // Kept out of the index (owner, 5 Dec): no JSON-LD, the site's generic share image, no sitemap entry.
  head: ({ match }) => {
    // A not-found match has no loader data: the root's head stands, as on the entity page.
    if (!match.loaderData) return {}
    const { cuis, tooMany, memberCount } = match.loaderData
    const locale = match.context.locale
    // In the request's own language: the shared Lingui instance may hold another request's.
    const translator = translatorFor(locale, match.pathname)
    // The confirmed members, as the page's title counts them; over the cap nothing is read, and both count the address's
    // codes. Until the identity is read, no count: a code may be no institution.
    const count = memberCount ?? (tooMany ? cuis.length : 0)
    // No confirmed member, or not known yet: a title and a description without a count.
    const automatic =
      count === 0
        ? translator._(msg`Grup de instituții publice`)
        : translator._(msg`${plural(count, { one: 'Grup de # instituție publică', few: 'Grup de # instituții publice', other: 'Grup de # de instituții publice' })}`)
    const siteUrl = match.context.siteUrl ?? getSiteUrl()
    const path = groupPath(cuis)
    const head = buildRouteHead({
      siteUrl,
      path,
      locale,
      // A string, never markup: the framework escapes it.
      title: `${readGroupView(match.search).name ?? automatic} — Transparenta.eu`,
      description:
        count === 0
          ? translator._(msg`Bugetul însumat al unui grup de instituții publice: venituri, cheltuieli și instituțiile din grup.`)
          : translator._(
              msg`Bugetul însumat al unui ${plural(count, { one: 'grup de # instituție publică', few: 'grup de # instituții publice', other: 'grup de # de instituții publice' })}: venituri, cheltuieli și instituțiile din grup.`,
            ),
      indexable: false,
    })
    // `buildRouteHead` names no canonical for a page kept out of the index; this one names its own normalised address
    // (owner, 5 Dec), which claims no other page's place.
    return { ...head, links: [...head.links, { rel: 'canonical', href: localizedPageUrl({ siteUrl, path, locale }) }] }
  },
})
