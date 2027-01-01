import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { i18n } from '@lingui/core'
import { GraphQLRequestError } from '@/lib/graphql/graphql-client'
import { createTestQueryClient, fireEvent, render, screen, waitFor, within } from '@/test/test-utils'
import { NgoFinderPage } from './finder-page'
import { FinderExportError } from './finder-api'
import { finderPage, finderRow, incomeOf, signalsOf } from './test/fixtures'

const api = vi.hoisted(() => ({ fetchFinderPage: vi.fn(), fetchFinderCsv: vi.fn() }))
vi.mock('./finder-api', async (importOriginal) => ({ ...(await importOriginal<object>()), ...api }))
vi.mock('@/config/env', () => ({ getApiBaseUrl: () => 'https://api.example.com', isNgoFinderAvailable: () => true, env: {} }))
vi.mock('@/lib/auth', () => ({ useOptionalAuth: () => ({ isEnabled: true, isLoaded: true, isSignedIn: true, user: { id: 'u1' }, signOut: async () => {} }) }))
vi.mock('@/features/statistics/lib/format', () => ({ activeNumberLocale: () => 'ro-RO' }))
vi.mock('@/hooks/useGeoJson', () => ({ useGeoJsonData: () => ({ data: undefined, isError: false, refetch: vi.fn() }) }))
const navigate = vi.hoisted(() => vi.fn())
vi.mock('@tanstack/react-router', () => ({
  useHydrated: () => true,
  useNavigate: () => navigate,
  Link: ({ children, to, params: _params, search: _search, resetScroll: _reset, ...props }: { readonly children: ReactNode; readonly to: string; readonly params?: unknown; readonly search?: unknown; readonly resetScroll?: unknown }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}))

i18n.load('ro', {})
i18n.activate('ro')

const show = (search: Record<string, unknown> = {}) => render(<NgoFinderPage search={search} />, { queryClient: createTestQueryClient() })
/** The address the last change asks for, from the one given. */
const addressAfter = (previous: Record<string, unknown>) => navigate.mock.lastCall![0].search(previous)

/** Opens the file's panel, once there is a list to put in it. */
async function openExport(): Promise<HTMLElement> {
  await screen.findByRole('link', { name: 'ASOCIATIA EXEMPLU VERDE' })
  fireEvent.click(screen.getByRole('button', { name: 'Exportă CSV' }))
  return screen.findByRole('dialog')
}

beforeEach(() => {
  navigate.mockReset()
  api.fetchFinderPage.mockReset()
  api.fetchFinderCsv.mockReset()
  api.fetchFinderPage.mockResolvedValue(finderPage([finderRow()]))
  Element.prototype.scrollIntoView = vi.fn()
})

describe('the finder’s page', () => {
  it('asks the API what the address says, and says it in the headline', async () => {
    show({ county: 'CLUJ', neighbours: 'yes', activity: 'active,probably_active', income: '100k-1m', trend: 'rising' })
    expect(await screen.findByRole('link', { name: 'ASOCIATIA EXEMPLU VERDE' })).toBeInTheDocument()
    expect(api.fetchFinderPage.mock.lastCall?.[0]).toEqual({
      filter: { countyCode: { eq: 'CJ' }, income: { gte: '100000', lte: '999999.99' }, incomeTrend: { eq: 'rising' }, activity: { in: ['active', 'probably_active'] } },
      includeNeighbours: true,
    })
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'ONG-urile din județul Cluj și din județele vecine, active sau probabil active, cu venituri între 100.000 și 1 milion de lei, cu venituri în creștere',
    )
    fireEvent.click(screen.getByRole('button', { name: 'Scoate „și din județele vecine”' }))
    // Made to the address as it is by then: another level was chosen while the page still showed the two.
    expect(addressAfter({ lang: 'en', county: 'CLUJ', neighbours: 'yes', activity: 'unclear', income: '100k-1m', trend: 'rising' })).toEqual({
      lang: 'en',
      county: 'CLUJ',
      activity: 'unclear',
      income: '100k-1m',
      trend: 'rising',
    })
  })

  it('shows each level’s facts with their source, and the tax office’s word beside the level', async () => {
    api.fetchFinderPage.mockResolvedValue(
      finderPage([
        finderRow({
          activity: 'probably_active',
          incomeTrend: null,
          income: incomeOf({ 2024: '88000' }, true),
          signals: [...signalsOf('registered', 'none_served', 'income_flagged', 'tax_inactive')],
          conflicts: ['locality'],
        }),
      ]),
    )
    show()
    const row = (await screen.findByRole('link', { name: 'ASOCIATIA EXEMPLU VERDE' })).closest('tr')!
    expect(within(row).getAllByText('ANAF: declarată inactivă').length).toBeGreaterThan(0)
    expect(within(row).getAllByRole('img', { name: 'de verificat' }).length).toBeGreaterThan(0)
    fireEvent.click(within(row).getAllByRole('button', { name: 'Probabil activă' })[0]!)
    const facts = await screen.findByRole('dialog')
    expect(facts).toHaveTextContent('Situația financiară pe 2025nu o avem')
    expect(facts).toHaveTextContent('Situația financiară pe 2024venituri de verificat')
    expect(facts).toHaveTextContent('Intrările din registru ale organizației nu se potrivesc la: localitatea.')
    // The tax office gives no page a reader can open: its name, unlinked.
    expect(within(facts).queryByRole('link', { name: 'ANAF' })).toBeNull()
    expect(within(facts).getByRole('link', { name: 'Registrul național ONG' })).toHaveAttribute('href', 'https://rnong.just.ro/registru-ong')
  })

  it('never links an address meant for programs', async () => {
    const signals = signalsOf('registered', 'income_above_zero', 'none_served', 'tax_active').map((signal) => ({ ...signal, sourceUrl: 'https://webservicesp.anaf.ro/bilant?an=2025' }))
    api.fetchFinderPage.mockResolvedValue(finderPage([finderRow({ signals })]))
    show()
    fireEvent.click((await screen.findAllByRole('button', { name: 'Activă' }))[0]!)
    expect(within(await screen.findByRole('dialog')).queryAllByRole('link')).toHaveLength(0)
  })

  it('says how many organisations match, how many have no clear county, and how active they are', async () => {
    api.fetchFinderPage.mockResolvedValue(
      finderPage([finderRow()], {
        totalCount: 4321,
        unclearCountyCount: 34,
        counts: {
          county: [{ value: 'CJ', count: 4321 }],
          category: [{ value: 'association', count: 4000 }, { value: null, count: 321 }],
          status: [{ value: 'Inregistrat', count: 4321 }],
          activity: [{ value: 'active', count: 1000 }, { value: 'inactive', count: 3321 }],
          relation: null,
        },
      }),
    )
    show({ county: 'CLUJ' })
    expect(await screen.findByText('4.321 de organizații')).toBeInTheDocument()
    expect(screen.getByText(/Alte 34 se potrivesc/)).toBeInTheDocument()
    const figures = screen.getByRole('region', { name: 'Cifre-cheie' })
    expect(within(figures).getByText('1.000')).toBeInTheDocument()
    // Most unclear ones are a link we have not made: said at their number, not found out behind a row.
    expect(figures).toHaveTextContent('Neclare0,0%, de obicei fiindcă nu am legat încă un CIF')
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Organizații', 'Pe forme', 'Pe stări'])
    fireEvent.click(screen.getByRole('tab', { name: 'Pe forme' }))
    expect(within(screen.getByRole('tabpanel')).getByRole('button', { name: /Asociații/ })).toBeInTheDocument()
  })

  it('counts only the levels asked for, and says the whole question in the pinned bar', async () => {
    show({ county: 'CLUJ', neighbours: 'yes', activity: 'active,unclear' })
    await screen.findByRole('link', { name: 'ASOCIATIA EXEMPLU VERDE' })
    expect(within(screen.getByRole('region', { name: 'Cifre-cheie' })).getAllByRole('term').map((term) => term.textContent)).toEqual([expect.stringMatching(/^Active/), expect.stringMatching(/^Neclare/)])
    expect(within(screen.getByRole('navigation', { name: 'Starea în registru' })).getByText('ONG-urile din județul Cluj și din județele vecine, active sau neclare')).toBeInTheDocument()
  })

  it('offers the map of the counties for the whole country, not for a county and its neighbours', async () => {
    const { unmount } = show({ by: 'judet', view: 'map' })
    await screen.findByText(/^1 organizație$/)
    expect(screen.getByRole('button', { name: 'Hartă' })).toHaveAttribute('aria-pressed', 'true')
    unmount()

    show({ county: 'CLUJ', neighbours: 'yes', by: 'judet', view: 'map' })
    await screen.findByText(/^1 organizație$/)
    expect(screen.getByRole('tab', { name: 'Pe județe' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.queryByRole('button', { name: 'Hartă' })).toBeNull()
    expect(within(screen.getByRole('tabpanel')).getByRole('table')).toBeInTheDocument()
  })

  it('says what puts an organisation on the one level asked for, under the count', async () => {
    show({ county: 'CLUJ', activity: 'unclear' })
    await screen.findByRole('link', { name: 'ASOCIATIA EXEMPLU VERDE' })
    // One level alone has no row of figures: the count is its figure.
    expect(screen.queryByRole('region', { name: 'Cifre-cheie' })).toBeNull()
    expect(within(screen.getByRole('region', { name: 'Răspunsul' })).getByText('Neclare: de obicei fiindcă nu am legat încă un CIF')).toBeInTheDocument()
  })

  it('says it also when the one level has no organisation here', async () => {
    api.fetchFinderPage.mockResolvedValue(finderPage([], { totalCount: 0 }))
    show({ county: 'CLUJ', activity: 'inactive' })
    expect(await screen.findByText('Inactive: dizolvate, în lichidare sau radiate')).toBeInTheDocument()
  })

  it('says a missing link only where the question can find organisations without a CIF', async () => {
    show({ income: 'zero' })
    await screen.findByRole('link', { name: 'ASOCIATIA EXEMPLU VERDE' })
    const figures = screen.getByRole('region', { name: 'Cifre-cheie' })
    expect(figures).toHaveTextContent('nu avem date suficiente')
    expect(figures).not.toHaveTextContent('nu am legat')
  })

  it('says of an organisation without income that the last two years show none, not every year', async () => {
    const signals = [...signalsOf('registered', 'income_zero', 'income_zero', 'tax_not_known')]
    api.fetchFinderPage.mockResolvedValue(finderPage([finderRow({ activity: 'unclear', activityReason: 'no_income', income: incomeOf({ 2025: '0', 2024: '0', 2023: '1450' }), incomeTrend: 'falling', signals })]))
    show()
    fireEvent.click((await screen.findAllByRole('button', { name: 'Neclară' }))[0]!)
    expect(await screen.findByRole('dialog')).toHaveTextContent('Situațiile financiare pe care le avem din ultimii doi ani nu au venituri peste zero.')
  })

  it('keeps the API’s own words for a withheld name off the page', async () => {
    api.fetchFinderPage.mockResolvedValue(finderPage([finderRow({ nameWithheld: true, name: '[name pending verification]' })]))
    show()
    expect(await screen.findByRole('link', { name: 'Nume în curs de verificare' })).not.toHaveAttribute('title')
  })

  it('reads on to a far page even when every answer comes at once', async () => {
    api.fetchFinderPage.mockImplementation((_selection: unknown, { after }: { readonly after: string | null }) => {
      const from = Number(after ?? 0)
      const rows = Array.from({ length: 100 }, (_, index) => finderRow({ id: `g${from + index}`, name: `ASOCIATIA ${from + index}` }))
      return Promise.resolve(finderPage(rows, { totalCount: 1000, pageInfo: { hasNextPage: true, endCursor: String(from + 100) } }))
    })
    show({ page: 9 })
    expect(await screen.findByRole('link', { name: 'ASOCIATIA 200' })).toBeInTheDocument()
    expect(api.fetchFinderPage).toHaveBeenCalledTimes(3)
  })

  it.each([
    ['from the first page when the registry changed meanwhile, since its place in the list is gone', 'INVALID_INPUT', null],
    ['from where it stopped after any other failure', 'INTERNAL', 'c1'],
  ])('reads on %s', async (_case, code, after) => {
    const rows = Array.from({ length: 100 }, (_, index) => finderRow({ id: `g${index}` }))
    const first = finderPage(rows, { totalCount: 200, pageInfo: { hasNextPage: true, endCursor: 'c1' } })
    api.fetchFinderPage
      .mockResolvedValueOnce(first)
      .mockRejectedValueOnce(new GraphQLRequestError('Restart pagination.', { graphQLErrors: [{ message: 'Restart pagination.', extensions: { code } }] }))
      .mockResolvedValue(first)
    show({ page: 5 })
    fireEvent.click(await screen.findByRole('button', { name: 'Încearcă din nou' }))
    await waitFor(() => expect(api.fetchFinderPage.mock.calls[2]?.[1].after).toBe(after))
  })

  it('has no tabs and no figures where the API gives no counts', async () => {
    api.fetchFinderPage.mockResolvedValue(finderPage([finderRow()], { counts: null }))
    show()
    await screen.findByRole('link', { name: 'ASOCIATIA EXEMPLU VERDE' })
    expect(screen.getAllByRole('tab')).toHaveLength(1)
    expect(screen.queryByRole('region', { name: 'Cifre-cheie' })).toBeNull()
  })

  it('says that a filter of the link was not used, without showing it back', async () => {
    show({ cui: Number('1'.repeat(11)) })
    fireEvent.click(await screen.findByRole('button', { name: '1 atenționare' }))
    expect(await screen.findByText('Unele filtre din acest link nu au fost aplicate.')).toBeInTheDocument()
    expect(document.body.textContent).not.toContain('1'.repeat(11))
  })

  it('shows the six groups at first, says how many there are and what they are, and hides them with one click', async () => {
    api.fetchFinderPage.mockResolvedValue(finderPage([finderRow({ outOfFocus: 'hunting_fishing' }), finderRow({ id: 'g2', name: 'FUNDATIA EXEMPLU' })], { totalCount: 4321, outOfFocusCount: 1234 }))
    show({ county: 'CLUJ' })
    const row = (await screen.findByRole('link', { name: 'ASOCIATIA EXEMPLU VERDE' })).closest('tr')!
    // What the mark rests on is said; the page never says that it is one.
    expect(row).toHaveTextContent('grup după tip sau nume: vânătoare și pescuit')
    expect(screen.getByRole('link', { name: 'FUNDATIA EXEMPLU' }).closest('tr')).not.toHaveTextContent('grup')
    const answer = screen.getByRole('region', { name: 'Răspunsul' })
    expect(answer).toHaveTextContent(
      '1.234 par, după tipul din registru sau după nume, din unul dintre cele șase grupuri aparte: culte și asociații religioase, vânătoare și pescuit, dezvoltare intercomunitară, ajutor reciproc, crescători și cultivatori, proprietari și chiriași.',
    )
    expect(api.fetchFinderPage.mock.lastCall?.[0]).toEqual({ filter: { countyCode: { eq: 'CJ' } }, includeNeighbours: false })
    const hide = within(answer).getByRole('button', { name: 'Ascunde-le' })
    expect(hide).toHaveAccessibleDescription(/^1\.234 par.*proprietari și chiriași\./u)
    fireEvent.click(hide)
    expect(addressAfter({ county: 'CLUJ' })).toEqual({ county: 'CLUJ', groups: 'hidden' })
  })

  it('keeps the switch, and the focus on it, while the list without the groups is read', async () => {
    const queryClient = createTestQueryClient()
    api.fetchFinderPage.mockResolvedValueOnce(finderPage([finderRow()], { outOfFocusCount: 7 })).mockReturnValue(new Promise(() => {}))
    const view = render(<NgoFinderPage search={{}} />, { queryClient })
    const button = await screen.findByRole('button', { name: 'Ascunde-le' })
    button.focus()
    view.rerender(<NgoFinderPage search={{ groups: 'hidden' }} />)
    // The same number, shown or hidden: known before the answer.
    expect(screen.getByText(/^Am ascuns 7 care par/u)).toBeInTheDocument()
    expect(button).toHaveFocus()
    expect(button).toHaveTextContent('Arată-le')
    // Another question's number is not this one's.
    view.rerender(<NgoFinderPage search={{ groups: 'hidden', county: 'CLUJ' }} />)
    expect(screen.queryByText(/care par/u)).toBeNull()
  })

  it('keeps the hidden groups counted, in the question and out of the file', async () => {
    api.fetchFinderPage.mockResolvedValue(finderPage([finderRow()], { outOfFocusCount: 1 }))
    api.fetchFinderCsv.mockRejectedValue(new Error('offline'))
    show({ groups: 'hidden' })
    fireEvent.click(within(await openExport()).getByRole('button', { name: 'Descarcă' }))
    await waitFor(() => expect(api.fetchFinderCsv.mock.lastCall?.[0]).toEqual({ filter: {}, includeNeighbours: false, hideOutOfFocus: true }))
    expect(api.fetchFinderPage.mock.lastCall?.[0]).toEqual({ filter: {}, includeNeighbours: false, hideOutOfFocus: true })
    expect(screen.getByRole('heading', { level: 1, hidden: true })).toHaveTextContent('fără grupurile aparte')
    expect(screen.getByText(/^Am ascuns una care pare/u)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Arată-le', hidden: true }))
    expect(addressAfter({ groups: 'hidden' })).toEqual({})
  })

  it('says nothing of the groups where there is none', async () => {
    show()
    await screen.findByRole('link', { name: 'ASOCIATIA EXEMPLU VERDE' })
    expect(document.body).not.toHaveTextContent('grupuri aparte')
  })

  it('says when the registry already has a newer export than the list', async () => {
    const page = finderPage([finderRow()])
    api.fetchFinderPage.mockResolvedValue({ ...page, snapshot: { ...page.snapshot, isCurrent: false } })
    show()
    fireEvent.click(await screen.findByRole('button', { name: '1 atenționare' }))
    expect(await screen.findByText('Registrul are deja un export mai nou; lista de aici nu îl folosește încă, ci pe cel din 20 septembrie 2026.')).toBeInTheDocument()
  })

  it('sets the filters from the panel, the neighbours only with a county', async () => {
    show()
    await screen.findByRole('link', { name: 'ASOCIATIA EXEMPLU VERDE' })
    fireEvent.click(screen.getByRole('button', { name: 'Filtre' }))
    const panel = await screen.findByRole('dialog')
    expect(within(panel).getByRole('button', { name: /Și județele vecine/ })).toBeDisabled()
    fireEvent.click(within(panel).getByRole('button', { name: /^Neclare/ }))
    expect(addressAfter({})).toEqual({ activity: 'unclear' })
    fireEvent.click(within(panel).getByRole('button', { name: /^Fără grupurile aparte.*vânătoare și pescuit/ }))
    expect(addressAfter({})).toEqual({ groups: 'hidden' })
    const code = within(panel).getByRole('textbox', { name: 'Codul de identificare fiscală' })
    fireEvent.change(code, { target: { value: '1'.repeat(11) } })
    fireEvent.submit(code)
    expect(within(panel).getByText('Un CIF are între 2 și 10 cifre.')).toBeInTheDocument()
    fireEvent.change(code, { target: { value: 'RO 1234 5678' } })
    fireEvent.submit(code)
    expect(addressAfter({})).toEqual({ cui: 12345678 })
  })

  it('fetches the file for the same selection, and says why there is none', async () => {
    api.fetchFinderCsv.mockRejectedValue(new FinderExportError({ kind: 'too-many', rowCount: 61_000, limit: 50_000 }))
    show({ county: 'CLUJ' })
    fireEvent.click(within(await openExport()).getByRole('button', { name: 'Descarcă' }))
    expect(await within(screen.getByRole('dialog')).findByRole('alert')).toHaveTextContent('Selecția are 61.000 de rânduri, iar un fișier poate avea cel mult 50.000.')
    expect(api.fetchFinderCsv).toHaveBeenCalledWith({ filter: { countyCode: { eq: 'CJ' } }, includeNeighbours: false }, { includeNotes: false })
  })

  it('says that no file came also after the question has changed, and not again once the panel is opened anew', async () => {
    let fail: (error: Error) => void = () => {}
    api.fetchFinderCsv.mockReturnValue(new Promise((_resolve, reject) => (fail = reject)))
    const queryClient = createTestQueryClient()
    const view = render(<NgoFinderPage search={{}} />, { queryClient })
    fireEvent.click(within(await openExport()).getByRole('button', { name: 'Descarcă' }))
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    view.rerender(<NgoFinderPage search={{ activity: 'active' }} />)
    await waitFor(() => expect(api.fetchFinderPage.mock.lastCall?.[0].filter).toEqual({ activity: { in: ['active'] } }))
    fail(new FinderExportError({ kind: 'busy' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Ai cerut mai multe fișiere')
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    await openExport()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('says how to read the file before it is fetched, puts the notes in only on request, and closes with the file', async () => {
    const saved = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    Object.assign(URL, { createObjectURL: () => 'blob:file', revokeObjectURL: () => {} })
    api.fetchFinderCsv.mockResolvedValue({ blob: new Blob(['a']), filename: 'ong.csv' })
    show()
    const panel = await openExport()
    expect(panel).toHaveAccessibleName('Exportă CSV')
    expect(panel).toHaveAccessibleDescription(/^O celulă goală înseamnă că nu știm valoarea, nu că e zero\./u)
    expect(api.fetchFinderCsv).not.toHaveBeenCalled()
    const notes = within(panel).getByRole('checkbox', { name: 'Cu note despre surse la începutul fișierului' })
    expect(notes).not.toBeChecked()
    fireEvent.click(notes)
    fireEvent.click(within(panel).getByRole('button', { name: 'Descarcă' }))
    await waitFor(() => expect(saved).toHaveBeenCalledTimes(1))
    expect(api.fetchFinderCsv).toHaveBeenCalledWith({ filter: {}, includeNeighbours: false }, { includeNotes: true })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    saved.mockRestore()
  })

  it('shows nothing of the question before while a new one is read', async () => {
    const queryClient = createTestQueryClient()
    api.fetchFinderPage.mockResolvedValueOnce(finderPage([finderRow()], { totalCount: 4321 }))
    const view = render(<NgoFinderPage search={{}} />, { queryClient })
    await screen.findByText('4.321 de organizații')
    api.fetchFinderPage.mockReturnValue(new Promise(() => {}))
    view.rerender(<NgoFinderPage search={{ activity: 'unclear', by: 'judet' }} />)
    expect(screen.queryByRole('link', { name: 'ASOCIATIA EXEMPLU VERDE' })).toBeNull()
    expect(screen.queryByText('4.321 de organizații')).toBeNull()
    expect(screen.getByRole('button', { name: 'Exportă CSV' })).toBeDisabled()
    expect(screen.getByRole('tab', { name: 'Pe județe', selected: true })).toBeInTheDocument()
  })

  it('leaves what it could not use out of the address with a change of view', async () => {
    const search = { cui: Number('1'.repeat(11)), trend: 'up', activity: 'active', page: 2, lang: 'en' }
    show(search)
    fireEvent.click(await screen.findByRole('tab', { name: 'Pe forme' }))
    expect(addressAfter(search)).toEqual({ activity: 'active', by: 'forma', page: 2, lang: 'en' })
  })

  it('says no range for a page whose rows are not there yet, and knows the last page', async () => {
    const rows = Array.from({ length: 100 }, (_, index) => finderRow({ id: `g${index}` }))
    api.fetchFinderPage.mockResolvedValueOnce(finderPage(rows, { totalCount: 101, pageInfo: { hasNextPage: true, endCursor: 'c1' } })).mockReturnValue(new Promise(() => {}))
    show({ page: 5 })
    expect(await screen.findByRole('button', { name: 'Pagina următoare' })).toBeDisabled()
    expect(screen.queryByText(/din 101/)).toBeNull()
  })

  it.each([
    ['a read of the list', () => api.fetchFinderPage.mockRejectedValue(new GraphQLRequestError('Requires a permission.', { graphQLErrors: [{ message: 'Requires a permission.', extensions: { code: 'FORBIDDEN' } }] }))],
    ['the file', () => api.fetchFinderCsv.mockRejectedValue(new FinderExportError({ kind: 'refused' }))],
  ])('takes the finder away from this visitor when the API refuses %s', async (_case, answer) => {
    answer()
    const queryClient = createTestQueryClient()
    queryClient.setQueryData(['ngo-finder-access', 'u1'], true)
    render(<NgoFinderPage search={{}} />, { queryClient })
    const file = await screen.findByRole('button', { name: 'Exportă CSV' })
    await waitFor(() => expect(api.fetchFinderPage).toHaveBeenCalled())
    if (api.fetchFinderCsv.getMockImplementation()) {
      await waitFor(() => expect(file).toBeEnabled())
      fireEvent.click(within(await openExport()).getByRole('button', { name: 'Descarcă' }))
    }
    await waitFor(() => expect(queryClient.getQueryData(['ngo-finder-access', 'u1'])).toBe(false))
  })
})
