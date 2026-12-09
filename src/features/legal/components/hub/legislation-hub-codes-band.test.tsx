import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient } from '@tanstack/react-query'
import { createTestQueryClient, render, screen, waitFor, within } from '@/test/test-utils'
import userEvent from '@testing-library/user-event'

vi.mock('@tanstack/react-router', () => ({
  // Honours `to` and fills its `$actId`, so a changed destination fails the tests.
  Link: ({ children, to, params, className }: { readonly children: ReactNode; readonly to: string; readonly params?: Record<string, string>; readonly className?: string }) => (
    <a href={to.replace('$actId', params?.actId ?? '')} className={className}>
      {children}
    </a>
  ),
}))
vi.mock('../../api/legal-hub-codes-api', () => ({ fetchHubCodesTexts: vi.fn() }))

import { fetchHubCodesTexts } from '../../api/legal-hub-codes-api'
import type { ServedText } from '../../lib/legal-hub-codes'
import { CodesBand } from './legislation-hub-codes-band'

const textsMock = vi.mocked(fetchHubCodesTexts)

/** The dev API's state on 29 November 2026: ten with a dated canonical text, six without. */
const SERVED: ReadonlyMap<string, ServedText | null> = new Map([
  ['185829', { canonicalDocumentId: null, newerNotAvailable: 1, versionDate: null }],
  ['33629', { canonicalDocumentId: null, newerNotAvailable: 0, versionDate: null }],
  ['6753', { canonicalDocumentId: null, newerNotAvailable: 71, versionDate: null }],
  ['66150', { canonicalDocumentId: 'f238982', newerNotAvailable: 0, versionDate: '2026-05-08' }],
  ['32323', { canonicalDocumentId: null, newerNotAvailable: 70, versionDate: null }],
  ['99147', { canonicalDocumentId: 'f247059', newerNotAvailable: 0, versionDate: '2026-03-30' }],
  ['25405', { canonicalDocumentId: null, newerNotAvailable: 39, versionDate: null }],
  ['25374', { canonicalDocumentId: 'f227973', newerNotAvailable: 0, versionDate: '2026-05-24' }],
  ['65111', { canonicalDocumentId: 'f238545', newerNotAvailable: 0, versionDate: '2026-05-08' }],
  ['207202', { canonicalDocumentId: 'f265364', newerNotAvailable: 0, versionDate: '2025-12-18' }],
  ['157642', { canonicalDocumentId: 'f256290', newerNotAvailable: 0, versionDate: '2025-12-24' }],
  ['56661', { canonicalDocumentId: 'f236216', newerNotAvailable: 0, versionDate: '2025-12-18' }],
  ['179881', { canonicalDocumentId: null, newerNotAvailable: 83, versionDate: null }],
  ['140146', { canonicalDocumentId: 'f254406', newerNotAvailable: 0, versionDate: '2026-04-20' }],
  ['140148', { canonicalDocumentId: 'f254421', newerNotAvailable: 0, versionDate: '2026-04-20' }],
  ['195373', { canonicalDocumentId: 'f262669', newerNotAvailable: 0, versionDate: '2025-07-10' }],
])

beforeEach(() => {
  textsMock.mockReset()
  textsMock.mockResolvedValue(SERVED)
})

const list = () => screen.getByTestId('legal-hub-codes')

/** The codes band (owner, 29 November 2026: all 16, the most relevant first, the rest behind „Arată toate"). */
describe('the hub codes band', () => {
  it('shows the six first and counts the acts with a text among all 16', async () => {
    render(<CodesBand />, { queryClient: createTestQueryClient() })
    await screen.findByText(/din 16/)
    expect(within(list()).getAllByRole('listitem')).toHaveLength(6)
    expect(screen.getByText('10')).toBeInTheDocument()
    expect(within(list()).getByText('Constituția României')).toBeInTheDocument()
    expect(within(list()).queryByText('Codul vamal')).not.toBeInTheDocument()
  })

  it('links a name only when its dated text is here, to its act page (root, 29 November 2026)', async () => {
    render(<CodesBand />, { queryClient: createTestQueryClient() })
    await screen.findByText(/din 16/)
    const hrefs = within(list())
      .getAllByRole('link')
      .map((link) => link.getAttribute('href'))
    expect(hrefs).toEqual(['/legislation/acts/66150', '/legislation/acts/99147'])
    expect(within(list()).getByText('Codul civil').closest('a')).toBeNull()
    expect(within(list()).getAllByText('Textul la zi nu e încă aici')).toHaveLength(4)
  })

  it('dates each text instead of calling it current (owner, 29 November 2026)', async () => {
    render(<CodesBand />, { queryClient: createTestQueryClient() })
    await screen.findByText(/din 16/)
    // The test runtime formats dates in English: the fiscal code's form of 8 May 2026.
    expect(list().textContent).toContain('Codul fiscalLegea nr. 227/2015Text din May 8, 2026')
    expect(screen.getByText(/din 16/).closest('p')?.textContent).toMatch(/^Legătura duce la text pentru 10 din 16, fiecare cu data formei lui\./)
    expect(document.body.textContent).not.toMatch(/la zi[,;]/)
  })

  it('says the count for a single linked act too', async () => {
    textsMock.mockReset()
    textsMock.mockResolvedValue(new Map([...SERVED].map(([id, served]) => [id, id === '66150' ? served : { canonicalDocumentId: null, newerNotAvailable: 0, versionDate: null }])))
    render(<CodesBand />, { queryClient: createTestQueryClient() })
    await screen.findByText(/din 16/)
    expect(screen.getByText(/din 16/).closest('p')?.textContent).toMatch(/^Legătura duce la text pentru 1 din 16, fiecare cu data formei lui\./)
  })

  it('links nothing before the read answers', () => {
    textsMock.mockReset()
    textsMock.mockReturnValue(new Promise(() => {}))
    render(<CodesBand />, { queryClient: createTestQueryClient() })
    expect(within(list()).getAllByRole('listitem')).toHaveLength(6)
    expect(within(list()).queryAllByRole('link')).toHaveLength(0)
  })

  it('opens all 16 in place and folds them back, the toggle naming the list', async () => {
    const user = userEvent.setup()
    render(<CodesBand />, { queryClient: createTestQueryClient() })
    await screen.findByText(/din 16/)
    const toggle = screen.getByRole('button', { name: 'Arată toate cele 16' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(document.getElementById(toggle.getAttribute('aria-controls') ?? '')).toBe(list())
    await user.click(toggle)
    expect(within(list()).getAllByRole('listitem')).toHaveLength(16)
    expect(within(list()).getAllByRole('link')).toHaveLength(10)
    expect(screen.getByRole('button', { name: 'Arată mai puține' })).toHaveAttribute('aria-expanded', 'true')
    await user.click(screen.getByRole('button', { name: 'Arată mai puține' }))
    expect(within(list()).getAllByRole('listitem')).toHaveLength(6)
  })

  it('hides the state marks from assistive technology, the state being in words', async () => {
    render(<CodesBand />, { queryClient: createTestQueryClient() })
    await screen.findByText(/din 16/)
    const marks = list().querySelectorAll('.rounded-full')
    expect(marks.length).toBe(6)
    for (const mark of marks) expect(mark).toHaveAttribute('aria-hidden', 'true')
  })

  it('keeps the names but links none and claims nothing when the read fails', async () => {
    textsMock.mockReset()
    textsMock.mockRejectedValue(new Error('down'))
    render(<CodesBand />, { queryClient: createTestQueryClient() })
    await screen.findByText('Această parte nu s-a încărcat.')
    expect(within(list()).getAllByRole('listitem')).toHaveLength(6)
    expect(within(list()).queryAllByRole('link')).toHaveLength(0)
    expect(screen.queryByText(/Text din/)).not.toBeInTheDocument()
    expect(screen.queryByText('Textul la zi nu e încă aici')).not.toBeInTheDocument()
    expect(screen.queryByText(/din 16/)).not.toBeInTheDocument()
  })

  it('drops the links and the count when a later read fails (Codex, round 1)', async () => {
    const queryClient = createTestQueryClient()
    render(<CodesBand />, { queryClient })
    await screen.findByText(/din 16/)
    textsMock.mockRejectedValue(new Error('down'))
    await queryClient.refetchQueries({ queryKey: ['legal', 'landing', 'codes'] }).catch(() => {})
    await screen.findByText('Această parte nu s-a încărcat.')
    expect(within(list()).queryAllByRole('link')).toHaveLength(0)
    expect(screen.queryByText(/din 16/)).not.toBeInTheDocument()
  })

  it('drops the links and the count while a failed refetch waits to retry (Codex, round 2)', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, retryDelay: 60_000, gcTime: 0, staleTime: 0 } } })
    render(<CodesBand />, { queryClient })
    await screen.findByText(/din 16/)
    expect(within(list()).getAllByRole('link')).toHaveLength(2)
    textsMock.mockRejectedValue(new Error('503'))
    void queryClient.refetchQueries({ queryKey: ['legal', 'landing', 'codes'] }).catch(() => {})
    await waitFor(() => expect(within(list()).queryAllByRole('link')).toHaveLength(0))
    expect(screen.queryByText(/din 16/)).not.toBeInTheDocument()
    queryClient.cancelQueries()
  })

  it('keeps the known rows and silences the absent one (Codex, round 2)', async () => {
    textsMock.mockReset()
    textsMock.mockResolvedValue(
      new Map([
        ['66150', SERVED.get('66150') ?? null],
        ['33629', null],
      ]),
    )
    render(<CodesBand />, { queryClient: createTestQueryClient() })
    await screen.findByText('Constituția, codurile și legile pe care le caută cei mai mulți.')
    expect(within(list()).getByText('Codul fiscal').closest('a')).toHaveAttribute('href', '/legislation/acts/66150')
    const civil = within(list()).getByText('Codul civil').closest('li')
    expect(civil?.textContent).toBe('Codul civilLegea nr. 287/2009')
    expect(screen.queryByText(/din 16/)).not.toBeInTheDocument()
  })

  it('makes no count and links none when an act does not come back (Codex, round 1)', async () => {
    textsMock.mockReset()
    textsMock.mockResolvedValue(new Map([['66150', null]]))
    render(<CodesBand />, { queryClient: createTestQueryClient() })
    await waitFor(() => expect(textsMock).toHaveBeenCalled())
    await screen.findByText('Constituția, codurile și legile pe care le caută cei mai mulți.')
    expect(within(list()).queryAllByRole('link')).toHaveLength(0)
    expect(screen.queryByText(/din 16/)).not.toBeInTheDocument()
  })

  it("says when the Portal lists newer versions, the newest one's date on hover and in the link's text (owner, 9 December 2026)", async () => {
    textsMock.mockReset()
    textsMock.mockResolvedValue(new Map([...SERVED].map(([id, served]) => [id, id === '66150' && served ? { ...served, newerOnPortal: { date: '2026-08-08' } } : served])))
    render(<CodesBand />, { queryClient: createTestQueryClient() })
    await screen.findByText(/din 16/)
    expect(within(list()).getAllByText('mai nou pe Portal')).toHaveLength(1)
    // The test runtime formats dates in English.
    const fiscal = within(list()).getByText('Codul fiscal').closest('a')
    expect(fiscal).toHaveAttribute('href', '/legislation/acts/66150')
    // One phrase read out, so no browser puts a space before its comma (client-seo-ssr, 9 December 2026: Chrome read
    // „mai nou pe Portal , ultima…" from a separate hidden span); the visible words are hidden from assistive technology.
    expect(fiscal).toHaveAccessibleName('Codul fiscalLegea nr. 227/2015Text din May 8, 2026mai nou pe Portal, ultima versiune listată pe Portal: August 8, 2026')
    const words = within(list()).getByText('mai nou pe Portal')
    expect(words).toHaveAttribute('aria-hidden', 'true')
    expect(within(list()).getByText('mai nou pe Portal, ultima versiune listată pe Portal: August 8, 2026')).toHaveClass('sr-only')
    const mark = words.closest('[title]')
    expect(mark).toHaveAttribute('title', 'Ultima versiune listată pe Portal: August 8, 2026')
    // A neutral icon, hidden from assistive technology, and no coloured shape.
    expect(mark?.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    // Beside the date on a phone, so the row does not grow a line when the read answers; under it from `sm` (review, 9 December 2026).
    expect(mark?.parentElement?.className.split(' ')).toEqual(expect.arrayContaining(['flex-row', 'flex-wrap', 'sm:flex-col', 'sm:items-end']))
    expect(list().querySelectorAll('.rounded-full')).toHaveLength(6)
    // The administrative code, dated with no notice, says nothing more.
    expect(within(list()).getByText('Codul administrativ').closest('li')?.textContent).toBe('Codul administrativOUG nr. 57/2019Text din March 30, 2026')
  })

  it('shows the mark without a date when the newest listed one is unknown', async () => {
    textsMock.mockReset()
    textsMock.mockResolvedValue(new Map([...SERVED].map(([id, served]) => [id, id === '66150' && served ? { ...served, newerOnPortal: { date: null } } : served])))
    render(<CodesBand />, { queryClient: createTestQueryClient() })
    await screen.findByText(/din 16/)
    const fiscal = within(list()).getByText('Codul fiscal').closest('li')
    expect(fiscal?.textContent).toBe('Codul fiscalLegea nr. 227/2015Text din May 8, 2026mai nou pe Portal')
    // Without a date the visible words are what is read out: not hidden, and no hidden phrase beside them.
    expect(within(list()).getByText('mai nou pe Portal')).not.toHaveAttribute('aria-hidden')
    expect(fiscal?.querySelector('.sr-only')).toBeNull()
    expect(fiscal?.querySelector('[title]')).toBeNull()
  })

  it('shows no mark on a row that is not linked, even with a notice', async () => {
    textsMock.mockReset()
    textsMock.mockResolvedValue(new Map([...SERVED].map(([id, served]) => [id, served ? { ...served, newerOnPortal: { date: '2026-08-08' } } : served])))
    render(<CodesBand />, { queryClient: createTestQueryClient() })
    await screen.findByText(/din 16/)
    // Two of the six first rows are linked; the four others hold a newer form without text.
    expect(within(list()).getAllByText('mai nou pe Portal')).toHaveLength(2)
    expect(within(list()).getByText('Codul civil').closest('li')?.textContent).not.toContain('mai nou pe Portal')
  })

  it('translates the citation, its number kept (Codex, round 1)', async () => {
    render(<CodesBand />, { queryClient: createTestQueryClient() })
    await screen.findByText(/din 16/)
    expect(within(list()).getByText('Legea nr. 287/2009')).toBeInTheDocument()
    expect(within(list()).getByText('OUG nr. 57/2019')).toBeInTheDocument()
  })
})
