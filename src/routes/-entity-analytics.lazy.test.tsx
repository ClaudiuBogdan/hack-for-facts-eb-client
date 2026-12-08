import type { ComponentType, ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient, fireEvent, render, screen, waitFor } from '@/test/test-utils'
import { ApiAuthRequiredError } from '@/lib/api/auth-required'
import type { EntityAnalyticsDataPoint } from '@/schemas/entity-analytics'

/**
 * `/entity-analytics`'s table under the paging rule (owner, 1 December 2026):
 * the first page is everyone's; a later page the address asks for, and the
 * whole list as a file, are a signed-in visitor's.
 */

const SIGNED_IN = { isEnabled: true, isLoaded: true, isSignedIn: true, user: { id: 'user-1' }, signOut: async () => {} }
const PENDING = { isEnabled: true, isLoaded: false, isSignedIn: false, user: null, signOut: async () => {} }
const ANONYMOUS = { isEnabled: true, isLoaded: true, isSignedIn: false, user: null, signOut: async () => {} }
const auth = vi.hoisted(() => ({ value: null as unknown }))
const route = vi.hoisted(() => ({ search: {} as Record<string, unknown> }))
const api = vi.hoisted(() => ({ refuse: (() => false) as (offset: number) => boolean, offsets: [] as number[], refuseExport: false, exports: 0, exportRows: null as EntityAnalyticsDataPoint[] | null }))

vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useOptionalAuth: () => auth.value,
  // The module's own button reads the provider these tests do not mount.
  AuthSignInButton: ({ children }: { readonly children?: ReactNode }) => <>{children}</>,
}))

vi.mock('@tanstack/react-router', () => ({
  createLazyFileRoute: () => (options: Record<string, unknown>) => options,
  getRouteApi: () => ({ useRouteContext: () => ({ entityAnalyticsPreferences: { currency: 'RON', inflationAdjusted: false } }) }),
  useNavigate: () => vi.fn(),
  useSearch: () => route.search,
}))

// The page's other parts, which these tests do not look at.
vi.mock('@/components/filters/EntityAnalyticsFilter', () => ({ EntityAnalyticsFilter: () => null }))
vi.mock('@/components/ui/FloatingQuickNav', () => ({ FloatingQuickNav: () => null }))
vi.mock('@/components/entity-analytics/EntityAnalyticsLayout', () => ({ EntityAnalyticsLayout: ({ children }: { readonly children: ReactNode }) => <>{children}</> }))
vi.mock('@/components/entity-analytics/EntityAnalyticsTable', () => ({
  EntityAnalyticsTable: ({ data, rowNumberStart }: { readonly data: readonly EntityAnalyticsDataPoint[]; readonly rowNumberStart: number }) => (
    <ol start={rowNumberStart + 1}>
      {data.map((row) => (
        <li key={row.entity_cui}>{row.entity_name}</li>
      ))}
    </ol>
  ),
}))

function row(cui: string): EntityAnalyticsDataPoint {
  return {
    entity_cui: cui,
    entity_name: `Instituția ${cui}`,
    entity_type: null,
    county_code: null,
    county_name: null,
    population: null,
    amount: 1,
    total_amount: 1,
    per_capita_amount: null,
  } as unknown as EntityAnalyticsDataPoint
}

vi.mock('@/lib/api/entity-analytics', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/entity-analytics')>()),
  fetchEntityAnalytics: vi.fn(async ({ offset = 0, limit }: { readonly offset?: number; readonly limit?: number }) => {
    // The file's batches (500 rows each), apart from the table's pages.
    if (limit === 500) {
      api.exports += 1
      if (api.refuseExport) throw new ApiAuthRequiredError()
      if (api.exportRows) return { nodes: api.exportRows, pageInfo: { totalCount: 300, hasNextPage: false, hasPreviousPage: false } }
      return { nodes: [], pageInfo: { totalCount: 300, hasNextPage: true, hasPreviousPage: false } }
    }
    api.offsets.push(offset)
    if (api.refuse(offset)) throw new ApiAuthRequiredError()
    return { nodes: [row(`r${offset}`)], pageInfo: { totalCount: 300, hasNextPage: true, hasPreviousPage: offset > 0 } }
  }),
}))

const { Route } = await import('./entity-analytics.lazy')
const EntityAnalyticsPage = (Route as unknown as { readonly component: ComponentType }).component

function renderPage(search: Record<string, unknown>) {
  route.search = search
  return render(<EntityAnalyticsPage />, { queryClient: createTestQueryClient() })
}

const signInButtons = () => screen.queryAllByRole('button', { name: /Autentifică-te/u })

beforeEach(() => {
  auth.value = SIGNED_IN
  api.refuse = () => false
  api.offsets = []
  api.refuseExport = false
  api.exports = 0
  api.exportRows = null
})

describe('/entity-analytics past the first page', () => {
  it('shows an anonymous visitor the first page, though the address asks for the third, and the sign-in control in place of the pages and the file', async () => {
    auth.value = ANONYMOUS
    renderPage({ page: 3 })
    expect(await screen.findByText('Instituția r0')).toBeInTheDocument()
    expect(api.offsets).toEqual([0])
    expect(signInButtons().map((button) => button.textContent)).toEqual(['Autentifică-te pentru a vedea mai mult', 'Autentifică-te pentru a vedea mai mult'])
    expect(screen.queryByRole('button', { name: 'Export CSV' })).not.toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Paginare' })).not.toBeInTheDocument()
  })

  it('reads the page asked for a signed-in visitor, with the pages and the file as before', async () => {
    renderPage({ page: 3 })
    expect(await screen.findByText('Instituția r50')).toBeInTheDocument()
    expect(api.offsets).toEqual([50])
    expect(screen.getByRole('navigation', { name: 'Paginare' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeEnabled()
    expect(signInButtons()).toEqual([])
  })

  it('shows the first page, never the error, when the API refuses the page asked to a session it no longer accepts', async () => {
    api.refuse = (offset) => offset > 0
    renderPage({ page: 3 })
    expect(await screen.findByText('Instituția r0')).toBeInTheDocument()
    await waitFor(() => expect(signInButtons().map((button) => button.textContent)).toContain('Autentifică-te din nou pentru a vedea mai mult'))
    expect(screen.queryByText('Error loading analytics')).not.toBeInTheDocument()
    // Refused once, never retried.
    expect(api.offsets.filter((offset) => offset === 50)).toHaveLength(1)
  })

  it('holds the later page, the pages and the file while the visitor is not known yet', async () => {
    auth.value = PENDING
    renderPage({ page: 3 })
    expect(await screen.findByText('Instituția r0')).toBeInTheDocument()
    expect(api.offsets).toEqual([0])
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Pagina următoare' })).toBeDisabled()
    expect(signInButtons()).toEqual([])
  })

  it('turns a refused file into the renewal, never retried', async () => {
    api.refuseExport = true
    renderPage({})
    await screen.findByText('Instituția r0')
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }))
    expect(await screen.findByRole('button', { name: 'Autentifică-te din nou pentru a vedea mai mult' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Export CSV' })).not.toBeInTheDocument()
    expect(api.exports).toBe(1)
    const { fetchEntityAnalytics } = await import('@/lib/api/entity-analytics')
    expect(fetchEntityAnalytics).toHaveBeenCalledWith(expect.objectContaining({ limit: 500, offset: 0, forExport: true }))
  })
})

describe('/entity-analytics file', () => {
  it('guards the text cells against spreadsheet formulas and writes the numbers as they are', async () => {
    const formulas = ['=1+1', '+1+1', '-1+1', '@SUM(A1)', '\t=1+1', '\r=1+1']
    // The whole list (300 rows, as the table counts), its first rows named as a formula would be.
    api.exportRows = Array.from({ length: 300 }, (_, index) => ({
      ...row(`e${index}`),
      entity_name: formulas[index] ?? `Comuna Exemplu ${index}`,
      total_amount: index === 0 ? -1234.56 : 1234.56,
      per_capita_amount: index === 0 ? -0.5 : 0.5,
    }))
    const files: Blob[] = []
    const { createObjectURL, revokeObjectURL } = URL
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, writable: true, value: (blob: Blob) => (files.push(blob), 'blob:entity-analytics') })
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, writable: true, value: () => undefined })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    try {
      renderPage({})
      await screen.findByText('Instituția r0')
      fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }))
      await waitFor(() => expect(files).toHaveLength(1))
      const lines = (await files[0].text()).split('\n')
      expect(lines).toHaveLength(301)
      expect(lines[1].startsWith(`"e0","'=1+1","","","","","-1234.56","-0.5",`)).toBe(true)
      formulas.forEach((name, index) => expect(lines[index + 1].startsWith(`"e${index}","'${name}",`)).toBe(true))
      expect(lines[7]).toBe('"e6","Comuna Exemplu 6","","","","","1234.56","0.5",""')
    } finally {
      click.mockRestore()
      Object.defineProperty(URL, 'createObjectURL', { configurable: true, writable: true, value: createObjectURL })
      Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, writable: true, value: revokeObjectURL })
    }
  })
})
