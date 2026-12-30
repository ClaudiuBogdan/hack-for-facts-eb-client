import { useState, type ReactNode } from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiAuthRequiredError } from '@/lib/api/auth-required'
import type { AuthContextValue } from '@/lib/auth/auth-store'
import type { AnalyticsCutoff, Records, RecordsSort } from '../../api/procurement-analytics-api'
import type { Answer } from '../../hooks/use-procurement-analytics'
import { queryOf, recordsViewOf, type Query, type RecordsView } from '../../lib/analytics-model'
import { AnswerRecords } from './analytics-answer'

/**
 * The records tab's contract: one row per counted record (a consortium's
 * members each on their own row), the figures' own total, pages of 25 that
 * start over on a new order — the order and the page the address's, moved
 * through `onView` — and words, not an empty table, where the figures
 * abstain.
 */

/** The page's language, as its links keep it. */
const address = vi.hoisted(() => ({ language: undefined as { readonly lang: 'en' } | undefined }))
vi.mock('@/lib/hooks/use-link-language', () => ({ useLinkLanguage: () => address.language }))

const records = vi.hoisted(() => ({
  calls: [] as { readonly sort: RecordsSort; readonly page: number; readonly cutoff: AnalyticsCutoff | null }[],
  data: undefined as Records | undefined,
  error: undefined as unknown,
  retry: vi.fn(),
}))

vi.mock('../../hooks/use-procurement-analytics', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../hooks/use-procurement-analytics')>()),
  useRecords: (_query: unknown, cutoff: AnalyticsCutoff | null, sort: RecordsSort, page: number) => {
    records.calls.push({ sort, page, cutoff })
    return { read: { data: records.data, error: records.error, isError: records.error !== undefined, isFetching: false }, retry: records.retry }
  },
}))

/** The reader as the browser knows it: signed in unless a case says otherwise (owner, 1 December 2026: later pages are a signed-in reader's). */
const SIGNED_IN: AuthContextValue = { isEnabled: true, isLoaded: true, isSignedIn: true, user: { id: 'reader' }, signOut: async () => {} }
const ANONYMOUS: AuthContextValue = { isEnabled: true, isLoaded: true, isSignedIn: false, user: null, signOut: async () => {} }
const PENDING: AuthContextValue = { isEnabled: true, isLoaded: false, isSignedIn: false, user: null, signOut: async () => {} }
const auth = vi.hoisted(() => ({ value: null as unknown }))
vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useOptionalAuth: () => auth.value,
  AuthSignInButton: ({ children }: { readonly children?: ReactNode }) => <>{children}</>,
}))

/** The list with its view held as the address would hold it: each move lands, as a navigation would. */
function Records({ query, answer: read = answer, initial }: { readonly query: Query; readonly answer?: Answer; readonly initial?: RecordsView }) {
  const [view, setView] = useState<RecordsView>(initial ?? recordsViewOf({}, query))
  return <AnswerRecords query={query} answer={read} view={view} onView={setView} />
}

/** The read the list made last (the target library has no `Array.at`). */
const last = () => records.calls[records.calls.length - 1]

const CUTOFF: AnalyticsCutoff = { direct: '2026-05', contract: '2026-05', builds: { direct: '13', contract: '13' }, build: '13' }
// The figures' verdict: the money is served, so a value order is offered.
const answer = { cutoff: CUTOFF, cutoffFailed: false, retryCutoff: vi.fn(), figures: { data: { now: { awardedWithheld: false }, before: null }, isError: false, retry: vi.fn() } } as unknown as Answer

const row = (id: string, supplier: string, value: number | null) => ({
  id,
  href: `/procurement/contracts/${id}`,
  title: 'Lucrări de drumuri',
  authority: { cui: '4270740', name: 'Primăria Sibiu' },
  supplier: { cui: null, name: supplier },
  value,
  date: '2025-03-02',
})

beforeEach(() => {
  auth.value = SIGNED_IN
  records.error = undefined
  records.calls = []
  records.data = { total: 60, abstained: false, rows: Array.from({ length: 25 }, (_, index) => row(String(index + 1), `Firma ${index + 1}`, index === 1 ? null : 100)) }
})

describe('AnswerRecords', () => {
  it('lists one row per counted record, a consortium’s members each on their own', () => {
    records.data = { total: 2, abstained: false, rows: [row('1', 'A SRL', 1000), row('2', 'B SRL', null)] }
    render(<Records query={queryOf({ tip: 'contracte', judet: 'SB' })} />)
    const body = screen.getAllByRole('rowgroup')[1]!
    expect(within(body).getAllByRole('row')).toHaveLength(2)
    expect(screen.getByText(/A SRL/u)).toBeTruthy()
    expect(screen.getByText(/B SRL/u)).toBeTruthy()
    expect(last()).toMatchObject({ sort: 'value_desc', page: 1, cutoff: CUTOFF })
  })

  it('links a contract award to its page, and says a record whose details are not available without a title or parties', () => {
    const award = { ...row('elicitatie_api_pub:ca:1:2', 'A SRL', 1000), href: '/procurement/contract-awards/elicitatie_api_pub:ca:1:2' }
    const pending = { ...row('elicitatie_api_pub:ca:3:4', 'B SRL', 20), href: null, title: null, authority: { cui: null, name: null }, supplier: { cui: null, name: null }, detailsPending: true as const }
    records.data = { total: 2, abstained: false, rows: [award, pending] }
    render(<Records query={queryOf({ tip: 'contracte' })} />)
    expect(screen.getByRole('link', { name: 'Lucrări de drumuri' })).toHaveAttribute('href', '/procurement/contract-awards/elicitatie_api_pub:ca:1:2')
    address.language = { lang: 'en' }
    const { getByRole } = within(render(<Records query={queryOf({ tip: 'contracte' })} />).container)
    address.language = undefined
    expect(getByRole('link', { name: 'Lucrări de drumuri' })).toHaveAttribute('href', '/procurement/contract-awards/elicitatie_api_pub:ca:1:2?lang=en')
    const body = screen.getAllByRole('rowgroup')[1]!
    const second = within(body).getAllByRole('row')[1]!
    expect(within(second).getByText('Detaliile nu sunt disponibile acum')).toBeTruthy()
    expect(within(second).queryByRole('link')).toBeNull()
    expect(second.textContent).not.toContain('→')
    // It still counts: its value and its date are said, each in its own cell.
    const cells = within(second).getAllByRole('cell')
    expect(cells[cells.length - 1]!.textContent).not.toBe('—')
    expect(cells[cells.length - 1]!.textContent).toMatch(/^20\D/u)
    expect(cells[cells.length - 2]!.textContent).toMatch(/2025$/u)
  })

  it('pages forward and back, and starts over at page 1 on a new order', () => {
    render(<Records query={queryOf({ tip: 'directe' })} />)
    fireEvent.click(screen.getByRole('button', { name: /Pagina următoare/u }))
    expect(last()).toMatchObject({ sort: 'value_desc', page: 2 })
    fireEvent.click(screen.getByRole('button', { name: /Pagina următoare/u }))
    expect(last()).toMatchObject({ page: 3 })
    fireEvent.click(screen.getByRole('button', { name: /Data/u }))
    expect(last()).toMatchObject({ sort: 'date_desc', page: 1 })
  })

  it('opens on the page and order the address holds', () => {
    render(<Records query={queryOf({ tip: 'directe' })} initial={{ sort: 'date_desc', page: 3 }} />)
    expect(last()).toMatchObject({ sort: 'date_desc', page: 3 })
    expect(screen.getByText(/51–75 din/u)).toBeTruthy()
  })

  it('orders by date on a phone too, where the date column is hidden', () => {
    render(<Records query={queryOf({ tip: 'directe' })} />)
    const newest = screen.getByRole('button', { name: /Cele mai noi/u })
    expect(newest.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(newest)
    expect(last()).toMatchObject({ sort: 'date_desc', page: 1 })
    expect(screen.getByRole('button', { name: /Cele mai noi/u }).getAttribute('aria-pressed')).toBe('true')
    // A toggle: pressed again, back to the largest first.
    fireEvent.click(screen.getByRole('button', { name: /Cele mai noi/u }))
    expect(last()).toMatchObject({ sort: 'value_desc', page: 1 })
    expect(screen.getByRole('columnheader', { name: /Înregistrarea/u })).toBeTruthy()
  })

  it('says a shared page past the list’s end, with the way back — never an empty selection', () => {
    // Buyer 4317770 and supplier 35469698 in 2025: two records, and an address at page 2.
    records.data = { total: 2, abstained: false, rows: [] }
    render(<Records query={queryOf({ tip: 'directe' })} initial={{ sort: 'value_desc', page: 2 }} />)
    expect(screen.queryByText(/Nicio înregistrare/u)).toBeNull()
    expect(screen.getByText(/Pagina 2 e după sfârșitul listei/u)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Mergi la prima pagină/u }))
    expect(last()).toMatchObject({ sort: 'value_desc', page: 1 })
  })

  it('stops at the last page of the total', () => {
    records.data = { total: 25, abstained: false, rows: records.data!.rows }
    render(<Records query={queryOf({ tip: 'directe' })} />)
    expect(screen.queryByRole('button', { name: /Pagina următoare/u })).toBeNull()
  })

  it('says the figures abstain instead of showing an empty list', () => {
    records.data = { total: null, abstained: true, rows: [] }
    render(<Records query={queryOf({ tip: 'directe' })} />)
    expect(screen.getByText(/Lista nu se arată/u)).toBeTruthy()
  })

  it('lists nothing while the cutoff is unread, and its retry reads the cutoff again', () => {
    const failed = { ...answer, cutoff: null, cutoffFailed: true } as unknown as Answer
    render(<Records query={queryOf({ tip: 'directe' })} answer={failed} />)
    expect(screen.getByText(/Lista nu s-a putut citi acum/u)).toBeTruthy()
    expect(screen.queryAllByRole('row')).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: /Încearcă din nou/u }))
    expect(records.retry).toHaveBeenCalledTimes(1)
  })

  it('where the spend gate withholds the money, lists newest first and offers no value order', () => {
    // Contracts, 2025-06 to 2026-05 on dev: the API refuses `value_desc` (DA-008), the read falls back to the newest
    // first, and the API serves no row's value there.
    records.data = { total: 60, abstained: false, rows: records.data!.rows.map((entry) => ({ ...entry, value: null })), valueOrderWithheld: true }
    render(<Records query={queryOf({ tip: 'contracte' })} />)
    expect(screen.queryByRole('button', { name: /Valoare/u })).toBeNull()
    expect(screen.queryByRole('button', { name: /Cele mai noi/u })).toBeNull()
    expect(screen.getByRole('columnheader', { name: /Data/u }).getAttribute('aria-sort')).toBe('descending')
    expect(screen.getByRole('columnheader', { name: /Valoare/u }).getAttribute('aria-sort')).toBe('none')
    // Paging keeps the address's order: the next page is asked as the first was, and falls back the same way.
    fireEvent.click(screen.getByRole('button', { name: /Pagina următoare/u }))
    expect(last()).toMatchObject({ sort: 'value_desc', page: 2 })
  })

  it('offers no value order on a page opened newest first where the figures say the money is withheld', () => {
    // `ordine=data`: the list is never refused, so the figures' verdict is what says the gate abstains.
    records.data = { total: 60, abstained: false, rows: records.data!.rows.map((entry) => ({ ...entry, value: null })) }
    const gated = { ...answer, figures: { data: { now: { awardedWithheld: true }, before: null }, isError: false, retry: vi.fn() } } as unknown as Answer
    render(<Records query={queryOf({ tip: 'contracte' })} answer={gated} initial={{ sort: 'date_desc', page: 1 }} />)
    expect(last()).toMatchObject({ sort: 'date_desc', page: 1 })
    expect(screen.queryByRole('button', { name: /Valoare/u })).toBeNull()
    expect(screen.queryByRole('button', { name: /Cele mai noi/u })).toBeNull()
  })

  it('offers a value order only once the figures say the money is served, and never on a failed read', () => {
    const figures = (data: unknown, isError = false) => ({ ...answer, figures: { data, isError, retry: vi.fn() } }) as unknown as Answer
    const valueButton = () => screen.queryByRole('button', { name: /Valoare/u })
    // The rows arrive before the verdict: nothing offered yet; the verdict says served: offered.
    const { rerender, unmount } = render(<Records query={queryOf({ tip: 'directe' })} answer={figures(undefined)} initial={{ sort: 'date_desc', page: 1 }} />)
    expect(valueButton()).toBeNull()
    rerender(<Records query={queryOf({ tip: 'directe' })} answer={figures({ now: { awardedWithheld: false }, before: null })} />)
    expect(valueButton()).toBeTruthy()
    // The verdict says withheld: no longer offered.
    rerender(<Records query={queryOf({ tip: 'directe' })} answer={figures({ now: { awardedWithheld: true }, before: null })} />)
    expect(valueButton()).toBeNull()
    unmount()
    // A failed refetch keeping a served verdict, or figures with no verdict at all: not offered.
    const { unmount: second } = render(<Records query={queryOf({ tip: 'directe' })} answer={figures({ now: { awardedWithheld: false }, before: null }, true)} initial={{ sort: 'date_desc', page: 1 }} />)
    expect(valueButton()).toBeNull()
    // The phone's order: said as newest first, with no toggle back to a value order not offered.
    expect(screen.queryByRole('button', { name: /Cele mai noi/u })).toBeNull()
    expect(screen.getByText(/Cele mai noi/u)).toBeTruthy()
    second()
    render(<Records query={queryOf({ tip: 'directe' })} answer={figures({ now: {}, before: null })} initial={{ sort: 'date_desc', page: 1 }} />)
    expect(valueButton()).toBeNull()
  })

  it('keeps the phone’s way to the newest first on a value-ordered list while the verdict is unknown', () => {
    const pending = { ...answer, figures: { data: undefined, isError: false, retry: vi.fn() } } as unknown as Answer
    render(<Records query={queryOf({ tip: 'directe' })} answer={pending} />)
    expect(screen.getByRole('columnheader', { name: /Valoare/u }).getAttribute('aria-sort')).toBe('descending')
    fireEvent.click(screen.getByRole('button', { name: /Cele mai noi/u }))
    expect(last()).toMatchObject({ sort: 'date_desc', page: 1 })
    // Newest first now, and no way back to a value order not yet offered.
    expect(screen.queryByRole('button', { name: /Cele mai noi/u })).toBeNull()
  })

  it('orders frameworks by date only and shows no ceiling as a value', () => {
    render(<Records query={queryOf({ tip: 'acorduri' })} />)
    expect(last()).toMatchObject({ sort: 'date_desc' })
    expect(screen.queryByRole('button', { name: /Cele mai noi/u })).toBeNull()
    expect(screen.queryByText(/100/u)).toBeNull()
    expect(screen.queryByText(/câștigat în asociere/u)).toBeNull()
  })

  it('says under the contracts, and only there, that a joint win is one row', () => {
    render(<Records query={queryOf({ tip: 'contracte' })} />)
    expect(screen.getByText(/un contract câștigat în asociere apare o singură dată/u)).toBeInTheDocument()
  })
})

describe('AnswerRecords past the first page (owner, 1 December 2026)', () => {
  const signIn = () => screen.queryByTestId('sign-in-to-see-more')

  it('shows a reader not signed in the first page, and the way to sign in where the next page was', () => {
    auth.value = ANONYMOUS
    render(<Records query={queryOf({ tip: 'directe' })} />)
    expect(last()).toMatchObject({ page: 1 })
    expect(within(signIn()!).getByRole('button', { name: 'Autentifică-te pentru a vedea mai mult' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Pagina următoare/u })).toBeNull()
    // The rows stay.
    expect(within(screen.getAllByRole('rowgroup')[1]!).getAllByRole('row')).toHaveLength(25)
  })

  it('reads the first page for an address that asks a later one, until the reader is known to be signed in', () => {
    auth.value = ANONYMOUS
    const { rerender } = render(<Records query={queryOf({ tip: 'directe' })} initial={{ sort: 'date_desc', page: 3 }} />)
    expect(last()).toMatchObject({ sort: 'date_desc', page: 1 })
    expect(screen.getByText(/1–25 din/u)).toBeTruthy()
    auth.value = PENDING
    rerender(<Records query={queryOf({ tip: 'directe' })} initial={{ sort: 'date_desc', page: 3 }} />)
    expect(last()).toMatchObject({ page: 1 })
    auth.value = SIGNED_IN
    rerender(<Records query={queryOf({ tip: 'directe' })} initial={{ sort: 'date_desc', page: 3 }} />)
    expect(last()).toMatchObject({ sort: 'date_desc', page: 3 })
    expect(screen.getByText(/51–75 din/u)).toBeTruthy()
  })

  it('moves nothing on while the reader is not known yet, and offers no sign-in either', () => {
    auth.value = PENDING
    render(<Records query={queryOf({ tip: 'directe' })} />)
    expect(screen.getByRole('button', { name: /Pagina următoare/u })).toBeDisabled()
    expect(signIn()).toBeNull()
  })

  it('offers nothing on a list that fits its first page', () => {
    auth.value = ANONYMOUS
    records.data = { total: 25, abstained: false, rows: records.data!.rows }
    render(<Records query={queryOf({ tip: 'directe' })} />)
    expect(signIn()).toBeNull()
  })

  it('offers a refused later page the sign-in again and the first page, never a retry', () => {
    records.data = undefined
    records.error = new ApiAuthRequiredError()
    render(<Records query={queryOf({ tip: 'directe' })} initial={{ sort: 'value_desc', page: 2 }} />)
    expect(within(signIn()!).getByRole('button', { name: 'Autentifică-te din nou pentru a vedea mai mult' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Încearcă din nou/u })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Mergi la prima pagină/u }))
    expect(last()).toMatchObject({ page: 1 })
  })
})
