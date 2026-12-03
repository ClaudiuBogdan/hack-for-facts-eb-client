import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@/test/test-utils'
import { defaultMapFilters } from '@/schemas/map-filters'
import { FloatingQuickNav } from './FloatingQuickNav'

const { navigate } = vi.hoisted(() => ({ navigate: vi.fn() }))
vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...await importOriginal<typeof import('@tanstack/react-router')>(),
  useNavigate: () => navigate,
}))
vi.mock('@/hooks/filters/useFilterLabels', () => ({
  useUatLabel: () => new Map(),
  useEntityLabel: () => new Map(),
}))
vi.mock('@/lib/auth', () => ({ useAuth: () => ({ isSignedIn: false }) }))
vi.mock('@/features/landing/components/search/global-search-dialog', () => ({
  GlobalSearchDialog: ({ open }: { readonly open: boolean }) => (open ? <div data-testid="global-search-dialog" /> : null),
}))

describe('entity table navigation preserves selected institutions', () => {
  beforeEach(() => navigate.mockClear())

  it.each([
    { is_territorial_executive: true },
    { is_uat: true },
    { is_uat: false },
    { county_codes: ['CJ'] },
    { entity_types: ['admin_county_council'] },
  ])('keeps filter %j in both map geometries', (selection) => {
    for (const mapViewType of ['UAT', 'County'] as const) {
      const filter = { ...defaultMapFilters, is_territorial_executive: undefined, ...selection }
      const { unmount } = render(<FloatingQuickNav mapViewType={mapViewType} tableActive filterInput={filter} />)
      fireEvent.click(screen.getByRole('button', { name: 'Go to Entity Table' }))
      expect(navigate).toHaveBeenLastCalledWith({
        to: '/public-institutions',
        search: {
          view: 'table', sortOrder: 'desc', page: 1, pageSize: 25,
          filter: { ...filter, currency: undefined, inflation_adjusted: undefined },
        },
      })
      unmount()
    }
  })
})

describe('the site-wide search shortcut', () => {
  afterEach(() => vi.restoreAllMocks())

  it('opens on Ctrl+K off a Mac', async () => {
    render(<FloatingQuickNav mapViewType="UAT" filterInput={defaultMapFilters} />)
    fireEvent.keyDown(document.body, { key: 'k', code: 'KeyK', ctrlKey: true })
    expect(await screen.findByTestId('global-search-dialog')).toBeInTheDocument()
  })

  it('opens on ⌘K on a Mac', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36')
    render(<FloatingQuickNav mapViewType="UAT" filterInput={defaultMapFilters} />)
    fireEvent.keyDown(document.body, { key: 'k', code: 'KeyK', metaKey: true })
    expect(await screen.findByTestId('global-search-dialog')).toBeInTheDocument()
  })
})
