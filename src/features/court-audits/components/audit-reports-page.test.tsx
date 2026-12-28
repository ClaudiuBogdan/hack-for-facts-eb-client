import { renderToString } from 'react-dom/server'
import { Route } from '@/routes/audit-reports'
import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiAuthRequiredError } from '@/lib/api/auth-required'
import { auditCounties, auditSearchSchema } from '../search'
import { report, results } from '../test/fixtures'
import { AuditReportsPage } from './audit-reports-page'

const read = vi.hoisted(() => vi.fn())
const visitor = vi.hoisted(() => ({ isEnabled: true, isLoaded: true, isSignedIn: false, user: { id: 'exemplu' } }))
vi.mock('@/lib/graphql/graphql-client', () => ({ graphqlQuery: read }))
vi.mock('@/lib/auth', () => ({
  authKey: 'example',
  useOptionalAuth: () => visitor,
  AuthSignInButton: ({ children }: { readonly children: ReactNode }) => children,
}))
vi.mock('@/lib/ssr/loader-blocking', () => ({ shouldBlockLoaderForSsr: () => true }))
vi.mock('@tanstack/react-router', async importOriginal => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  Link: ({ to, params, search, children }: {
    readonly to: string
    readonly params: { readonly cui: string }
    readonly search: { readonly view: string }
    readonly children: ReactNode
  }) => <a href={`${to.replace('$cui', params.cui)}?view=${search.view}`}>{children}</a>,
}))

function show(input: Record<string, unknown> = {}) {
  const change = vi.fn()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AuditReportsPage search={auditSearchSchema.parse(input)} onChange={change} locale="ro" serverFailed={false} />
    </QueryClientProvider>,
  )
  return change
}

describe('national audit reports', () => {
  beforeEach(() => {
    read.mockReset().mockResolvedValue({ courtAuditReports: results([report], 43) })
    visitor.isSignedIn = false
  })

  it('renders the public first page from the loader, even at a later address', async () => {
    vi.stubEnv('SSR', true)
    try {
      visitor.isSignedIn = true
      const search = { page: 2, year: 2024, followUp: true }
      const queryClient = new QueryClient()
      const deps = Route.options.loaderDeps?.({ search } as never)
      const loader = Route.options.loader
      if (typeof loader !== 'function') throw new Error('Missing loader')
      const loaded = await loader({ context: { queryClient }, deps } as never)
      const html = renderToString(
        <QueryClientProvider client={queryClient}>
          <AuditReportsPage search={search} locale="ro" serverFailed={loaded.failed} onChange={vi.fn()} />
        </QueryClientProvider>,
      )
      expect(html).toContain(report.title)
      expect(html).toContain('8 martie 2025')
      expect(read).toHaveBeenCalledOnce()
      expect(read).toHaveBeenCalledWith(expect.any(String), {
        filter: { year: { eq: 2024 }, followUp: { eq: true } }, page: 1, pageSize: 20,
      }, expect.objectContaining({ auth: 'none' }))
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('sends exact catalogue filters, including false, on a signed-in later page', async () => {
    visitor.isSignedIn = true
    const county = auditCounties().find(({ label }) => label.includes(' '))!
    const change = show({ year: '2024', county: county.value, type: 'compliance', followUp: 'false', page: '2' })
    expect(await screen.findByText('43 de rapoarte')).toBeInTheDocument()
    expect(read).toHaveBeenCalledWith(expect.stringContaining('CourtAuditReportsFilter'), {
      page: 2, pageSize: 20,
      filter: { year: { eq: 2024 }, county: { eq: county.label.replace(' ', '-') }, auditType: { eq: 'compliance' }, followUp: { eq: false } },
    }, expect.objectContaining({ auth: 'gated' }))
    expect(screen.getByRole('link', { name: report.auditedBody! })).toHaveAttribute('href', '/entities/1000000?view=audit-reports')
    fireEvent.click(screen.getByRole('button', { name: 'Pagina următoare' }))
    expect(change).toHaveBeenCalledWith({ page: 3 })
    fireEvent.change(screen.getByRole('combobox', { name: 'Etapă' }), { target: { value: 'true' } })
    expect(change).toHaveBeenLastCalledWith({ followUp: true, page: undefined })
    fireEvent.change(screen.getByRole('combobox', { name: 'An' }), { target: { value: '' } })
    expect(change).toHaveBeenLastCalledWith({ year: undefined, page: undefined })
  })

  it('keeps an anonymous direct link on page one and offers sign-in', async () => {
    show({ page: 3 })
    expect(await screen.findByTestId('sign-in-to-see-more')).toBeInTheDocument()
    expect(read).toHaveBeenCalledOnce()
    expect(read).toHaveBeenCalledWith(expect.any(String), { filter: {}, page: 1, pageSize: 20 }, expect.objectContaining({ auth: 'none' }))
    expect(screen.queryByRole('navigation')).toBeNull()
  })

  it('returns to public results and offers renewal when a later page is refused', async () => {
    visitor.isSignedIn = true
    read.mockRejectedValueOnce(new ApiAuthRequiredError())
    show({ page: 2 })
    expect(await screen.findByText(/Autentifică-te din nou/)).toBeInTheDocument()
    expect(screen.getByText(report.title)).toBeInTheDocument()
    expect(read.mock.calls.map(call => call[1].page)).toEqual([2, 1])
  })

  it('clears an empty selection and keeps the catalogue date visible', async () => {
    read.mockResolvedValue({ courtAuditReports: results([]) })
    const change = show({ type: 'performance' })
    expect(await screen.findByText('0 rapoarte')).toBeInTheDocument()
    expect(screen.getByText(/citit la 8 martie 2025/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Șterge filtrele' }))
    expect(change).toHaveBeenCalledWith({ type: undefined, county: undefined, year: undefined, followUp: undefined, page: undefined })
    expect(screen.queryByTestId('sign-in-to-see-more')).toBeNull()
  })

  it('offers retry on failure without claiming zero', async () => {
    read.mockRejectedValueOnce(new Error('unavailable'))
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Încearcă din nou' }))
    expect(screen.queryByText('0 rapoarte')).toBeNull()
    expect(await screen.findByText('43 de rapoarte')).toBeInTheDocument()
  })

  it('treats a null catalogue date as unavailable', async () => {
    read.mockResolvedValue({ courtAuditReports: { ...results([]), catalogueReadOn: null } })
    show()
    expect(await screen.findByText(/nu se pot citi acum/)).toBeInTheDocument()
    expect(screen.queryByText('0 rapoarte')).toBeNull()
  })

  it('links the CUI when it is the only identifier and numbers repeated attachments', async () => {
    const first = report.sourceUrl + '/ex-a'
    const second = report.sourceUrl + '/ex-b'
    read.mockResolvedValue({ courtAuditReports: results([{
      ...report, auditedBody: null, documents: [{ role: 'annex', url: first }, { role: 'annex', url: second }],
    }]) })
    show()
    expect(await screen.findByRole('link', { name: 'CUI 1000000' })).toHaveAttribute('href', '/entities/1000000?view=audit-reports')
    expect(screen.getByRole('link', { name: /Anexă 1/ })).toHaveAttribute('href', first)
    expect(screen.getByRole('link', { name: /Anexă 2/ })).toHaveAttribute('href', second)
  })

  it('keeps unsafe addresses as text and displays the Court’s unlinked label', async () => {
    read.mockResolvedValue({ courtAuditReports: results([{
      ...report, entityCui: null, sourceUrl: 'https://example.org/', documents: [{ role: 'annex', url: 'http://example.org' }],
    }]) })
    show()
    expect(await screen.findByText(report.title)).toBeInTheDocument()
    expect(screen.getByText(report.auditedBody!)).toBeInTheDocument()
    expect(screen.getByText('Anexă')).toBeInTheDocument()
    expect(screen.queryByRole('link')).toBeNull()
  })
})
