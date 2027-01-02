import { renderToString } from 'react-dom/server'
import { Route } from '@/routes/audit-reports'
import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiAuthRequiredError } from '@/lib/api/auth-required'
import { mockMatchMedia } from '@/test/helpers'
import { auditSearchSchema } from '../search'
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
    readonly params?: { readonly cui: string }
    readonly search: { readonly view?: string }
    readonly children: ReactNode
  }) => <a href={params ? `${to.replace('$cui', params.cui)}?view=${search.view}` : to}>{children}</a>,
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
    mockMatchMedia(false)
  })

  it('renders the public first page from the loader, even at a later address', async () => {
    vi.stubEnv('SSR', true)
    try {
      visitor.isSignedIn = true
      const search = { page: 2, year: 2024, kind: 'follow-up', q: 'exemplu' } as const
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
      expect(html).toContain('Comuna Exemplu')
      expect(html).toContain('8 martie 2025')
      expect(read).toHaveBeenCalledOnce()
      expect(read).toHaveBeenCalledWith(expect.any(String), {
        filter: { q: { contains: 'exemplu' }, year: { eq: 2024 }, followUp: { eq: true } }, page: 1, pageSize: 20,
      }, expect.objectContaining({ auth: 'none' }))
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('asks for exactly what the address says, on a signed-in later page', async () => {
    visitor.isSignedIn = true
    read.mockResolvedValue({ courtAuditReports: results([report], 43, 2) })
    const change = show({ q: 'primăria', year: '2024', county: 'Caras-Severin', kind: 'compliance', page: '2' })
    expect(await screen.findByText('43 de rapoarte')).toBeInTheDocument()
    expect(read).toHaveBeenCalledWith(expect.stringContaining('CourtAuditReportsFilter'), {
      page: 2, pageSize: 20,
      filter: { q: { contains: 'primăria' }, year: { eq: 2024 }, county: { eq: 'Caras-Severin' }, auditType: { eq: 'compliance' }, followUp: { eq: false } },
    }, expect.objectContaining({ auth: 'gated' }))
    fireEvent.click(screen.getByRole('button', { name: 'Pagina următoare' }))
    expect(change).toHaveBeenCalledWith({ page: 3 })
    // The button goes off while the page is read: the keyboard's place is the list's summary, not lost.
    expect(screen.getByText('43 de rapoarte').closest('p')).toHaveFocus()
  })

  it('shows each filter in force on its own control, and takes it off there', async () => {
    const change = show({ q: 'primăria', year: 2024, county: 'Caras-Severin', kind: 'financial' })
    expect(await screen.findByRole('button', { name: /^Audit financiar/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Județul: Caraș-Severin' })).toBeInTheDocument()
    const off = (name: string) => {
      fireEvent.click(screen.getByRole('button', { name }))
      return change.mock.lastCall?.[0]
    }
    expect(off('Scoate filtrul „2024”')).toEqual({ year: undefined, page: undefined })
    expect(off('Scoate filtrul „Caraș-Severin”')).toEqual({ county: undefined, page: undefined })
    expect(off('Șterge căutarea')).toEqual({ q: undefined, page: undefined })
    fireEvent.click(screen.getByRole('button', { name: /^Toate rapoartele/ }))
    expect(change).toHaveBeenLastCalledWith({ kind: undefined, page: undefined })
    fireEvent.click(await screen.findByRole('button', { name: 'Șterge filtrele' }))
    expect(change).toHaveBeenLastCalledWith({ q: undefined, kind: undefined, county: undefined, year: undefined, page: undefined })
  })

  it('offers the years up to the reading and finds a county without its accents', async () => {
    const change = show()
    await screen.findByText('43 de rapoarte')
    fireEvent.click(screen.getByRole('button', { name: 'Anul raportului: Orice an' }))
    const years = screen.getAllByRole('button', { name: /^20\d\d$/ }).map(button => button.textContent)
    expect([years[0], years[years.length - 1], years.length]).toEqual(['2025', '2011', 15])
    fireEvent.click(screen.getByRole('button', { name: '2023' }))
    expect(change).toHaveBeenLastCalledWith({ year: 2023, page: undefined })
    fireEvent.click(screen.getByRole('button', { name: 'Județul: Toată țara' }))
    fireEvent.change(screen.getByPlaceholderText('Caută un județ'), { target: { value: 'timis' } })
    fireEvent.click(await screen.findByRole('option', { name: 'Timiș' }))
    expect(change).toHaveBeenLastCalledWith({ county: 'Timis', page: undefined })
  })

  it('searches for what is typed, from two letters on', async () => {
    const change = show()
    await screen.findByText('43 de rapoarte')
    fireEvent.change(screen.getByRole('searchbox', { name: 'Caută o instituție' }), { target: { value: ' Primăria Exemplu ' } })
    await vi.waitFor(() => expect(change).toHaveBeenCalledWith({ q: 'Primăria Exemplu', page: undefined }))
    read.mockClear()
    show({ q: 'ș' })
    await vi.waitFor(() => expect(read).toHaveBeenCalledWith(expect.any(String), { filter: {}, page: 1, pageSize: 20 }, expect.anything()))
  })

  it('asks nothing for a key of the address that is not its own', async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AuditReportsPage search={{ year: 2024, entityCui: '1000000' } as never} onChange={vi.fn()} locale="ro" serverFailed={false} />
      </QueryClientProvider>,
    )
    await screen.findByText('43 de rapoarte')
    expect(read).toHaveBeenCalledExactlyOnceWith(expect.any(String), { filter: { year: { eq: 2024 } }, page: 1, pageSize: 20 }, expect.anything())
  })

  it('does not search after all for words typed just before the filters are cleared', async () => {
    const change = show({ county: 'Cluj' })
    await screen.findByText('43 de rapoarte')
    const field = () => screen.getByRole('searchbox', { name: 'Caută o instituție' })
    expect(field()).toHaveAttribute('maxlength', '100')
    fireEvent.change(field(), { target: { value: 'Exemplu' } })
    fireEvent.click(screen.getByRole('button', { name: 'Șterge filtrele' }))
    expect(field()).toHaveValue('')
    await new Promise(resolve => setTimeout(resolve, 400))
    expect(change).toHaveBeenCalledOnce()
  })

  it('shows a kind that has no report only while it is the filter', async () => {
    show()
    await screen.findByText('43 de rapoarte')
    const kinds = () => screen.getByRole('group', { name: 'Felul raportului' }).querySelectorAll('button').length
    expect(kinds()).toBe(4)
    cleanup()
    show({ kind: 'performance' })
    await screen.findByText('43 de rapoarte')
    expect(kinds()).toBe(5)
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
    expect(screen.getByText('Comuna Exemplu')).toBeInTheDocument()
    expect(read.mock.calls.map(call => call[1].page)).toEqual([2, 1])
  })

  it('says when nothing is found what that does not mean, and clears the filters', async () => {
    read.mockResolvedValue({ courtAuditReports: results([]) })
    const change = show({ kind: 'compliance' })
    expect(await screen.findByText('Niciun raport')).toBeInTheDocument()
    expect(screen.getByText(/Lipsa unui raport nu înseamnă că instituția nu a fost auditată\. Nu toate rapoartele/)).toBeInTheDocument()
    expect(screen.getByText(/citit la 8 martie 2025/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Șterge filtrele' }))
    expect(change).toHaveBeenCalledOnce()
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
    expect(screen.getByText('Comuna Exemplu')).toBeInTheDocument()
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
    const kinds = screen.getByRole('group', { name: 'Felul raportului' }).parentElement
    expect(kinds).toHaveAttribute('aria-busy', 'false')
    expect(count.closest('[aria-busy]')).toHaveAttribute('aria-busy', 'false')
    let answer: (value: unknown) => void = () => {}
    read.mockReturnValueOnce(new Promise(resolve => { answer = resolve }))
    rerender(page({ year: 2024 }))
    expect(screen.getByText(/citit la 8 martie 2025/)).toBeInTheDocument()
    expect(screen.getByText('Comuna Exemplu').closest('[aria-busy]')).toHaveAttribute('aria-busy', 'true')
    expect(kinds).toHaveAttribute('aria-busy', 'true')
    answer({ courtAuditReports: results([{ ...report, entityName: 'ORAS ALTUL', auditedBody: 'UATO Altul' }], 7) })
    expect(await screen.findByText('7 rapoarte')).toBeInTheDocument()
    expect(screen.getByText('Oras Altul')).toBeInTheDocument()
    expect(screen.queryByText('Comuna Exemplu')).toBeNull()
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
    answer({ courtAuditReports: results([{ ...report, entityName: 'ORAS ALTUL' }], 43, 2) })
    expect(await screen.findByText(/21–40 din 43/)).toBeInTheDocument()
    // Signed out: the later page's rows go at once.
    visitor.isSignedIn = false
    read.mockReturnValueOnce(new Promise(() => {}))
    queryClient.removeQueries({ queryKey: ['court-audits', { filter: {}, page: 1, pageSize: 20 }] })
    rerender(page({ page: 2 }))
    expect(screen.queryByText('Oras Altul')).toBeNull()
  })

  it('says behind its mark what the list holds', async () => {
    show()
    fireEvent.click(await screen.findByRole('button', { name: /Catalog citit la 8 martie 2025.*Despre această listă/ }))
    expect(await screen.findByText(/^Nu toate rapoartele din catalogul online/)).toBeInTheDocument()
    expect(screen.getByText('Lipsa unui raport nu înseamnă că instituția nu a fost auditată.')).toBeInTheDocument()
    expect(
      screen.getByText('Legătura dintre raport și instituție o facem noi, după nume și județ; unde se poate, o verificăm cu codul fiscal din document.')
    ).toBeInTheDocument()
    expect(screen.getByText('Cele mai multe rapoarte din listă sunt din 2023 încoace.')).toBeInTheDocument()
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
    expect(screen.queryByText('Niciun raport')).toBeNull()
    expect(await screen.findByText('43 de rapoarte')).toBeInTheDocument()
  })

  it('treats a null catalogue date as unavailable', async () => {
    read.mockResolvedValue({ courtAuditReports: { ...results([]), catalogueReadOn: null } })
    show()
    expect(await screen.findByText(/nu se pot citi acum/)).toBeInTheDocument()
    expect(screen.queryByText('Niciun raport')).toBeNull()
  })

  it('names the institution once, with the way to its reports, and links every file on the Court’s site', async () => {
    const documents = [{ role: 'main_report', url: `${report.sourceUrl}/a.pdf` }, { role: 'follow_up', url: `${report.sourceUrl}/b.pdf` }] as const
    read.mockResolvedValue({ courtAuditReports: results([{ ...report, documents: [...documents] }]) })
    show()
    expect(await screen.findByRole('link', { name: 'Comuna Exemplu' })).toHaveAttribute('href', '/entities/1000000?view=audit-reports')
    expect(screen.getByText('Caraș-Severin')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /^Raport ?PDF/ })).toHaveAttribute('href', documents[0].url)
    expect(screen.getByRole('link', { name: /^Verificare ?PDF/ })).toHaveAttribute('href', documents[1].url)
    expect(screen.getByRole('link', { name: /^Pagina raportului la Curtea de Conturi/ })).toHaveAttribute('href', report.sourceUrl)
  })

  it('links nothing outside the Court’s site, and shows a body without an institution as the Court prints it', async () => {
    read.mockResolvedValue({ courtAuditReports: results([{
      ...report, entityCui: null, entityName: null, auditedBody: 'UATC EXEMPLU', sourceUrl: 'https://example.org/', documents: [{ role: 'annex', url: 'http://example.org' }],
    }]) })
    show()
    expect((await screen.findByText('UATC EXEMPLU')).closest('a')).toBeNull()
    expect(screen.getAllByRole('link').map(link => link.textContent)).toEqual(['Instituții publice'])
  })
})
