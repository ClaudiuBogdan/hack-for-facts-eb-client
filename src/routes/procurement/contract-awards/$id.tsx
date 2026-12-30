import { createFileRoute, notFound, redirect } from '@tanstack/react-router'
import { msg } from '@lingui/core/macro'
import { getSiteUrl } from '@/config/env'
import { createNoStoreHeaders } from '@/lib/http-cache'
import { translatorFor } from '@/lib/i18n'
import { buildRouteHead, describeTitled } from '@/lib/page-head'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'
import { markRecordUnread, type RecordUnread } from '@/lib/ssr/page-response'
import type { ProcurementContractAwardInitialData } from '@/features/procurement/components/contract-award/procurement-contract-award-page'
import type { ContractAwardRead } from '@/features/procurement/api/procurement-contract-award-api'
import { DA_ROUTE_CACHE } from '@/features/procurement/lib/disclosure-cache'
import { procurementContractAwardKeys } from '@/features/procurement/lib/contract-award-keys'
import { formatEntityDisplayName } from '@/features/entities/lib/entity-display-name'
import { authorityNameOf } from '@/features/procurement/lib/contract-award-identity'
import { buildContractAwardDocumentTitle } from '@/features/procurement/lib/procurement-page-titles'

/**
 * One contract award served from procurement v3 (PROC-KB0Z step 1). Read on
 * the server and seeded into the page's query; on a client-side navigation
 * the loader starts the read and returns at once.
 *
 * - An earlier build's id the API resolves: a 302 to the current id on the
 *   server (the id can move again with a later build), a replaced URL in the
 *   browser.
 * - No such award: a 404.
 * - An award from before the API's floor: the page says it is not published yet.
 * - The API's switch off: the page says it is not available now. A 503, as a failed or late read is: nothing names
 *   the award (`markRecordUnread`).
 *
 * Every render is no-store: the API marks every contract-award answer so.
 */
// The layout's cache headers merge key by key: a CDN directive of its own would outlive this one.
const NO_STORE = { ...createNoStoreHeaders(), 'CDN-Cache-Control': 'no-store' }

/** The buyer as its own page writes it: the register spells names in capitals. */
const readerCase = (name: string) => (name === name.toLocaleUpperCase('ro-RO') ? formatEntityDisplayName(name, 'ro') : name)

export const Route = createFileRoute('/procurement/contract-awards/$id')({
  ssr: true,
  // Its winners' codes are kept by no router cache once the page is left.
  ...DA_ROUTE_CACHE,
  loader: async ({ context, params }): Promise<ProcurementContractAwardInitialData & RecordUnread> => {
    // In the browser nothing is read ahead (a hover preloads the route): an award read before its page shows it would be
    // kept unshown, and a winner withdrawn meanwhile could still be shown. The page reads it when it mounts.
    if (!shouldBlockLoaderForSsr()) return { id: params.id }
    const { readContractAwardForSsr } = await import('@/features/procurement/api/procurement-contract-award-ssr')
    // Read under the direct acquisitions' publication, which a winner's naming follows: a tab that has seen a newer one
    // since does not seed from this render (`isSeedCurrent`), and reads the award afresh.
    const { seededUnder } = await import('@/features/procurement/api/procurement-da-release-status')
    const read = await seededUnder(() => readContractAwardForSsr(params.id))
    if (read.read?.kind === 'missing') throw notFound()
    if (read.read?.kind === 'found' && read.read.award.recordId !== params.id) {
      // The redirect leaves before the route's headers apply: it carries its own no-store (the id can move with a later build).
      // The language alone goes along: nothing else on the address belongs to the current id's page.
      const search = context.locale === 'en' ? { lang: 'en' as const } : undefined
      throw redirect({ to: '/procurement/contract-awards/$id', params: { id: read.read.award.recordId }, search, replace: true, statusCode: 302, headers: NO_STORE })
    }
    return read.read ? read : { ...read, ...(await markRecordUnread()) }
  },
  headers: () => NO_STORE,
  head: ({ params, loaderData, match }) => {
    if (loaderData?.recordUnread) return {}
    const translator = translatorFor(match.context.locale, match.pathname)
    const read = loaderData?.read ?? match.context.queryClient.getQueryData<ContractAwardRead>(procurementContractAwardKeys.award(params.id))
    const award = read?.kind === 'found' ? read.award : null
    const authority = authorityNameOf(award)
    const buyer = award?.buyer
    const title = buildContractAwardDocumentTitle(translator, { title: award?.title, authorityName: authority, awardDay: award?.awardDay })
    const description = award?.title
      ? describeTitled(
          award.title,
          (what) => (authority ? translator._(msg`${what}: contractul atribuit de ${authority}, din SEAP — cui, cu cât și când.`) : translator._(msg`${what}: un contract atribuit, din SEAP — cui, cu cât și când.`)),
          (what) => (authority ? translator._(msg`${what}: contractul atribuit de ${authority}, din SEAP.`) : translator._(msg`${what}: un contract atribuit, din SEAP.`)),
        )
      : translator._(msg`Un contract de achiziție publică atribuit, din SEAP: ce s-a atribuit, cui, cu cât și când.`)
    return buildRouteHead({
      siteUrl: match.context.siteUrl ?? getSiteUrl(),
      path: `/procurement/contract-awards/${encodeURIComponent(params.id)}`,
      locale: match.context.locale,
      title,
      description,
      // An award not shown (not published yet, or still read by the browser) is no page for a search engine.
      indexable: award !== null,
      breadcrumb: {
        above: [
          { name: translator._(msg`Achiziții publice`), path: '/procurement' },
          ...(authority && buyer?.kind === 'company' && buyer.code ? [{ name: readerCase(authority), path: `/procurement/institutions/${buyer.code}` }] : []),
        ],
        name: award?.title ?? translator._(msg`Contract atribuit`),
      },
    })
  },
})
