import { createFileRoute, notFound, redirect } from '@tanstack/react-router'
import { registryNumberFromPath, registryNumberToPath } from '@/features/ngos/lib/ngo-address'
import { buildNgoProfileHead } from '@/features/ngos/organization/head'
import { createLogger } from '@/lib/logger'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'
import { markRecordUnread } from '@/lib/ssr/page-response'
import { parseNgoProfileSearch } from '@/schemas/ngos'

const logger = createLogger('ngo-registry-profile-route')

/**
 * `/ngos/registry/$number` — the profile of an organisation by its registry
 * number (`1471-A-2012` for `1471/A/2012`, `docs/design/ngos/design.md`,
 * „Profiles without a CUI"): one address per organisation, so one the
 * platform admits a CUI for answers with a 301 to `/ngos/$cui`; one without
 * is drawn here and indexed. A number the registry gives to several
 * organisations lists them, unindexed, for the reader to choose; one the
 * current export does not hold is not found. On the server a read that failed,
 * or is past the deadline of a company's page, is a 503 the browser reads
 * again (`markRecordUnread`).
 */
export const Route = createFileRoute('/ngos/registry/$number')({
  validateSearch: parseNgoProfileSearch,
  loaderDeps: ({ search }) => ({ search }),
  loader: async ({ params, deps, abortController }) => {
    const registryNumber = registryNumberFromPath(params.number)
    if (!registryNumber) throw notFound()
    // The registry read and its schemas load with the loader, not in every page's code.
    const [{ fetchNgoRegistryProfile }, { createEntityPageSsrDeadline, settleWithinDeadline }] = await Promise.all([
      import('@/features/ngos/organization/api'),
      import('@/features/entities/page-core/bootstrap/entity-page-ssr-deadline'),
    ])
    const outcome = await settleWithinDeadline(fetchNgoRegistryProfile(registryNumber, { signal: abortController.signal }), createEntityPageSsrDeadline()).catch((error: Error) => {
      // In the browser there is nothing left to read it again: the error page offers to.
      if (!shouldBlockLoaderForSsr()) throw error
      logger.error('NGO registry profile loader failed', {}, error)
      return { status: 'unavailable' } as const
    })
    if (outcome.status !== 'resolved') return markRecordUnread()
    const read = outcome.value
    if (!read) throw notFound()
    if (read.status === 'resolved' && read.organization.cui) {
      throw redirect({ to: '/ngos/$cui', params: { cui: read.organization.cui }, search: deps.search, replace: true, statusCode: 301 })
    }
    // One address per organisation: `3117%2FA%2F2026` or a padded number answers with the registry's own writing.
    const canonical = read.status === 'resolved' ? registryNumberToPath(read.organization.registryNumber) : null
    if (canonical !== null && canonical !== params.number) {
      throw redirect({ to: '/ngos/registry/$number', params: { number: canonical }, search: deps.search, replace: true, statusCode: 301 })
    }
    return { registryNumber, read }
  },
  head: ({ loaderData, match }) => {
    if (!loaderData || 'recordUnread' in loaderData) return {}
    if (loaderData.read.status === 'resolved') return buildNgoProfileHead({ organization: loaderData.read.organization, statements: [] }, match.context.locale, match.context.siteUrl)
    // A choice between organisations is no page of its own for a search engine.
    return { meta: [{ title: `${loaderData.registryNumber} — Transparenta.eu` }, { name: 'robots', content: 'noindex,follow' }] }
  },
})
