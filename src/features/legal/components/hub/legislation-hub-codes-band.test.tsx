import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient } from '@tanstack/react-query'
import { createTestQueryClient, render, screen, waitFor, within } from '@/test/test-utils'
import userEvent from '@testing-library/user-event'

vi.mock('@tanstack/react-router', () => ({
  useHydrated: () => true,
  // Honours `to` and fills its `$actId`, so a changed destination fails the tests.
  Link: ({ children, to, params, className }: { readonly children: ReactNode; readonly to: string; readonly params?: Record<string, string>; readonly className?: string }) => (
    <a href={to.replace('$actId', params?.actId ?? '')} className={className}>
      {children}
    </a>
  ),
}))
vi.mock('../../api/legal-hub-codes-api', () => ({ fetchHubCodesTexts: vi.fn(), fetchHubCodesFormDates: vi.fn() }))

import { fetchHubCodesFormDates, fetchHubCodesTexts } from '../../api/legal-hub-codes-api'
import { HUB_CODES, type ServedText } from '../../lib/legal-hub-codes'
import { CodesBand } from './legislation-hub-codes-band'

const textsMock = vi.mocked(fetchHubCodesTexts)
const datesMock = vi.mocked(fetchHubCodesFormDates)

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

const older = (newerNotAvailable: number, latestReadableDocumentId: string): ServedText => ({
  canonicalDocumentId: null,
  newerNotAvailable,
  versionDate: null,
  latestReadableDocumentId,
})

/**
 * The dev API's state on 13 December 2026, after a load: nine current, and seven whose latest form has no text, so
 * their act page shows the newest form that has one, saying it is not the current version (`latest_not_available`).
 */
const SERVED_OLDER: ReadonlyMap<string, ServedText | null> = new Map([
  ['185829', { canonicalDocumentId: 'f59395', newerNotAvailable: 0, versionDate: '2003-10-31' }],
  ['33629', { canonicalDocumentId: 'f274736', newerNotAvailable: 0, versionDate: '2026-05-03' }],
  ['6753', { canonicalDocumentId: 'f225598', newerNotAvailable: 0, versionDate: '2026-04-26', newerOnPortal: { date: '2026-07-23' } }],
  ['66150', older(4, 'f238982')],
  ['32323', { canonicalDocumentId: 'f229852', newerNotAvailable: 0, versionDate: '2026-04-27' }],
  ['99147', older(7, 'f247059')],
  ['25405', { canonicalDocumentId: 'f274577', newerNotAvailable: 0, versionDate: '2025-12-14' }],
  ['25374', older(1, 'f227836')],
  ['65111', older(1, 'f238545')],
  ['207202', { canonicalDocumentId: 'f265377', newerNotAvailable: 0, versionDate: '2025-12-18' }],
  ['157642', older(1, 'f256290')],
  ['56661', { canonicalDocumentId: 'f236216', newerNotAvailable: 0, versionDate: '2025-12-18' }],
  ['179881', { canonicalDocumentId: 'f259110', newerNotAvailable: 0, versionDate: '2026-03-27', newerOnPortal: { date: '2026-07-01' } }],
  ['140146', older(3, 'f254406')],
  ['140148', older(1, 'f254421')],
  ['195373', { canonicalDocumentId: 'f262669', newerNotAvailable: 0, versionDate: '2025-07-10' }],
])

/** The dates of those seven forms, from their version lists (dev API, 13 December 2026). */
const OLDER_DATES: ReadonlyMap<string, string | null> = new Map([
  ['66150', '2026-05-08'],
  ['99147', '2026-03-30'],
  ['25374', '2026-05-24'],
  ['65111', '2026-05-08'],
  ['157642', '2025-12-24'],
  ['140146', '2026-04-20'],
  ['140148', '2026-04-20'],
])

beforeEach(() => {
  textsMock.mockReset()
  textsMock.mockResolvedValue(SERVED)
  datesMock.mockReset()
  datesMock.mockResolvedValue(new Map())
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

  it('links a name when a text is here, to its act page, and not when none is', async () => {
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

  it('reads no dates when no act page shows an older form (production, 13 December 2026)', async () => {
    render(<CodesBand />, { queryClient: createTestQueryClient() })
    await screen.findByText(/din 16/)
    expect(datesMock).not.toHaveBeenCalled()
  })
})

/** The owner's decision of 13 December 2026, "Link all 16": a code whose latest form has no text links too. */
describe('the hub codes band: older forms', () => {
  beforeEach(() => {
    textsMock.mockResolvedValue(SERVED_OLDER)
    datesMock.mockResolvedValue(OLDER_DATES)
  })

  const lede = () => screen.getByText(/din 16/).closest('p')?.textContent

  it('links all 16 to their act pages, the older forms too', async () => {
    const user = userEvent.setup()
    render(<CodesBand />, { queryClient: createTestQueryClient() })
    await screen.findByText(/din 16/)
    await user.click(screen.getByRole('button', { name: 'Arată toate cele 16' }))
    const hrefs = within(list())
      .getAllByRole('link')
      .map((link) => link.getAttribute('href'))
    expect(hrefs).toEqual(HUB_CODES.map((code) => `/legislation/acts/${code.actId}`))
  })

  it("dates an older form and says, in the act page's words, that it is not the current version", async () => {
    render(<CodesBand />, { queryClient: createTestQueryClient() })
    await screen.findByText(/din 16/)
    const fiscal = within(list()).getByText('Codul fiscal').closest('a')
    expect(fiscal).toHaveAttribute('href', '/legislation/acts/66150')
    // The test runtime formats dates in English.
    expect(fiscal?.textContent).toBe('Codul fiscalLegea nr. 227/2015Text din May 8, 2026nu este versiunea curentă')
    // Its own mark, in the caution colour of the act page's notice: not the filled dot of a current text, nor the ring.
    const mark = fiscal?.querySelector('.rounded-full')
    expect(mark).toHaveClass('bg-status-partial-fg')
    expect(mark).not.toHaveClass('bg-emerald-600')
    expect(mark).not.toHaveClass('border')
    expect(mark).toHaveAttribute('aria-hidden', 'true')
    // A current one keeps the filled dot, and says nothing of the current version.
    const civil = within(list()).getByText('Codul civil').closest('a')
    expect(civil?.querySelector('.rounded-full')).toHaveClass('bg-emerald-600')
    expect(civil?.textContent).toBe('Codul civilLegea nr. 287/2009Text din May 3, 2026')
    expect(document.body.textContent).not.toMatch(/la zi[,;]/)
  })

  it('counts the older forms among the links, each with its date', async () => {
    render(<CodesBand />, { queryClient: createTestQueryClient() })
    await screen.findByText(/din 16/)
    expect(lede()).toMatch(/^Legătura duce la text pentru 16 din 16, fiecare cu data formei lui\./)
  })

  it('reads the dates of the older forms only, in one read', async () => {
    render(<CodesBand />, { queryClient: createTestQueryClient() })
    await screen.findByText(/din 16/)
    expect(datesMock).toHaveBeenCalledTimes(1)
    expect(datesMock.mock.calls[0]?.[0]).toEqual([
      { actId: '66150', documentId: 'f238982' },
      { actId: '99147', documentId: 'f247059' },
      { actId: '25374', documentId: 'f227836' },
      { actId: '65111', documentId: 'f238545' },
      { actId: '157642', documentId: 'f256290' },
      { actId: '140146', documentId: 'f254406' },
      { actId: '140148', documentId: 'f254421' },
    ])
  })

  it('links an older form before its date arrives, holding the date in place, and claims no count yet', async () => {
    datesMock.mockReturnValue(new Promise(() => {}))
    render(<CodesBand />, { queryClient: createTestQueryClient() })
    await waitFor(() => expect(within(list()).getByText('Codul fiscal').closest('a')).toHaveAttribute('href', '/legislation/acts/66150'))
    const fiscal = within(list()).getByText('Codul fiscal').closest('a')
    expect(fiscal?.querySelector('.animate-pulse')).not.toBeNull()
    expect(fiscal?.textContent).toContain('nu este versiunea curentă')
    expect(fiscal?.textContent).not.toContain('Text din')
    expect(screen.queryByText(/din 16/)).not.toBeInTheDocument()
  })

  it('still links an older form when its date cannot be read, saying only that it is not the current version', async () => {
    datesMock.mockRejectedValue(new Error('down'))
    render(<CodesBand />, { queryClient: createTestQueryClient() })
    await screen.findByText(/din 16/)
    const fiscal = within(list()).getByText('Codul fiscal').closest('a')
    expect(fiscal).toHaveAttribute('href', '/legislation/acts/66150')
    expect(fiscal?.textContent).toBe('Codul fiscalLegea nr. 227/2015Nu este versiunea curentă')
    // Still counted, as it is linked; but no longer said to carry its date.
    expect(lede()).toMatch(/^Legătura duce la text pentru 16 din 16\./)
    expect(lede()).not.toContain('fiecare')
    // The texts read answered: no failure note, and the current ones keep their dates.
    expect(screen.queryByText('Această parte nu s-a încărcat.')).not.toBeInTheDocument()
    expect(within(list()).getByText('Codul civil').closest('a')?.textContent).toBe('Codul civilLegea nr. 287/2009Text din May 3, 2026')
  })

  it('says only that it is not the current version when the read answers without its date, the others keeping theirs', async () => {
    // The read succeeds, but the fiscal code's form is not in its version list, or has no day.
    datesMock.mockResolvedValue(new Map([...OLDER_DATES].map(([id, date]) => [id, id === '66150' ? null : date])))
    render(<CodesBand />, { queryClient: createTestQueryClient() })
    await screen.findByText(/din 16/)
    const fiscal = within(list()).getByText('Codul fiscal').closest('a')
    expect(fiscal).toHaveAttribute('href', '/legislation/acts/66150')
    expect(fiscal?.textContent).toBe('Codul fiscalLegea nr. 227/2015Nu este versiunea curentă')
    expect(within(list()).getByText('Codul administrativ').closest('a')?.textContent).toBe(
      'Codul administrativOUG nr. 57/2019Text din March 30, 2026nu este versiunea curentă',
    )
    expect(lede()).toMatch(/^Legătura duce la text pentru 16 din 16\./)
    expect(lede()).not.toContain('fiecare')
  })

  it('reads the dates again when an older form changes, never showing the date of the form it replaced', async () => {
    const queryClient = createTestQueryClient()
    render(<CodesBand />, { queryClient })
    await screen.findByText(/din 16/)
    expect(within(list()).getByText('Codul fiscal').closest('a')?.textContent).toContain('May 8, 2026')
    textsMock.mockResolvedValue(new Map([...SERVED_OLDER].map(([id, served]) => [id, id === '66150' ? older(4, 'f275357') : served])))
    datesMock.mockReturnValue(new Promise(() => {}))
    await queryClient.refetchQueries({ queryKey: ['legal', 'landing', 'codes'] })
    await waitFor(() => expect(datesMock).toHaveBeenCalledTimes(2))
    expect(datesMock.mock.calls[1]?.[0]).toContainEqual({ actId: '66150', documentId: 'f275357' })
    const fiscal = within(list()).getByText('Codul fiscal').closest('a')
    expect(fiscal?.textContent).not.toContain('May 8, 2026')
    expect(fiscal?.querySelector('.animate-pulse')).not.toBeNull()
  })

  it('keeps a code with no readable form unlinked, and does not count it', async () => {
    textsMock.mockResolvedValue(new Map([...SERVED_OLDER].map(([id, served]) => [id, id === '66150' ? { canonicalDocumentId: null, newerNotAvailable: 4, versionDate: null } : served])))
    render(<CodesBand />, { queryClient: createTestQueryClient() })
    await screen.findByText(/din 16/)
    expect(within(list()).getByText('Codul fiscal').closest('a')).toBeNull()
    expect(within(list()).getByText('Codul fiscal').closest('li')?.textContent).toBe('Codul fiscalLegea nr. 227/2015Textul la zi nu e încă aici')
    expect(lede()).toMatch(/^Legătura duce la text pentru 15 din 16, fiecare cu data formei lui\./)
    expect(datesMock.mock.calls[0]?.[0]).toHaveLength(6)
  })

  it("shows no Portal mark on an older form, as the act page shows its notice only on a current one", async () => {
    textsMock.mockResolvedValue(new Map([...SERVED_OLDER].map(([id, served]) => [id, id === '66150' && served ? { ...served, newerOnPortal: { date: '2026-08-08' } } : served])))
    render(<CodesBand />, { queryClient: createTestQueryClient() })
    await screen.findByText(/din 16/)
    expect(within(list()).getByText('Codul fiscal').closest('a')?.textContent).not.toContain('mai nou pe Portal')
  })

  it('links nothing, the older forms included, when the texts read fails', async () => {
    textsMock.mockRejectedValue(new Error('down'))
    render(<CodesBand />, { queryClient: createTestQueryClient() })
    await screen.findByText('Această parte nu s-a încărcat.')
    expect(within(list()).queryAllByRole('link')).toHaveLength(0)
    expect(datesMock).not.toHaveBeenCalled()
  })
})
