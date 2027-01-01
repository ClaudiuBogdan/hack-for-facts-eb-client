import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ParliamentBillsListRow } from '../api/parliament-bills-list-api'

/**
 * The bills list (`/parlament/proiecte`, design C): the stage tiles carry the exact counts, the rows the served
 * stage, summary, initiator and last step (never a made-up date), each state is told apart, and a reader not signed
 * in reads the first page only (owner, 1 December 2026).
 */

const state = vi.hoisted(() => ({
  previous: {} as Record<string, unknown>,
  list: {} as Record<string, unknown>,
  counts: {} as Record<string, unknown>,
}))
const navigate = vi.fn()

vi.mock('../hooks/use-parliament-locale', () => ({ useParliamentLocale: () => 'ro' }))

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  Link: ({ children, className, params }: { children: ReactNode; className?: string; params?: { billId?: string } }) => (
    <a href={`/parlament/proiecte/${params?.billId ?? ''}`} className={className}>
      {children}
    </a>
  ),
}))

const auth = vi.hoisted(() => {
  const signedIn = { isEnabled: true, isLoaded: true, isSignedIn: true, user: { id: 'user_1' }, signOut: async () => {} }
  return { signedIn, anonymous: { ...signedIn, isSignedIn: false, user: null }, value: signedIn as Record<string, unknown> }
})
vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useOptionalAuth: () => auth.value,
  AuthSignInButton: ({ children }: { readonly children?: ReactNode }) => <>{children}</>,
}))

const useBillsList = vi.fn()
vi.mock('../hooks/use-bills-list', () => ({
  useBillsList: (...args: unknown[]) => useBillsList(...args) as unknown,
  useBillStatusCounts: () => state.counts,
}))

const { BillsStagesList } = await import('./bills-stages-list')

const row = (overrides: Partial<ParliamentBillsListRow>): ParliamentBillsListRow => ({
  billId: '23701',
  number: 'PL-x 785/2026',
  title: 'Propunere legislativă pentru modificarea Legii educației',
  billType: 'parlamentar',
  originatingChamber: 'camera',
  currentLocation: 'camera',
  currentStageLabel: 'la comisii',
  lastUpdatedAt: '2026-12-07T00:00:00+03:00',
  legislatureId: '2026',
  status: 'in_progress',
  initiativeKind: 'parliamentary',
  initiativeKindMethod: 'cdep_tip_initiativa_prefix',
  sourceStatusText: 'la comisii',
  objectOfRegulation: 'Modificarea condițiilor de acordare a burselor.',
  lastEventDescription: 'prezentare în Biroul Permanent',
  ...overrides,
})

const settled = { isPending: false, isPlaceholderData: false, isFetching: false, isError: false, error: null, refetch: vi.fn() }
const page = (page: number, bills: readonly ParliamentBillsListRow[], extra: Record<string, unknown> = {}) => ({ bills, total: 230, totalEstimated: false, page, pageSize: 100, totalPages: 3, ...extra })
const refusal = () => Object.assign(new Error('refused'), { code: 'AUTH_REQUIRED' })
const COUNTS = { total: 23147, in_progress: 3351, promulgated: 11621, rejected: 6443, withdrawn: 561, lapsed: 1171, unknown: 0 }

/** The address the last control wrote, from the kit's hook. */
function lastAddress(): Record<string, unknown> {
  const call = navigate.mock.calls[navigate.mock.calls.length - 1]?.[0] as { search: (previous: Record<string, unknown>) => Record<string, unknown> }
  return call.search(state.previous)
}

beforeEach(() => {
  auth.value = auth.signedIn
  navigate.mockClear()
  state.previous = { lang: 'en' }
  state.counts = { ...settled, data: COUNTS }
  useBillsList.mockReset().mockImplementation((search: { page: number }) => ({ ...settled, data: page(search.page, [row({ billId: `p-${String(search.page)}` })]) }))
})

describe('the stage tiles', () => {
  it('show the exact count of every stage, the pressed one included, never the capped total', () => {
    useBillsList.mockReturnValue({ ...settled, data: page(1, [row({})], { total: 10000, totalEstimated: true, pageSize: 25 }) })
    render(<BillsStagesList search={{ billLocation: 'promulgat' }} />)
    const tiles = screen.getByRole('group', { name: 'Stadiu' })
    expect(within(tiles).getByRole('button', { name: /Toate/ })).toHaveTextContent('23.147')
    expect(within(tiles).getByRole('button', { name: /Legi/ })).toHaveAttribute('aria-pressed', 'true')
    expect(within(tiles).getByRole('button', { name: /Legi/ })).toHaveTextContent('11.621')
    expect(within(tiles).getByRole('button', { name: /Clasate/ })).toHaveTextContent('1.171')
    // The foot counts with the stage's exact number, not "peste 10.000".
    expect(screen.getByText(/1 din 11\.621 de proiecte/)).toBeInTheDocument()
  })

  it('say a count that failed as a dash with a retry, never as zero', () => {
    state.counts = { ...settled, isError: true, data: undefined }
    render(<BillsStagesList search={{}} />)
    expect(screen.getAllByText('număr neîncărcat')).toHaveLength(6)
    expect(screen.getByRole('alert')).toHaveTextContent('Numerele pe stadii nu s-au încărcat')
  })

  it('write the stage to the address with today’s values, keep the language, and return to the first page', () => {
    render(<BillsStagesList search={{ page: 3, pageSize: 100, q: 'buget' }} />)
    fireEvent.click(within(screen.getByRole('group', { name: 'Stadiu' })).getByRole('button', { name: /În lucru/ }))
    expect(lastAddress()).toEqual({ lang: 'en', q: 'buget', billLocation: 'camera' })
    fireEvent.click(within(screen.getByRole('group', { name: 'Stadiu' })).getByRole('button', { name: /Toate/ }))
    expect(lastAddress()).toEqual({ lang: 'en', q: 'buget' })
  })

  it('use neutral marks: green and red are for votes only', () => {
    const { container } = render(<BillsStagesList search={{}} />)
    expect(container.innerHTML).not.toMatch(/parliament-(commons|senate)|green|red-|emerald|rose-/)
  })
})

describe('a row', () => {
  it('prints the stage, the summary, the initiator and the last step', () => {
    render(<BillsStagesList search={{}} />)
    // On a phone the title is the link, stretched over its row.
    const [phoneLink] = screen.getAllByRole('link', { name: /Propunere legislativă pentru/ })
    const phoneRow = phoneLink?.closest('li') as HTMLElement
    expect(phoneRow).toHaveTextContent('Modificarea condițiilor de acordare a burselor.')
    expect(phoneRow).toHaveTextContent('PL-x 785/2026·stadiu: În lucru')
    expect(phoneRow).toHaveTextContent('Parlamentari')
    expect(phoneRow).toHaveTextContent('7 dec. 2026 · prezentare în Biroul Permanent')
    const table = screen.getByRole('table')
    expect(within(table).getByText('În lucru')).toBeInTheDocument()
    // The rule behind the initiator opens on a tap, a click or a key: it is a button, not a hover title.
    const rule = within(table).getByRole('button', { name: /Parlamentari/ })
    expect(rule).not.toHaveAttribute('title')
    fireEvent.click(rule)
    expect(screen.getByText(/Clasificarea noastră, după felul inițiativei publicat de Camera Deputaților/)).toBeInTheDocument()
  })

  it("opens the initiator's rule from a phone row too: a finger reaches it", () => {
    render(<BillsStagesList search={{}} />)
    const [phoneLink] = screen.getAllByRole('link', { name: /Propunere legislativă pentru/ })
    const phoneRow = phoneLink?.closest('li') as HTMLElement
    fireEvent.click(within(phoneRow).getByRole('button', { name: /Parlamentari/ }))
    expect(screen.getByText(/Clasificarea noastră, după felul inițiativei/)).toBeInTheDocument()
  })

  it("says in words that the Government's registration number decided, never the rule's own name", () => {
    useBillsList.mockReturnValue({ ...settled, data: page(1, [row({ initiativeKind: 'government', initiativeKindMethod: 'government_number' })], { pageSize: 25 }) })
    render(<BillsStagesList search={{}} />)
    fireEvent.click(within(screen.getByRole('table')).getByRole('button', { name: /Guvern/ }))
    expect(screen.getByText(/Clasificarea noastră, după numărul de înregistrare la Guvern/)).toBeInTheDocument()
    expect(screen.queryByText(/government_number/)).toBeNull()
  })

  it('never makes up a date: a bill the source dated nowhere says so', () => {
    useBillsList.mockReturnValue({ ...settled, data: page(1, [row({ lastUpdatedAt: undefined })], { pageSize: 25 }) })
    render(<BillsStagesList search={{}} />)
    expect(within(screen.getByRole('table')).getByText('fără dată publicată')).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/1 ian/)
  })

  it('says nothing of an initiator the data cannot classify, and keeps the source’s words for the stage on a wide screen', () => {
    useBillsList.mockReturnValue({ ...settled, data: page(1, [row({ initiativeKind: 'unknown', status: 'promulgated', sourceStatusText: 'Lege 216/2026' })], { pageSize: 25 }) })
    render(<BillsStagesList search={{}} />)
    const table = screen.getByRole('table')
    expect(within(table).getByText('neclasificat')).toBeInTheDocument()
    expect(within(table).getByText('Lege')).toBeInTheDocument()
    expect(within(table).getByText('Lege 216/2026')).toBeInTheDocument()
  })
})

describe('the states', () => {
  it('tells loading, failed and empty apart', () => {
    useBillsList.mockReturnValue({ ...settled, isPending: true, data: undefined })
    const loading = render(<BillsStagesList search={{}} />)
    expect(screen.getByLabelText('Se încarcă proiectele de lege')).toBeInTheDocument()
    expect(screen.queryByText(/Niciun proiect/)).toBeNull()
    loading.unmount()

    const retry = vi.fn()
    useBillsList.mockReturnValue({ ...settled, isError: true, error: new Error('down'), data: undefined, refetch: retry })
    const failed = render(<BillsStagesList search={{}} />)
    expect(screen.getByText('Lista proiectelor de lege nu a putut fi încărcată')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Încearcă din nou' }))
    expect(retry).toHaveBeenCalled()
    failed.unmount()

    useBillsList.mockReturnValue({ ...settled, data: page(1, [], { total: 0, totalPages: 1 }) })
    render(<BillsStagesList search={{ q: 'xyz' }} />)
    expect(screen.getByText('Niciun proiect de lege nu corespunde.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Șterge căutarea și filtrele' }))
    expect(lastAddress()).toEqual({ lang: 'en' })
  })

  it('keeps the last answer on screen, dimmed, while the next is read', () => {
    useBillsList.mockReturnValue({ ...settled, isPlaceholderData: true, isFetching: true, data: page(1, [row({})], { pageSize: 25 }) })
    render(<BillsStagesList search={{ q: 'buget' }} />)
    expect(screen.getByRole('table').closest('[aria-busy="true"]')).not.toBeNull()
    // The foot's count is the old answer's too: dimmed and not announced until the new one is in.
    expect(document.querySelector('[data-bills-count]')).toHaveAttribute('aria-busy', 'true')
  })

  it("never counts the list with another filter's stage counts, kept on screen while this filter's are read", () => {
    state.counts = { ...settled, isPlaceholderData: true, data: COUNTS }
    useBillsList.mockReturnValue({ ...settled, data: page(1, [row({})], { total: 42, totalPages: 1, pageSize: 25 }) })
    render(<BillsStagesList search={{ q: 'buget' }} />)
    expect(screen.getByText(/1 din 42 de proiecte/)).toBeInTheDocument()
    expect(screen.queryByText(/23\.147 de proiecte/)).toBeNull()
    expect(screen.getByRole('group', { name: 'Stadiu' })).not.toHaveTextContent('23.147')
  })

  it('has no buttons inside a live region', () => {
    render(<BillsStagesList search={{ billType: 'guvern', from: '2026-01-01' }} />)
    const chips = document.querySelector('[data-bills-chips]')
    expect(chips).not.toBeNull()
    expect(chips?.closest('[role="status"]')).toBeNull()
  })
})

describe('pages (?page=)', () => {
  it('grows the first page where it stands, writing nothing for the default', () => {
    useBillsList.mockReturnValue({ ...settled, data: page(1, Array.from({ length: 25 }, (_, index) => row({ billId: String(index) })), { pageSize: 25 }) })
    render(<BillsStagesList search={{}} />)
    expect(useBillsList).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, pageSize: 25 }))
    fireEvent.click(screen.getByRole('button', { name: /Arată încă 25/ }))
    expect(lastAddress()).toEqual({ lang: 'en', pageSize: 50 })
  })

  it('offers no more rows than there are left', () => {
    state.counts = { ...settled, data: { ...COUNTS, total: 27 } }
    const rows = Array.from({ length: 25 }, (_, index) => row({ billId: String(index) }))
    useBillsList.mockReturnValue({ ...settled, data: page(1, rows, { total: 27, totalPages: 2, pageSize: 25 }) })
    render(<BillsStagesList search={{ q: 'buget' }} />)
    fireEvent.click(screen.getByRole('button', { name: /Arată încă 2\b/u }))
    // The question stays the next step, whatever is left.
    expect(lastAddress()).toEqual(expect.objectContaining({ pageSize: 50 }))
  })

  it('opens an old ?page=N, which named no size, on the rows it opened before (pages of 10)', () => {
    render(<BillsStagesList search={{ page: 3 }} />)
    expect(useBillsList).toHaveBeenLastCalledWith(expect.objectContaining({ page: 3, pageSize: 10 }))
  })

  it('reads the first page for an anonymous visitor whatever the address asks, with the sign-in control', () => {
    auth.value = auth.anonymous
    render(<BillsStagesList search={{ page: 4, pageSize: 100 }} />)
    expect(useBillsList).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, pageSize: 100 }))
    expect(screen.getAllByText(/Propunere legislativă pentru/).length).toBeGreaterThan(0)
    expect(screen.getByTestId('sign-in-to-see-more')).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Paginile listei de proiecte' })).toBeNull()
  })

  it('says that the page asked for waits for sign-in, above the first page it shows instead', () => {
    auth.value = auth.anonymous
    render(<BillsStagesList search={{ page: 4, pageSize: 100 }} />)
    expect(document.querySelector('[data-bills-held]')).toHaveTextContent('Pagina 4 se deschide după autentificare. Prima pagină este deschisă oricui.')
    auth.value = auth.signedIn
  })

  it('a page past the end says so and leads back, never „Niciun proiect"', () => {
    useBillsList.mockReturnValue({ ...settled, data: page(3, [], { total: 230, totalPages: 3 }) })
    render(<BillsStagesList search={{ page: 99, pageSize: 100 }} />)
    expect(screen.queryByText('Niciun proiect de lege nu corespunde.')).toBeNull()
    expect(screen.getByText('Pagina 99 nu are proiecte: lista se termină înainte.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Mergi la ultima pagină (3)' }))
    expect(lastAddress()).toEqual({ lang: 'en', page: 3, pageSize: 100 })
    fireEvent.click(screen.getByRole('button', { name: 'Mergi la prima pagină' }))
    expect(lastAddress()).toEqual({ lang: 'en' })
  })

  it('reads the page the address asks for once the visitor is signed in, and the pager names the page size', () => {
    render(<BillsStagesList search={{ page: 2, pageSize: 100 }} />)
    expect(useBillsList).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2, pageSize: 100 }))
    expect(screen.getByRole('navigation', { name: 'Paginile listei de proiecte' })).toHaveTextContent('pagina 2 din 3')
    expect(screen.queryByTestId('sign-in-to-see-more')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Pagina următoare' }))
    expect(lastAddress()).toEqual({ lang: 'en', page: 3, pageSize: 100 })
  })

  it('keeps the rows on screen when the API refuses their refresh, with one sign-in control in the pager’s place', () => {
    useBillsList.mockReturnValue({ ...settled, isError: true, error: refusal(), data: page(4, [row({ billId: 'p-4' })]) })
    render(<BillsStagesList search={{ page: 4, pageSize: 100 }} />)
    expect(screen.getAllByText(/Propunere legislativă pentru/).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: 'Încearcă din nou' })).toBeNull()
    expect(screen.getAllByTestId('sign-in-to-see-more')).toHaveLength(1)
  })

  it('offers to sign in, not a retry, when the API refuses the page', () => {
    useBillsList.mockReturnValue({ ...settled, isError: true, error: refusal(), data: undefined })
    render(<BillsStagesList search={{ page: 4, pageSize: 100 }} />)
    expect(screen.queryByRole('button', { name: 'Încearcă din nou' })).toBeNull()
    expect(screen.getByTestId('sign-in-to-see-more')).toBeInTheDocument()
  })
})

it('keeps new totals off the old rows and holds the old pager inert, still focusable', () => {
  useBillsList.mockReturnValue({ ...settled, isPlaceholderData: true, isFetching: true, data: page(1, [row({})]) })
  render(<BillsStagesList search={{ q: 'nou' }} />)
  expect(document.querySelector('[data-bills-count]')).toHaveTextContent('1 din 230')
  const next = screen.getByLabelText('Pagina următoare')
  expect(next).toHaveAttribute('aria-disabled', 'true')
  expect(next).toBeEnabled()
  fireEvent.click(next)
  expect(navigate).not.toHaveBeenCalled()
})

it('counts today in the 30-day shortcut', () => {
  vi.useFakeTimers()
  try {
    vi.setSystemTime(new Date('2026-12-12T12:00:00Z'))
    render(<BillsStagesList search={{}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Filtre' }))
    fireEvent.click(screen.getByText('Ultimele 30 de zile'))
    expect(lastAddress()).toMatchObject({ from: '2026-11-13', to: '2026-12-12' })
  } finally {
    vi.useRealTimers()
  }
})

it('moves keyboard focus into filters and restores it on Escape', async () => {
  render(<BillsStagesList search={{}} />)
  const opener = screen.getByRole('button', { name: 'Filtre' })
  opener.focus()
  await userEvent.keyboard('{Enter}')
  const dialog = screen.getByRole('dialog')
  expect(dialog).toContainElement(document.activeElement as HTMLElement)
  await userEvent.tab()
  expect(dialog).toContainElement(document.activeElement as HTMLElement)
  await userEvent.keyboard('{Escape}')
  await vi.waitFor(() => expect(opener).toHaveFocus())
})
