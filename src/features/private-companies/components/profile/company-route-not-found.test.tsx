import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@/test/test-utils'
import { useClientDocumentTitle } from '@/hooks/use-client-document-title'
import { CompanyRouteNotFound } from './company-route-not-found'

const routeParams = vi.hoisted(() => ({ current: { cui: 'RO2816464' } as { cui?: string } }))

vi.mock('@tanstack/react-router', () => ({ useParams: () => routeParams.current }))
vi.mock('@/hooks/use-client-document-title', () => ({ useClientDocumentTitle: vi.fn() }))
vi.mock('./company-profile-states', () => ({
  CompanyProfileNotFound: ({ cui }: { readonly cui: string | null }) => <div>No company {cui ?? 'at all'}</div>,
}))

const titles = () => vi.mocked(useClientDocumentTitle).mock.calls.map(([title]) => String(title))

/** /companies/$cui's `notFound()` — a CUI no source knows, or a path that is not a CUI — in the page's own frame. */
describe('CompanyRouteNotFound', () => {
  beforeEach(() => {
    vi.mocked(useClientDocumentTitle).mockClear()
    routeParams.current = { cui: 'RO2816464' }
  })

  it('answers in the page’s frame, naming the CUI only when it is one', () => {
    render(<CompanyRouteNotFound />)
    expect(screen.getByText('No company 2816464')).toBeInTheDocument()
  })

  it('titles the tab as not found, never with the CUI asked (CSEO-032)', () => {
    render(<CompanyRouteNotFound />)
    expect(titles().slice(-1)).toEqual(['Firmă negăsită'])
  })

  it('never repeats a long code from the address: it may be a personal code', () => {
    routeParams.current = { cui: '1234567890123' }
    render(<CompanyRouteNotFound />)
    expect(screen.getByText('No company at all')).toBeInTheDocument()
    expect(titles().length).toBeGreaterThan(0)
    expect(titles().join(' ')).not.toContain('1234567890123')
  })
})
