import { createFileRoute } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { insPageMeta } from '@/features/statistics/lib/ins-head'
import { localizedPageUrl } from '@/lib/page-head'
import { readRequestOrigin } from '@/lib/ssr/page-response'
import { parseStatisticsComparisonsSearch } from '@/schemas/statistics-search'

export const Route = createFileRoute('/ins/comparatii/')({
  validateSearch: parseStatisticsComparisonsSearch,
  // The request's origin, so the browser's head re-run names the same canonical as the server's.
  loader: async () => ({ siteUrl: await Promise.resolve().then(() => readRequestOrigin()).catch(() => undefined) }),
  // The page with no comparison chosen is indexed under its own address, in the request's language; a chosen
  // indicator, place or period is crawled, not indexed, and names no canonical (GSC-001 T2).
  head: ({ loaderData, match }) => {
    const meta = insPageMeta({
      title: `${t`Compară teritorii`} · ${t`Statistici INS`} — Transparenta.eu`,
      description: t`Un indicator INS pentru până la șase locuri — localități, județe sau toată țara: cum stau acum, cum s-au schimbat și unde se află printre județe.`,
    })
    const chosen = Object.values(parseStatisticsComparisonsSearch(match.search)).some((value) => value !== undefined)
    if (chosen) return { meta: [...meta, { name: 'robots', content: 'noindex,follow' }] }
    if (!loaderData?.siteUrl) return { meta }
    const href = localizedPageUrl({ siteUrl: loaderData.siteUrl, path: '/ins/comparatii', locale: match.context.locale })
    return { meta, links: [{ rel: 'canonical', href }] }
  },
})
