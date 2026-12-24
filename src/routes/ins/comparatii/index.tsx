import { createFileRoute } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { getSiteUrl } from '@/config/env'
import { buildRouteHead } from '@/lib/page-head'
import { parseStatisticsComparisonsSearch } from '@/schemas/statistics-search'

export const Route = createFileRoute('/ins/comparatii/')({
  validateSearch: parseStatisticsComparisonsSearch,
  // The page with no comparison chosen is indexed under its own address, in the request's language; a chosen
  // indicator, place or period is crawled, not indexed, and names no canonical (GSC-001 T2).
  head: ({ match }) =>
    buildRouteHead({
      siteUrl: match.context.siteUrl ?? getSiteUrl(),
      path: '/ins/comparatii',
      locale: match.context.locale,
      indexable: Object.values(parseStatisticsComparisonsSearch(match.search)).every((value) => value === undefined),
      title: `${t`Compară teritorii`} · ${t`Statistici INS`} — Transparenta.eu`,
      description: t`Un indicator INS pentru până la șase locuri — localități, județe sau toată țara: cum stau acum, cum s-au schimbat și unde se află printre județe.`,
    }),
})
