import { renderToString } from 'react-dom/server'
import { Route } from '@/routes/audit-reports'
import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiAuthRequiredError } from '@/lib/api/auth-required'
import { mockMatchMedia } from '@/test/helpers'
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
    // A touch screen's own pickers: the same choices, and a test can change them.
    mockMatchMedia(true)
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
    read.mockResolvedValue({ courtAuditReports: results([report], 43, 2) })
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
    fireEvent.change(screen.getByRole('combobox', { name: 'An' }), { target: { value: 'all' } })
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
    expect(screen.getByText('Niciun raport din listă nu corespunde filtrelor alese.')).toBeInTheDocument()
    expect(screen.getByText(/citit la 8 martie 2025/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Șterge filtrele' }))
    expect(change).toHaveBeenCalledWith({ type: undefined, county: undefined, year: undefined, followUp: undefined, page: undefined })
    expect(screen.queryByTestId('sign-in-to-see-more')).toBeNull()
  })

  it('reads again in the browser by itself after a failed read on the server', async () => {
    const queryClient = new QueryClient()
    const page = (search: Record<string, unknown>, serverFailed: boolean) => (
      <QueryClientProvider client={queryClient}>
        <AuditReportsPage search={auditSearchSchema.parse(search)} locale="ro" serverFailed={serverFailed} onChange={vi.fn()} />
      </QueryClientProvider>
    )
    vi.stubEnv('SSR', true)
    let failed: boolean
    try {
      read.mockRejectedValueOnce(new Error('unavailable'))
      const loader = Route.options.loader
      if (typeof loader !== 'function') throw new Error('Missing loader')
      failed = (await loader({ context: { queryClient }, deps: {} } as never)).failed
    } finally {
      vi.unstubAllEnvs()
    }
    expect(failed).toBe(true)
    visitor.isSignedIn = true
    const container = document.body.appendChild(document.createElement('div'))
    container.innerHTML = renderToString(page({}, failed))
    expect(container).toHaveTextContent('nu se pot citi acum')
    let answer: (value: unknown) => void = () => {}
    read.mockReturnValueOnce(new Promise(resolve => { answer = resolve }))
    const { rerender } = render(page({}, failed), { container, hydrate: true })
    // The browser is reading: no failure is known to it yet.
    expect(await screen.findByText('Se citesc rapoartele…')).toBeInTheDocument()
    expect(screen.queryByText(/nu se pot citi acum/)).toBeNull()
    answer({ courtAuditReports: results([report], 43) })
    expect(await screen.findByText('43 de rapoarte')).toBeInTheDocument()
    expect(read).toHaveBeenCalledTimes(2)
    // The next page is being read: that is no failure, although the server's read had failed.
    read.mockReturnValueOnce(new Promise(() => {}))
    rerender(page({ page: 2 }, failed))
    expect(screen.queryByText(/nu se pot citi acum/)).toBeNull()
    expect(screen.getByText(report.title)).toBeInTheDocument()
  })

  it('keeps the last answer and the notes in place while the next one is read', async () => {
    const queryClient = new QueryClient()
    const page = (search: Record<string, unknown>) => (
      <QueryClientProvider client={queryClient}>
        <AuditReportsPage search={auditSearchSchema.parse(search)} locale="ro" serverFailed={false} onChange={vi.fn()} />
      </QueryClientProvider>
    )
    const { rerender } = render(page({}))
    const count = await screen.findByText('43 de rapoarte')
    expect(count.closest('[aria-busy]')).toHaveAttribute('aria-busy', 'false')
    let answer: (value: unknown) => void = () => {}
    read.mockReturnValueOnce(new Promise(resolve => { answer = resolve }))
    rerender(page({ year: 2024 }))
    expect(screen.getByText(/citit la 8 martie 2025/)).toBeInTheDocument()
    expect(screen.getByText(report.title).closest('[aria-busy]')).toHaveAttribute('aria-busy', 'true')
    answer({ courtAuditReports: results([{ ...report, title: 'Raport din 2024' }], 7) })
    expect(await screen.findByText('7 rapoarte')).toBeInTheDocument()
    expect(screen.getByText('Raport din 2024')).toBeInTheDocument()
    expect(screen.queryByText(report.title)).toBeNull()
  })

  it('names the page that the rows are of, also while the next one is read', async () => {
    visitor.isSignedIn = true
    const queryClient = new QueryClient()
    const page = (search: Record<string, unknown>) => (
      <QueryClientProvider client={queryClient}>
        <AuditReportsPage search={auditSearchSchema.parse(search)} locale="ro" serverFailed={false} onChange={vi.fn()} />
      </QueryClientProvider>
    )
    const { rerender } = render(page({}))
    expect(await screen.findByText(/1–20 din 43/)).toBeInTheDocument()
    let answer: (value: unknown) => void = () => {}
    read.mockReturnValueOnce(new Promise(resolve => { answer = resolve }))
    rerender(page({ page: 2 }))
    expect(screen.getByText(/1–20 din 43/)).toBeInTheDocument()
    answer({ courtAuditReports: results([{ ...report, title: 'Raport de pe pagina 2' }], 43, 2) })
    expect(await screen.findByText(/21–40 din 43/)).toBeInTheDocument()
    // Signed out: the later page's rows go at once.
    visitor.isSignedIn = false
    read.mockReturnValueOnce(new Promise(() => {}))
    queryClient.removeQueries({ queryKey: ['court-audits', { filter: {}, page: 1, pageSize: 20 }] })
    rerender(page({ page: 2 }))
    expect(screen.queryByText('Raport de pe pagina 2')).toBeNull()
  })

  it('says what the list holds, and offers no year after the reading', async () => {
    show()
    expect(await screen.findByText(/Cele mai multe rapoarte din listă sunt din 2023 încoace\./)).toBeInTheDocument()
    const years = screen.getByRole('combobox', { name: 'An' }).querySelectorAll('option')
    expect([years[1]?.textContent, years[years.length - 1]?.textContent]).toEqual(['2025', '2011'])
    expect(screen.queryByText(/nu au județ în catalog/)).toBeNull()
  })

  it('says with a county that some reports have none', async () => {
    show({ county: 'Cluj' })
    expect(await screen.findByText('Unele rapoarte nu au județ în catalog și nu apar când alegi un județ.')).toBeInTheDocument()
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
