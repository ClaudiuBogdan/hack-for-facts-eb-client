import type { ReactNode } from 'react'
import { fireEvent, render, screen, waitFor, within } from '@/test/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LegislationAnalyticsPage } from './legislation-analytics-page'

// a Romanian page: its numbers as Romanian writes them (the test Lingui's own locale is "en")
vi.mock('@/lib/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/utils')>()), getUserLocale: () => 'ro' }))

const navigateMock = vi.fn()
let search: Record<string, unknown> = {}

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, ...props }: { readonly children: ReactNode; readonly to: string }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
  useNavigate: () => navigateMock,
  useSearch: () => search,
}))

vi.mock('../hooks/use-legislation', () => ({
  // counts the server would give: the analysis page must show none of them
  useLegislationStatusCounts: vi.fn(() => ({ data: { total: 227_202, inVigoare: 196_121, abrogat: 22_767 }, isError: false })),
  useLegislationFreshness: vi.fn(() => ({ data: undefined, isError: false })),
}))

/**
 * The analysis page over the mock lane, which serves real answers of the server's usecase over a local copy of
 * the insights layer (the fixture's header): the question as the headline, the figures computed from the counts,
 * the Felul ranking with the reading sentence, the addresses of lenses it does not show, and the acts as a tab.
 */
describe('LegislationAnalyticsPage', () => {
  beforeEach(() => {
    navigateMock.mockReset()
    search = {}
  })

  it('opens on its own head, with no section tabs, the way back to Legislație and the question as the title', () => {
    render(<LegislationAnalyticsPage />)
    expect(screen.queryByRole('navigation', { name: 'Paginile legislației' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveAccessibleName('Actele publicate, după ce fac')
    expect(screen.getByRole('link', { name: 'Legislație' })).toHaveAttribute('href', '/legislation')
  })

  it('answers the question with counts and computed shares', async () => {
    render(<LegislationAnalyticsPage />)
    const rules = screen.getByTestId('analysis-figure-rules')
    // 72.995 rule-making acts of 227.202: 32,1%; the uncertain and unplaced remainders of the same answer
    await waitFor(() => expect(rules).toHaveTextContent('32,1%'))
    expect(rules).toHaveTextContent('stabilesc reguli (încadrate ferm)')
    expect(rules).toHaveTextContent('8,2% încadrare nesigură · 2,8% neîncadrate')
    expect(screen.getByTestId('analysis-figure-acts')).toHaveTextContent('227.202')
    expect(await screen.findByText(/Citite independent 385 de acte: 94%/)).toBeInTheDocument()
  })

  it('reads an address of a lens the layer does not serve (Temă, Domeniu) as the default tab, with no „în curând"', async () => {
    search = { vedere: 'tema' }
    render(<LegislationAnalyticsPage />)
    expect(await screen.findByRole('button', { name: 'stabilesc reguli' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Ce fac', selected: true })).toBeInTheDocument()
    expect(screen.queryByText(/curând/)).not.toBeInTheDocument()
  })

  it('opens the acts tab from its address, with no ranking under it', async () => {
    search = { vedere: 'acte', ordine: 'citari' }
    render(<LegislationAnalyticsPage />)
    expect(await screen.findByRole('tab', { name: 'Actele', selected: true })).toBeInTheDocument()
    expect(screen.getByRole('tabpanel', { name: 'Actele' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'stabilesc reguli' })).not.toBeInTheDocument()
  })

  it('lists the acts of the selection, naming a weak placement as uncertain', async () => {
    search = { vedere: 'acte' }
    render(<LegislationAnalyticsPage />)
    const acts = await screen.findByRole('tabpanel', { name: 'Actele' })
    // HG nr. 1359/2001 is a weak placement in the fixture: uncertain, with the rules' guess under it
    const link = await within(acts).findByRole('link', { name: 'HG nr. 1359/2001' })
    const row = link.closest('tr')
    expect(row).not.toBeNull()
    expect(within(row as HTMLElement).getByText('încadrare nesigură')).toBeInTheDocument()
    expect(within(row as HTMLElement).getByText('probabil: reguli noi')).toBeInTheDocument()
  })

  it('reads the family and the issuer as two phrases, each removed on its own', async () => {
    search = { familie: 'guvern', emitent: 'Guvernul' }
    render(<LegislationAnalyticsPage />)
    const headline = screen.getByRole('heading', { level: 1 })
    expect(headline).toHaveAccessibleName('Actele de la Guvern, de la Guvernul, după ce fac')
    // a phrase's controls come with the head (before it, the phrase is only said)
    fireEvent.click(await within(headline).findByRole('button', { name: 'Scoate „de la Guvernul”' }))
    const call = navigateMock.mock.calls[0]?.[0] as { search: (p: Record<string, unknown>) => Record<string, unknown> }
    // the issuer goes, the family stays
    expect(call.search({ familie: 'guvern', emitent: 'Guvernul' })).toEqual({ familie: 'guvern' })
  })

  it('shows no in-force or repealed counts, even when the status read answers', async () => {
    render(<LegislationAnalyticsPage />)
    await waitFor(() => expect(screen.getByTestId('analysis-figure-acts')).toHaveTextContent('227.202'))
    expect(screen.queryByText(/196\.121/)).not.toBeInTheDocument()
    expect(screen.queryByText(/22\.767/)).not.toBeInTheDocument()
    expect(screen.queryByText('în vigoare')).not.toBeInTheDocument()
  })

  it('says under mock mode that the figures are a fixture', async () => {
    render(<LegislationAnalyticsPage />)
    expect(await screen.findByText('Date demonstrative (mock)')).toBeInTheDocument()
  })

  it('writes a picked Felul group into the address, opening its kinds', async () => {
    render(<LegislationAnalyticsPage />)
    const row = await screen.findByRole('button', { name: 'stabilesc reguli' })
    fireEvent.click(row)
    expect(navigateMock).toHaveBeenCalled()
    const call = navigateMock.mock.calls[0]?.[0] as { search: (p: Record<string, unknown>) => Record<string, unknown> }
    expect(call.search({})).toEqual({ felul: 'rule-making', fin: '1' })
  })
})
