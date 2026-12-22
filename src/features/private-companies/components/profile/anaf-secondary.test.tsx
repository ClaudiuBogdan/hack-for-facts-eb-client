import { fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { fetchAnafPage, mapAnafPage } from '../../api/anaf-secondary'
import { AnafSecondaryBand } from './anaf-secondary'

vi.mock('@tanstack/react-router', async (original) => ({
  ...(await original<typeof import('@tanstack/react-router')>()),
  Link: ({ children, params }: { readonly children: ReactNode; readonly params: { readonly cui: string } }) => <a href={`/companies/${params.cui}`}>{children}</a>,
  useNavigate: () => vi.fn(),
}))
vi.mock('../../api/anaf-secondary', async (original) => ({
  ...(await original<typeof import('../../api/anaf-secondary')>()),
  fetchAnafPage: vi.fn(),
}))

const cui = '900000018'
const large = { effectiveDate: '2024-07-01', taxpayerClass: 'LARGE' }
const medium = { effectiveDate: '2023-01-01', taxpayerClass: 'MEDIUM' }
const page = (start: number, editions = [large]) => mapAnafPage({
  companyAnafSecondaryLinks: {
    availableEditions: editions, selectedEditions: editions, asSecondary: [],
    asCentral: {
      visibleObservationCount: 45, pageInfo: { hasNextPage: true, endCursor: `after-${start}` },
      edges: Array.from({ length: 20 }, (_, i) => ({ node: {
        parentCui: cui, branchCui: String(900001000 + start + i), edition: large, pdf: { sourceUrl: 'https://static.anaf.ro/list.pdf', page: 4 },
      } })),
    },
  },
}, { cui })
const show = (first: ReturnType<typeof page>) => render(
  <QueryClientProvider client={new QueryClient()}><AnafSecondaryBand cui={cui} evidence={{ page: first, historical: false }} /></QueryClientProvider>,
)

describe('ANAF branch list', () => {
  beforeEach(() => vi.mocked(fetchAnafPage).mockReset())

  it('keeps the keyboard on the button while a page loads and after it', async () => {
    let resolve!: (value: ReturnType<typeof page>) => void
    vi.mocked(fetchAnafPage).mockReturnValueOnce(new Promise((done) => { resolve = done }))
    show(page(0))
    const next = screen.getByRole('button', { name: 'Pagina următoare' })
    next.focus()
    fireEvent.click(next)
    expect(next).toHaveFocus()
    expect(next).toBeEnabled()
    fireEvent.click(next)
    expect(fetchAnafPage).toHaveBeenCalledTimes(1)
    resolve(page(20))
    expect(await screen.findByText('21–40 din 45')).toBeInTheDocument()
    expect(next).toHaveFocus()
  })

  it('starts the list again after a later page fails', async () => {
    vi.mocked(fetchAnafPage).mockRejectedValueOnce(new Error('stale cursor'))
    show(page(0))
    fireEvent.click(screen.getByRole('button', { name: 'Pagina următoare' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Verifică din nou listele ANAF' }))
    expect(await screen.findByText('1–20 din 45')).toBeInTheDocument()
  })

  it('keeps one list of codes and names the PDF page of each when they differ', () => {
    const first = page(0)
    const branches = first.branches.map((link, i) => ({ ...link, pdf: { ...link.pdf, page: 300 - (i % 7) } }))
    show({ ...first, branches })
    expect(screen.getAllByRole('list')).toHaveLength(1)
    expect(screen.getAllByRole('listitem').map((item) => item.querySelector('a')?.textContent)).toEqual(branches.map((link) => link.branchCui))
    const links = screen.getAllByRole('link', { name: /^PDF, pagina/u })
    expect(links).toHaveLength(20)
    expect(links[1]).toHaveAttribute('href', 'https://static.anaf.ro/list.pdf#page=299')
  })

  it('names every list behind a count over two dates', () => {
    show(page(0, [large, medium]))
    const status = screen.getByText('Înregistrările 1–20 din 45, din listele:').parentElement
    expect(status).toHaveTextContent(/1 (iulie|July) 2024 · Contribuabili mari/u)
    expect(status).toHaveTextContent(/1 (ianuarie|January) 2023 · Contribuabili mijlocii/u)
  })
})
