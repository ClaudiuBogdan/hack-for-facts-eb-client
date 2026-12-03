import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useWebMcpTools } from '@/lib/webmcp/use-webmcp-tools'
import { planRecords, type Records } from '../api/procurement-analytics-api'
import type { Answer } from '../hooks/use-procurement-analytics'
import { POPULATIONS, type AnalyticsSearch, type Query, type RecordsView } from '../lib/analytics-model'
import { siteSearchOf } from '../lib/legacy-links'
import { buildProcurementAnalyticsTools, type RecordsPageRead } from './procurement-analytics-webmcp-tools'
import { addressLangNow, hrefNow, siteUrlNow, useToolLocale } from './use-procurement-agent-tools'

/**
 * The records' first page as the page's cache holds it under the list's own key: what the list renders, never a read
 * of its own. A failed read is a failure even with older rows kept (the page then shows its error, not the rows).
 */
export function readRecordsPage(queryClient: QueryClient, key: readonly unknown[]): RecordsPageRead {
  const state = queryClient.getQueryState<Records>(key)
  if (!state) return { status: 'pending' }
  if (state.status === 'error') return { status: 'error' }
  if (state.data === undefined) return { status: 'pending' }
  return { status: 'ready', data: state.data, fetching: state.fetchStatus === 'fetching' }
}

/**
 * The analytics page's tools (`select_procurement_records`, `get_procurement_records`), registered while the page is
 * mounted (browser only, where `document.modelContext` exists).
 */
export function useProcurementAnalyticsAgentTools({
  query,
  strings,
  view,
  answer,
}: {
  readonly query: Query
  readonly strings: AnalyticsSearch
  readonly view: RecordsView
  readonly answer: Pick<Answer, 'cutoff' | 'cutoffFailed' | 'period'>
}): void {
  const locale = useToolLocale()
  const queryClient = useQueryClient()
  const navigate = useNavigate({ from: '/procurement/analytics' })
  // The first page's key as the list plans it (same scope, build and order): read only from the cache.
  const firstPageKey = planRecords(query, answer.cutoff, view.sort, 1).key
  useWebMcpTools(
    buildProcurementAnalyticsTools({
      siteUrl: siteUrlNow(),
      locale,
      addressLang: addressLangNow(),
      readHref: hrefNow,
      strings,
      query,
      view,
      period: answer.period,
      dataThrough: answer.cutoff?.[POPULATIONS[query.tip].cutoff] ?? null,
      contractFloor: answer.cutoff?.contractFloor ?? null,
      cutoffFailed: answer.cutoffFailed,
      readFirstPage: () => readRecordsPage(queryClient, firstPageKey),
      // As the page's own controls move: pushed, in place, the site's keys (`lang`) kept.
      navigate: async (next) => {
        await navigate({ search: (previous) => ({ ...siteSearchOf(previous), ...next }), resetScroll: false })
        return hrefNow()
      },
    }),
  )
}
