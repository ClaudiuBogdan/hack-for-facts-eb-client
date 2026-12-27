import { msg } from '@lingui/core/macro'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { getSiteUrl } from '@/config/env'
import { createPublicPageCacheHeaders } from '@/lib/http-cache'
import { translatorFor } from '@/lib/i18n'
import { buildRouteHead } from '@/lib/page-head'

/** The explorer's own choices: a link carrying one asks for the explorer (a county, a locality, a classification), not for the national budget. */
const EXPLORER_KEYS = ['view', 'primary', 'depth', 'transferFilter', 'search', 'filter', 'treemapPrimary', 'treemapPath'] as const

/**
 * Where a bare `/budget-explorer` goes now: the national budget's own page,
 * `/national-budget`. The explorer was the site's „Buget național" until the
 * citizens' page replaced it (October 2026); a link that names only a year
 * (`?year=2024`) reads that year there (`an`), and the old revenue switch
 * (`accountCategory`) is dropped. The site's own keys (`lang`) go along. A
 * link with any explorer choice stays here: the statistics pages, the
 * learning modules and the AI route guide link the explorer with filters.
 * Null: stay.
 */
export function nationalBudgetRedirectSearch(search: Record<string, unknown>): Record<string, unknown> | null {
  if (EXPLORER_KEYS.some((key) => search[key] !== undefined)) return null
  const { year, accountCategory: _accountCategory, ...rest } = search
  const an = Number(year)
  return Number.isInteger(an) && an >= 2006 && an <= 2100 ? { ...rest, an } : rest
}

export const Route = createFileRoute('/budget-explorer')({
  beforeLoad: ({ search }) => {
    const next = nationalBudgetRedirectSearch(search as Record<string, unknown>)
    if (next) throw redirect({ to: '/national-budget', search: next as never, replace: true, statusCode: 301 })
  },
  headers: () =>
    createPublicPageCacheHeaders({
      sharedMaxAgeSeconds: 3600,
      staleWhileRevalidateSeconds: 86400,
    }),
  // Every address that stays here is a filtered view of a tool: kept out of search (GSC-001 T16).
  head: ({ match }) => {
    const { locale } = match.context
    const t = translatorFor(locale, '/budget-explorer')
    return buildRouteHead({
      siteUrl: match.context.siteUrl ?? getSiteUrl(),
      path: '/budget-explorer',
      locale,
      indexable: false,
      title: `${t._(msg`Exploratorul bugetului național`)} — Transparenta.eu`,
      description: t._(msg`Veniturile și cheltuielile publice pe sectoare bugetare, după clasificația funcțională sau economică, pentru perioada aleasă.`),
    })
  },
})
