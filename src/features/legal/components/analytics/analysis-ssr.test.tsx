import type { ReactNode } from 'react'
import { renderToString } from 'react-dom/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import type { LegalAnalyticsArgs, LegalAnalyticsView } from '@/schemas/legal-analytics'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, ...props }: { readonly children: ReactNode; readonly to: string }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
  useSearch: () => ({}),
}))

// the page's language, as `getUserLocale` reads it on the server
const { page } = vi.hoisted(() => ({ page: { locale: 'ro' } }))
vi.mock('@/lib/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/utils')>()), getUserLocale: () => page.locale }))

const fetchMock = vi.fn((_view: LegalAnalyticsView, _args: LegalAnalyticsArgs) => new Promise<never>(() => {}))

vi.mock('../../api/legal-analytics-api', async () => {
  const live = await vi.importActual<typeof import('../../api/legal-analytics-api.live')>('../../api/legal-analytics-api.live')
  return {
    LegalAnalyticsError: live.LegalAnalyticsError,
    LEGAL_ANALYTICS_UNAVAILABLE: live.LEGAL_ANALYTICS_UNAVAILABLE,
    isLegalAnalyticsMock: () => false,
    fetchLegalAnalytics: fetchMock,
  }
})

const { fetchLegalAnalyticsMock } = await import('../../api/legal-analytics-api.mock')
const { legalAnalyticsQueryOptions } = await import('../../hooks/use-legislation-analytics')
const question = await import('../../lib/analytics-question')
const { LegislationAnalysis } = await import('./legislation-analysis')

/** A query client holding what the route loader reads on the server for a question (`routes/legislation/analytics.tsx`). */
async function seededAsTheLoader(search: Record<string, unknown>): Promise<QueryClient> {
  const client = new QueryClient()
  const q = question.readQuestion(search)
  const chart = question.chartRead(q)
  const reads: (readonly [LegalAnalyticsView, LegalAnalyticsArgs])[] = [['head', {}], ['summary', question.filterArgs(q)], ...(chart ? [chart] : []), question.yearsRead(q)]
  for (const [view, args] of reads) client.setQueryData(legalAnalyticsQueryOptions(view, args).queryKey, await fetchLegalAnalyticsMock(view, args))
  return client
}

describe('the analysis page on the server', () => {
  it('renders the headline, the four figures, the ranked rows and the years from the reads the loader seeded, with no loading state', async () => {
    const client = await seededAsTheLoader({})
    const html = renderToString(
      <QueryClientProvider client={client}>
        <TooltipProvider>
          <LegislationAnalysis />
        </TooltipProvider>
      </QueryClientProvider>,
    )
    // the headline
    expect(html).toContain('Actele publicate, după ce fac')
    // the four figures: the acts, the fullest year, the rules share, the versions share
    expect(html).toContain('227.202')
    expect(html).toContain('anul cu cele mai multe')
    expect(html).toContain('32,1%')
    expect(html).toContain('7,3%')
    // the ranked rows of the Felul tab
    expect(html).toContain('stabilesc reguli')
    expect(html).toContain('acte individuale')
    // the years band's bars
    expect(html).toContain('Actele selecției pe ani')
    expect(html).toMatch(/2020: [\d.]+ (de )?acte/u)
    // the layer's date and its corpus's year, incomplete: from the seeded head alone
    expect(html).toMatch(/Strat calculat pe [^<]+2026/u)
    expect(html).toMatch(/2026: an incomplet \(strat calculat pe [^)]+\)\./u)
    const bars = html.split('<li').filter((item) => item.includes('aria-pressed'))
    expect(bars[bars.length - 1]).toContain('outline-dashed')
    expect(bars[bars.length - 1]).toContain('2026: an incomplet')
    expect(html).not.toContain('animate-pulse')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('writes the figures in the page\'s language', async () => {
    page.locale = 'en'
    try {
      const client = await seededAsTheLoader({})
      const html = renderToString(
        <QueryClientProvider client={client}>
          <TooltipProvider>
            <LegislationAnalysis />
          </TooltipProvider>
        </QueryClientProvider>,
      )
      expect(html).toContain('227,202')
      expect(html).toContain('32.1%')
      expect(html).not.toContain('227.202')
    } finally {
      page.locale = 'ro'
    }
  })
})
