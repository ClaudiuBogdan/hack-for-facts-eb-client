import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { createTestQueryClient } from '@/test/test-utils'
import { analysisSeedFixture } from '../../fixtures/judicial-fixtures'
import { AnalysisSeedContext, analysisSeedMap, SourceDatesSeedContext } from '../../hooks/use-justice-analysis'
import { DEFAULT_QUESTION, type Question } from '../../lib/analysis-model'
import type { SourceDates } from '../../lib/analysis-notes'
import { caseloadKey, yearsPlan, type AnalysisSeed } from '../../lib/analysis-plans'
import { JusticeAnalysis } from './justice-analysis-page'

/**
 * The analysis page as the server sends it: what the loader read (the
 * recorded answers) is in the HTML, in the order a reader meets it, and a
 * question no case can match answers zero without a read.
 */

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, params, search, ...props }: { readonly children: ReactNode; readonly to: string; readonly params?: Record<string, string>; readonly search?: Record<string, unknown> }) => {
    let href = to
    for (const [key, value] of Object.entries(params ?? {})) href = href.replace(`$${key}`, value)
    const query = search ? `?${new URLSearchParams(Object.entries(search).map(([key, value]) => [key, String(value)])).toString()}` : ''
    return (
      <a href={`${href}${query}`} {...props}>
        {children}
      </a>
    )
  },
  useNavigate: () => vi.fn(),
  useRouter: () => ({ routesById: {}, state: { matches: [] } }),
}))

// The page's reads never land here: what it shows is what the loader seeded.
vi.mock('../../api/judicial-analysis-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/judicial-analysis-api')>()),
  fetchCaseload: vi.fn(() => new Promise(() => undefined)),
  fetchSourceDates: vi.fn(() => new Promise(() => undefined)),
}))
vi.mock('@/lib/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/utils')>()), getUserLocale: () => 'ro' }))

const seeds = analysisSeedMap(analysisSeedFixture())

const DATES: SourceDates = { portal: '2026-12-21T21:36:47.997Z', iccj: '2026-07-24' }

const render = (question: Question, dates: SourceDates | null = DATES, seed: AnalysisSeed = []) =>
  renderToStaticMarkup(
    <QueryClientProvider client={createTestQueryClient()}>
      <AnalysisSeedContext value={new Map([...seeds, ...analysisSeedMap(seed)])}>
        <SourceDatesSeedContext value={dates}>
          <JusticeAnalysis question={question} onChange={() => undefined} />
        </SourceDatesSeedContext>
      </AnalysisSeedContext>
    </QueryClientProvider>,
  )

const text = (html: string) =>
  html
    .replace(/<!-- -->/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')

const inOrder = (page: string, parts: readonly string[]) => {
  let at = -1
  for (const part of parts) {
    const next = page.indexOf(part, at + 1)
    expect(next, part).toBeGreaterThan(at)
    at = next
  }
}

describe('the justice analysis page', () => {
  it('answers the bare question on the server: the levels, the figures, the courts ranked with the year before, the years, the source', () => {
    const html = render(DEFAULT_QUESTION)
    const page = text(html)
    inOrder(page, [
      'Dosarele, pe instanțe',
      'Toate 1.677.596',
      'Judecătorii 1.157.463',
      'Dosare',
      '−3% față de 2024',
      'Instanțe',
      'Top 5 instanțe, din dosare',
      'Civil, din dosare',
      'Dosare 2025',
      '2024',
      'Schimbare',
      'Tribunalul București',
      '86.858',
      '82.720',
      '+5%',
      'Restul',
      'Total',
      '1.677.596',
      'Pe ani',
      'milioane de dosare',
      'Sursa:',
      'portal.just.ro',
    ])
    expect(html).toContain('href="/justice/courts/TribunalulBUCURESTI?an=2025"')
    expect(page).toContain('Primele 100')
  })

  it('dates its figures by what the API holds now, at the head, on the years and at the source', () => {
    const page = text(render({ ...DEFAULT_QUESTION, year: 2026 }))
    inOrder(page, [
      'Date până la 21 decembrie 2026 (Înalta Curte: 24 iulie 2026)',
      '2026 (până în decembrie; ÎCCJ: iulie)',
      'înainte de 2023: preluare parțială; 2026: până în decembrie; ÎCCJ: iulie',
      'date până la 21 decembrie 2026 (arhiva ÎCCJ: 24 iulie 2026)',
    ])
    expect(page).not.toContain('iunie')
  })

  it('names under the years the one still running in the question’s source, of those it draws', () => {
    // The archive stopped in July: 2026 stays its part-year after New Year. For the portal it is over, and 2027 is not drawn.
    const next: SourceDates = { portal: '2027-01-02T20:00:00.000Z', iccj: DATES.iccj }
    const years = (question: Question) => yearsPlan(question).reads.map((read) => ({ key: caseloadKey(read), data: { total: 9, groups: [{ key: '2026', count: 9 }] } }))
    const caption = (question: Question) => /înainte de 2023: preluare parțială(?:; [^<]*)?/u.exec(render(question, next, years(question)).replace(/<!-- -->/g, '').replace(/\s+/g, ' '))?.[0].trim()
    expect(caption({ ...DEFAULT_QUESTION, levels: ['inalta_curte'] })).toBe('înainte de 2023: preluare parțială; 2026: până în iulie')
    expect(caption(DEFAULT_QUESTION)).toBe('înainte de 2023: preluare parțială')
  })

  it('leaves the date out while it is not read, and keeps the answer', () => {
    const page = text(render(DEFAULT_QUESTION, null))
    expect(page).toContain('Toate 1.677.596')
    expect(page).toContain('înainte de 2023: preluare parțială')
    expect(page).not.toMatch(/[Dd]ate până la|până în/u)
  })

  it('asks of a partial year: the long years band reads the year above its scroller (JC26-UI-01)', () => {
    // The year's warning opens in the caveats popover; analysis-notes.test.ts covers its text.
    const html = render({ ...DEFAULT_QUESTION, year: 2007 })
    const at = html.indexOf('data-testid="justice-years-readout"')
    expect(at).toBeGreaterThan(-1)
    const readout = text(html.slice(at, html.indexOf('</p>', at)))
    expect(readout).toContain('2007')
    expect(readout).toContain('2.252')
    expect(readout).toContain('preluare parțială')
    // The long band scrolls instead of squeezing 71 years into the frame.
    expect(html).toContain('overflow-x-auto')
  })

  it('splits a matter by stage, with the rest of its total as „Alte etape"', () => {
    const page = text(render({ ...DEFAULT_QUESTION, matters: ['contenciosadministrativsifiscal'], dupa: 'etape' }))
    inOrder(page, ['Dosarele de contencios administrativ și fiscal, pe etape', 'Fond', 'Apel', 'Recurs', 'Total'])
    expect(page).not.toContain('Restul')
  })

  it('answers a question no case can match with zero, without a read, and asks for no query twice', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    try {
      const page = text(render({ ...DEFAULT_QUESTION, counties: ['CJ'], courts: ['TribunalulTIMIS'], dupa: 'etape' }))
      expect(page).toContain('Niciun dosar pentru această întrebare.')
      expect(page).toContain('Toate 0')
      expect(warn.mock.calls.flat().join(' ')).not.toMatch(/Duplicate/u)
    } finally {
      warn.mockRestore()
    }
  })

  it('shows the ÎCCJ’s row among the levels with its count, never a change on the year before', () => {
    const html = render({ ...DEFAULT_QUESTION, dupa: 'niveluri' })
    const row = text(html.slice(html.indexOf('Înalta Curte</span>', html.indexOf('<tbody'))).split('</tr>')[0] ?? '')
    expect(row).toMatch(/3\.641 523 —/u)
  })

  it('keeps the parts it has not read as placeholders, never as zero', () => {
    const page = text(render({ ...DEFAULT_QUESTION, matters: ['faliment'] }))
    expect(page).toContain('Dosarele de faliment, pe instanțe')
    expect(page).not.toMatch(/Toate 0|Niciun dosar/u)
  })

  it('offers the rate per 1,000 residents only for counties, in the residents’ year', () => {
    expect(text(render({ ...DEFAULT_QUESTION, dupa: 'judete' }))).toContain('La 1.000 de locuitori')
    expect(text(render({ ...DEFAULT_QUESTION, dupa: 'judete', year: 2024 }))).not.toContain('La 1.000 de locuitori')
  })
})
