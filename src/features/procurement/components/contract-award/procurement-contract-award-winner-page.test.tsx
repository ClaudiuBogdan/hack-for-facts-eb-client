import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import { ApiAuthRequiredError } from '@/lib/api/auth-required'
import type { AuthContextValue } from '@/lib/auth/auth-store'
import { createTestQueryClient } from '@/test/test-utils'
import type { ProcurementContractAwardWinnerSearch } from '@/schemas/procurement-contract-award-winner'
import { mapWinnerContractAwards } from '../../lib/contract-award-model'
import { rawWinnerAwards, WINNER_CODE } from '../../lib/contract-award.fixture'
import { ProcurementContractAwardWinnerPage } from './procurement-contract-award-winner-page'

const navigate = vi.hoisted(() => vi.fn(() => Promise.resolve()))
const language = vi.hoisted(() => ({ locale: 'ro' }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, params, search, ...props }: { readonly children: ReactNode; readonly to: string; readonly params?: Record<string, string>; readonly search?: unknown }) => {
    let href = to
    for (const [key, value] of Object.entries(params ?? {})) href = href.replace(`$${key}`, value)
    return (
      <a href={href} data-search={JSON.stringify(search ?? {})} {...props}>
        {children}
      </a>
    )
  },
  useMatches: ({ select }: { readonly select: (matches: readonly unknown[]) => unknown }) => select([{ context: language }]),
  useNavigate: () => navigate,
  useRouter: () => ({ routesById: {}, state: { matches: [] } }),
}))

const read = vi.hoisted(() => vi.fn())
vi.mock('../../api/procurement-contract-award-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/procurement-contract-award-api')>()),
  fetchWinnerContractAwards: (...args: unknown[]) => read(...args),
}))
vi.mock('@/lib/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/utils')>()), getUserLocale: () => 'ro' }))
// The reader as the browser knows it: signed in unless a case says otherwise (owner, 1 December 2026: later pages are a signed-in reader's).
const SIGNED_IN: AuthContextValue = { isEnabled: true, isLoaded: true, isSignedIn: true, user: { id: 'reader' }, signOut: async () => {} }
const ANONYMOUS: AuthContextValue = { isEnabled: true, isLoaded: true, isSignedIn: false, user: null, signOut: async () => {} }
const auth = vi.hoisted(() => ({ value: null as unknown }))
vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useOptionalAuth: () => auth.value,
  AuthSignInButton: ({ children }: { readonly children?: ReactNode }) => <>{children}</>,
}))

const { CaRecordsOffError } = await import('../../api/procurement-contract-award-api')

function page(search: ProcurementContractAwardWinnerSearch = {}, cui = WINNER_CODE) {
  return (
    <QueryClientProvider client={createTestQueryClient()}>
      <TooltipProvider>
        <ProcurementContractAwardWinnerPage cui={cui} search={search} />
      </TooltipProvider>
    </QueryClientProvider>
  )
}

const found = (raw = rawWinnerAwards()) => ({ kind: 'found' as const, awards: mapWinnerContractAwards(raw) })

/** The search a navigation wrote, from the updater the page passed. */
function lastSearch(previous: Record<string, unknown>): Record<string, unknown> {
  const call = navigate.mock.calls[navigate.mock.calls.length - 1] as unknown as [{ readonly search: (previous: Record<string, unknown>) => Record<string, unknown> }]
  return call[0].search(previous)
}

/** A winner code's contract awards (KB0Z): the list an off-gate registry-named company links to. */
describe('ProcurementContractAwardWinnerPage', () => {
  beforeEach(() => {
    language.locale = 'ro'
    auth.value = SIGNED_IN
    navigate.mockClear()
    read.mockReset()
    read.mockImplementation(() => new Promise(() => undefined))
  })
  afterEach(cleanup)

  it('names the company as the API serves it, counts its awards, and lists each with its buyer', async () => {
    read.mockResolvedValue(found())
    render(page())
    expect(await screen.findByRole('heading', { name: 'CONSTRUCT TEST SRL' })).toBeInTheDocument()
    expect(read.mock.calls[0]?.[0]).toEqual({ code: WINNER_CODE, year: null, sort: 'awardDayDesc', page: 1 })
    expect(document.body).toHaveTextContent('2 contracte atribuite câștigate din 2021 încoace, 2 cu valoare publicată.')
    const hrefs = screen.getAllByRole('link').map((link) => link.getAttribute('href'))
    expect(hrefs).toContain('/procurement/contract-awards/e_licitatie:ca:100234:550011')
    expect(hrefs).toContain('/procurement/institutions/4364446')
    // A person buyer by its masked name, with no link; outside the gate, no supplier's page.
    expect(document.body).toHaveTextContent('Maria I*** (CUI 30111299)')
    expect(hrefs.some((href) => href?.includes('/procurement/suppliers/'))).toBe(false)
    expect(document.body).toHaveTextContent('în asociere')
  })

  it('fits a phone: what runs past the frame is clipped, so an unbroken name breaks inside it', async () => {
    const name = 'A'.repeat(60)
    read.mockResolvedValue(found(rawWinnerAwards({ summary: { winner: { order: null, displayKind: 'company', fiscalCode: WINNER_CODE, name, disclosed: false } } })))
    const { container } = render(page())
    expect(await screen.findByRole('heading', { name })).toHaveClass('[overflow-wrap:anywhere]')
    // The frame holds the head and the list.
    expect(container.firstElementChild).toHaveClass('relative', 'w-full', 'overflow-x-clip')
    expect(container.firstElementChild).toContainElement(screen.getAllByRole('listitem')[0]!)
  })

  it('links a company in the direct purchases’ gate to its supplier’s page too', async () => {
    read.mockResolvedValue(found(rawWinnerAwards({ summary: { winner: { order: null, displayKind: 'company', fiscalCode: WINNER_CODE, name: 'CONSTRUCT TEST SRL', disclosed: true } } })))
    render(page({ year: 2024 }))
    expect(await screen.findByRole('link', { name: 'Achizițiile directe ale firmei' })).toHaveAttribute('href', `/procurement/suppliers/${WINNER_CODE}`)
    expect(read.mock.calls[0]?.[0]).toMatchObject({ year: 2024 })
  })

  it('opens the supplier’s page on the year shown, when that page has it', async () => {
    const disclosed = found(rawWinnerAwards({ summary: { winner: { order: null, displayKind: 'company', fiscalCode: WINNER_CODE, name: 'CONSTRUCT TEST SRL', disclosed: true } } }))
    for (const [year, search] of [[2017, '{}'], [2018, '{"year":2018}']] as const) {
      read.mockResolvedValue(disclosed)
      const { unmount } = render(page({ year }))
      expect(await screen.findByRole('link', { name: 'Achizițiile directe ale firmei' })).toHaveAttribute('data-search', search)
      unmount()
    }
  })

  it('keeps an English reader in English on every way out of the page', async () => {
    language.locale = 'en'
    read.mockResolvedValue(
      found(rawWinnerAwards({ summary: { winner: { order: null, displayKind: 'company', fiscalCode: WINNER_CODE, name: 'CONSTRUCT TEST SRL', disclosed: true } } })),
    )
    render(page())
    await screen.findByRole('link', { name: 'Achizițiile directe ale firmei' })
    const inner = [...document.querySelectorAll<HTMLAnchorElement>('a[href^="/"]')]
    expect(inner.length).toBeGreaterThan(3)
    expect(inner.filter((link) => !link.dataset['search']?.includes('"lang":"en"'))).toEqual([])
  })

  it('shows nothing of one company on the way to another code, nor of a year on the way to the next', async () => {
    const client = createTestQueryClient()
    const at = (cui: string, search: ProcurementContractAwardWinnerSearch = {}) => (
      <QueryClientProvider client={client}>
        <TooltipProvider>
          <ProcurementContractAwardWinnerPage cui={cui} search={search} />
        </TooltipProvider>
      </QueryClientProvider>
    )
    read.mockResolvedValueOnce(found())
    const { rerender } = render(at(WINNER_CODE))
    expect(await screen.findByRole('heading', { name: 'CONSTRUCT TEST SRL' })).toBeInTheDocument()
    read.mockImplementation(() => new Promise(() => undefined))
    rerender(at('30111222'))
    expect(read).toHaveBeenLastCalledWith({ code: '30111222', year: null, sort: 'awardDayDesc', page: 1 }, expect.anything())
    expect(screen.queryByText('CONSTRUCT TEST SRL')).toBeNull()
    expect(screen.queryByText('Reabilitare școala gimnazială nr. 2')).toBeNull()
    rerender(at(WINNER_CODE, { year: 2024 }))
    expect(screen.queryByText('CONSTRUCT TEST SRL')).toBeNull()
    read.mockResolvedValueOnce({ kind: 'missing' })
    rerender(at('30111223'))
    expect(await screen.findByText('Nu sunt contracte atribuite de arătat')).toBeInTheDocument()
    expect(screen.queryByText('CONSTRUCT TEST SRL')).toBeNull()
  })

  it('says one „none" for any code the API refuses, and the switch off apart from it', async () => {
    read.mockResolvedValue({ kind: 'missing' })
    render(page({}, '30111222'))
    expect(await screen.findByText('Nu sunt contracte atribuite de arătat')).toBeInTheDocument()
    expect(document.body).toHaveTextContent('Pentru codul 30111222 nu avem o listă publicată de contracte atribuite.')
    expect(screen.queryByRole('heading')).toBeNull()
    cleanup()
    read.mockRejectedValue(new CaRecordsOffError())
    render(page())
    expect(await screen.findByText('Contractele atribuite nu sunt disponibile acum')).toBeInTheDocument()
  })

  it('takes its first year from the answer’s floor: the years offered, the lede, and a year before it said not published', async () => {
    const floored = (floor: string, overrides: Parameters<typeof rawWinnerAwards>[0] = {}) => {
      const raw = rawWinnerAwards(overrides)
      return found({ ...raw, summary: { ...raw.summary, window: { ...raw.summary.window, floor } } })
    }
    read.mockResolvedValue(floored('2018-01-01'))
    render(page())
    await waitFor(() => expect(document.body).toHaveTextContent('din 2018 încoace'))
    cleanup()
    read.mockResolvedValue(floored('2021-01-01', { rows: [], summary: { recordCount: 0, valuedCount: 0 }, records: { total: 0 } }))
    render(page({ year: 2019 }))
    await waitFor(() => expect(document.body).toHaveTextContent(/Contractele atribuite înainte de .*2021 nu sunt încă publicate\./u))
    expect(document.body).not.toHaveTextContent('Niciun contract atribuit câștigat în 2019')
    cleanup()
    // A year the floor cuts (a floor not on 1 January): its counts, and the rest said not published yet.
    read.mockResolvedValue(floored('2021-07-01'))
    render(page({ year: 2021 }))
    await waitFor(() => expect(document.body).toHaveTextContent(/câștigate în 2021, .*\. Contractele atribuite înainte de .*2021 nu sunt încă publicate\./u))
  })

  it('marks the year in progress as incomplete among the years offered', async () => {
    read.mockResolvedValue(found(rawWinnerAwards({})))
    render(page())
    // The years are offered once the list's first day is known.
    await waitFor(() => expect(document.body).toHaveTextContent('încoace'))
    fireEvent.keyDown(screen.getByRole('combobox', { name: /Perioada/u }), { key: 'ArrowDown' })
    const options = (await screen.findAllByRole('option')).map((option) => option.textContent)
    expect(options.filter((text) => text?.includes('incomplet'))).toEqual([expect.stringMatching(/^2026/u)])
  })

  it('says a year with no awards as such, and writes the order to the URL starting from its first page', async () => {
    read.mockResolvedValue(found(rawWinnerAwards({ rows: [], summary: { recordCount: 0, valuedCount: 0 }, records: { total: 0 } })))
    render(page({ year: 2023, pagina: 2 }))
    await waitFor(() => expect(document.body).toHaveTextContent('Niciun contract atribuit câștigat în 2023.'))
    fireEvent.click(screen.getByRole('radio', { name: 'Cele mai mari' }))
    expect(lastSearch({ year: 2023, pagina: 2 })).toEqual({ year: 2023, ordine: 'valoare', pagina: undefined })
  })

  it('reads a reader not signed in the first page whatever page the address asks, the way to sign in where the next page was (owner, 1 December 2026)', async () => {
    auth.value = ANONYMOUS
    read.mockResolvedValue(found(rawWinnerAwards({ records: { total: 45, hasMore: true } })))
    render(page({ pagina: 3 }))
    expect(await screen.findByText('Pagina 1 din 3')).toBeInTheDocument()
    expect(read.mock.calls.map(([request]) => (request as { readonly page: number }).page)).toEqual([1])
    expect(screen.getByRole('button', { name: 'Autentifică-te pentru a vedea mai mult' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Înainte/ })).toBeNull()
    expect(document.body).toHaveTextContent('Servicii de deszăpezire')
  })

  it('reads a signed-in reader the page the address asks, and pages on', async () => {
    read.mockResolvedValue(found(rawWinnerAwards({ records: { page: 2, total: 45, hasMore: true } })))
    render(page({ pagina: 2 }))
    expect(await screen.findByText('Pagina 2 din 3')).toBeInTheDocument()
    expect(read.mock.calls[0]?.[0]).toMatchObject({ page: 2 })
    expect(screen.queryByTestId('sign-in-to-see-more')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Înainte/ }))
    expect(lastSearch({ pagina: 2 })).toEqual({ pagina: 3 })
  })

  it('offers a later page the API refused the sign-in again and the first page, never a retry', async () => {
    read.mockRejectedValue(new ApiAuthRequiredError())
    render(page({ pagina: 2 }))
    expect(await screen.findByRole('button', { name: 'Autentifică-te din nou pentru a vedea mai mult' })).toBeInTheDocument()
    expect(read).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('button', { name: /Încearcă din nou/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Înapoi la prima pagină' }))
    expect(lastSearch({ pagina: 2 })).toEqual({ pagina: undefined })
  })
})
