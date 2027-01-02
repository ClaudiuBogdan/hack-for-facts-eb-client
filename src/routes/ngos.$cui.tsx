import { createFileRoute, notFound, rootRouteId } from '@tanstack/react-router'
import { normalizeNgoCui } from '@/features/ngos/lib/normalize-ngo-cui'
import type { NgoStatementsRead } from '@/features/ngos/organization/api'
import { buildNgoProfileHead } from '@/features/ngos/organization/head'
import { isAbortError } from '@/lib/graphql/graphql-client'
import { createLogger } from '@/lib/logger'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'
import { markRecordUnread } from '@/lib/ssr/page-response'
import { parseNgoProfileSearch } from '@/schemas/ngos'

const logger = createLogger('ngo-profile-route')

/**
 * `/ngos/$cui` reads `ngoOrganizationProfile` in two requests at once: the
 * profile with the registry's purpose (null → not found; a failure in the
 * browser → the error page) and the statements (a failure keeps the page, which says so
 * and offers to read them again). On the server both share the deadline of a
 * company's page: a late or failed profile is a 503 the browser reads again
 * (`markRecordUnread`), late statements are failed ones.
 */
export const Route = createFileRoute('/ngos/$cui')({
  validateSearch: parseNgoProfileSearch,
  loader: async ({ params, abortController }) => {
    const cui = normalizeNgoCui(params.cui)
    // No CUI at all (`/ngos/services`, a word): the site's own not-found page, not a profile's.
    if (!cui || !/^[1-9][0-9]{1,9}$/.test(cui)) throw notFound({ routeId: rootRouteId })
    const signal = abortController.signal
    // The profile's reads and their schemas load with the loader, not in every page's code.
    const [{ fetchNgoOrganization, fetchNgoStatements }, { createEntityPageSsrDeadline, settleWithinDeadline }] = await Promise.all([
      import('@/features/ngos/organization/api'),
      import('@/features/entities/page-core/bootstrap/entity-page-ssr-deadline'),
    ])
    const deadline = createEntityPageSsrDeadline()
    const [organization, statements] = await Promise.all([
      settleWithinDeadline(fetchNgoOrganization(cui, { signal }), deadline).catch((error: Error) => {
        // In the browser there is nothing left to read it again: the error page offers to.
        if (!shouldBlockLoaderForSsr()) throw error
        logger.error('NGO profile loader failed', {}, error)
        return { status: 'unavailable' } as const
      }),
      settleWithinDeadline(
        fetchNgoStatements(cui, { signal }).then(
          (read): NgoStatementsRead => ({ status: 'ready', statements: read }),
          (error: unknown): NgoStatementsRead => {
            if (isAbortError(error)) throw error
            return { status: 'failed' }
          },
        ),
        deadline,
      ),
    ])
    if (organization.status !== 'resolved') return markRecordUnread()
    if (organization.value === null) throw notFound()
    return { organization: organization.value, statementsRead: statements.status === 'resolved' ? statements.value : ({ status: 'failed' } satisfies NgoStatementsRead) }
  },
  head: ({ loaderData, match }) =>
    loaderData && !('recordUnread' in loaderData)
      ? buildNgoProfileHead(
          {
            organization: loaderData.organization,
            statements: loaderData.statementsRead.status === 'ready' ? loaderData.statementsRead.statements : [],
          },
          match.context.locale,
          match.context.siteUrl,
        )
      : {},
})
