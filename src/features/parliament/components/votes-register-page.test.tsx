import userEvent from '@testing-library/user-event'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GraphQLRequestError } from '@/lib/graphql/graphql-client'
import type { ParliamentVoteSummary } from '@/schemas/parliament'
import type { ParliamentVotesListSearch } from '@/schemas/parliament-search'

const navigateMock = vi.fn()
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, search, params, to, ...rest }: { children?: React.ReactNode; search?: unknown; params?: Record<string, string>; to: string }) => {
    const next = typeof search === 'function' ? (search as (previous: Record<string, unknown>) => Record<string, unknown>)({ lang: 'en', q: 'x' }) : search
    return (
      <a href={to} data-search={JSON.stringify(next)} data-params={JSON.stringify(params)} {...(rest as Record<string, unknown>)}>
        {children}
      </a>
    )
  },
  useNavigate: () => navigateMock,
  useSearch: () => ({ lang: 'en' }),
  useRouter: () => ({
    buildLocation: ({ to, search }: { to: string; search?: Record<string, unknown> }) => ({ publicHref: `${to}?${new URLSearchParams({ search: JSON.stringify(search ?? {}) }).toString()}` }),
    history: { createHref: (href: string) => href },
    navigate: navigateMock,
  }),
}))

const auth = vi.hoisted(() => {
  const signedIn = { isEnabled: true, isLoaded: true, isSignedIn: true, user: { id: 'user_1' }, signOut: async () => {} }
  return { signedIn, anonymous: { ...signedIn, isSignedIn: false, user: null }, value: signedIn as Record<string, unknown> }
})
vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useOptionalAuth: () => auth.value,
  AuthSignInButton: ({ children }: { readonly children?: React.ReactNode }) => <>{children}</>,
}))

const votesBrowseMock = vi.fn()
/** What a chamber's read of its groups answers instead of its names, and each chamber's own „read again". */
const groups = vi.hoisted(() => ({ read: {} as Record<string, Record<string, unknown>>, refetch: {} as Record<string, () => void> }))
vi.mock('../hooks/use-parliament-data', () => ({
  useParliamentVotesBrowse: (search: unknown) => votesBrowseMock(search),
  useParliamentVoteActivity: () => ({ data: undefined, isLoading: true, isError: false, error: null }),
  // The unaffiliated members come in the votes' own spellings, beside the groups.
  useParliamentGroupCohesion: (chamber: string) => ({
    data: chamber === 'senat' ? [{ groupName: 'PSD' }, { groupName: 'Senatori neafiliați' }, { groupName: 'Parlamentar fara apartenenta la grupurile parlamentare' }] : [{ groupName: 'PNL' }, { groupName: 'neafiliat' }],
    isPending: false,
    isFetching: false,
    isError: false,
    error: null,
    errorUpdateCount: 0,
    refetch: () => groups.refetch[chamber]?.(),
    ...groups.read[chamber],
  }),
  useParliamentFreshness: () => ({ data: undefined }),
}))

const kindCountsMock = vi.fn()
vi.mock('../hooks/use-votes-register', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../hooks/use-votes-register')>()),
  useVotesKindCounts: (search: unknown, enabled: boolean) => kindCountsMock(search, enabled),
}))

// The calendar itself has its own tests: here, what the list hands it (the filters its day links carry).
const calendarProps = vi.fn()
vi.mock('./parliament-hub-vote-activity', () => ({
  ParliamentHubVoteActivity: (props: { readonly daySearch: Record<string, unknown> }) => {
    calendarProps(props.daySearch)
    return null
  },
}))

import { VotesRegisterPage } from './votes-register-page'

function vote(overrides: Partial<ParliamentVoteSummary> = {}): ParliamentVoteSummary {
  return {
    voteId: 'cdep:1',
    chamber: 'camera',
    title: 'Proiect de Lege pentru completarea art.279',
    heldAt: '2026-12-07T00:00:00+03:00',
    heldAtSourceText: '07.12.2026 12:19',
    voteType: 'deschis',
    outcome: 'adoptat',
    outcomeLabel: 'Adoptat',
    tally: { pentru: 205, impotriva: 2, abtinere: 4, nuAVotat: 0 },
    tallyRelation: 'for_exceeds_against',
    ...overrides,
  }
}

function listOf(votes: ParliamentVoteSummary[], extra: Record<string, unknown> = {}) {
  return {
    data: { pages: [{ votes, total: votes.length, totalEstimated: false }] },
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
    fetchNextPage: vi.fn(),
    hasNextPage: false,
    isFetchingNextPage: false,
    ...extra,
  }
}

/** The address a control wrote: its search function applied to the page's current one. */
function lastAddress(previous: Record<string, unknown>): Record<string, unknown> {
  const call = navigateMock.mock.calls[navigateMock.mock.calls.length - 1] as [{ search: (previous: Record<string, unknown>) => Record<string, unknown>; replace: boolean }]
  expect(call[0].replace).toBe(true)
  return call[0].search(previous)
}

function renderPage(search: ParliamentVotesListSearch = {}) {
  return render(<VotesRegisterPage search={search} />)
}

beforeEach(() => {
  navigateMock.mockReset()
  auth.value = auth.signedIn
  kindCountsMock.mockReturnValue({ data: undefined, isError: false, refetch: vi.fn() })
  votesBrowseMock.mockReturnValue(
    listOf([
      vote({ voteId: 'senat:1', chamber: 'senat', heldAtSourceText: undefined, title: 'din 07/12/2026L609/2026 raport de respingere', kind: 'unclassified' }),
      vote({ voteId: 'cdep:1', kind: 'legislative' }),
      vote({ voteId: 'cdep:0', heldAt: '2026-12-03T00:00:00+03:00', heldAtSourceText: '03.12.2026 10:00', tallyRelation: 'for_does_not_exceed_against', tally: { pentru: 40, impotriva: 40 } }),
    ]),
  )
})

describe('VotesRegisterPage', () => {
  it('reads fifty votes a page and writes nothing to the address on load', () => {
    renderPage()
    expect(votesBrowseMock).toHaveBeenCalledWith({ pageSize: 50 })
    expect(navigateMock).not.toHaveBeenCalled()
  })

  it('puts the votes under their day and chamber, each said once', () => {
    renderPage()
    const days = screen.getAllByRole('heading', { level: 2 })
    expect(days.map((heading) => heading.textContent)).toEqual(['Monday, 7 December 2026', 'Thursday, 3 December 2026', 'Când a votat Parlamentul'])
    const first = screen.getByRole('region', { name: 'Monday, 7 December 2026' })
    expect(within(first).getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual(['Senat', 'Camera Deputaților'])
  })

  it('prints the time the Chamber printed, and none for the Senate', () => {
    renderPage()
    const links = screen.getAllByRole('link')
    const camera = links.find((link) => link.textContent?.includes('art.279') && link.textContent.includes('12:19'))
    expect(camera).toHaveTextContent('ora 12:19')
    expect(links.map((link) => link.textContent).join()).not.toMatch(/Divizare/u)
    const senate = screen.getByRole('link', { name: /L609\/2026/u })
    expect(senate).not.toHaveTextContent(/ora \d/u)
    // A Senate title is printed as published, and „Neclasificat" is not printed on a row.
    expect(senate).toHaveTextContent('din 07/12/2026L609/2026 raport de respingere')
    expect(senate).not.toHaveTextContent('Neclasificat')
  })

  it('sets the larger side in bold from the tally relation, and says a tie', () => {
    const { container } = renderPage()
    expect(container.querySelectorAll('[data-tally-lead="for"]')).toHaveLength(2)
    expect(container.querySelectorAll('[data-tally-lead="tie"]')).toHaveLength(1)
    expect(container.querySelector('[data-tally-lead="tie"]')?.closest('a')).toHaveTextContent('Egalitate')
  })

  it('prints no zeroes and no bar for a vote with no published counts', () => {
    votesBrowseMock.mockReturnValue(listOf([vote({ tallyRelation: undefined, tally: { pentru: 0, impotriva: 0 } })]))
    const { container } = renderPage()
    expect(screen.getByRole('link', { name: /art\.279/u })).toHaveTextContent('Rezultat nepublicat')
    expect(container.querySelector('[data-votes-tally-bar]')).toBeNull()
  })

  it('gives a vote with no served date a heading that says so, never 1970', () => {
    votesBrowseMock.mockReturnValue(listOf([vote({ heldAt: null, heldAtSourceText: undefined })]))
    renderPage()
    expect(screen.getByRole('heading', { level: 2, name: 'Fără dată publicată' })).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('1970')
  })

  it('under a search, each row says its own day and chamber', () => {
    renderPage({ q: 'buget' })
    expect(screen.queryByRole('heading', { level: 2, name: /7 December/u })).toBeNull()
    const camera = screen.getAllByRole('link').find((link) => link.textContent?.includes('art.279') && link.textContent.includes('12:19'))
    expect(camera).toHaveTextContent('7 Dec 2026, 12:19')
    expect(camera).toHaveTextContent('Camera Deputaților')
  })

  it('a chamber button replaces the address and keeps the language', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Senat' }))
    expect(lastAddress({ lang: 'en', page: 2 })).toEqual({ lang: 'en', chamber: 'senat' })
  })

  it('„Șterge filtrele" clears everything, the search and the chamber included, and keeps the language', () => {
    renderPage({ q: 'buget', chamber: 'senat', outcome: 'adoptat' })
    fireEvent.click(screen.getByRole('button', { name: 'Șterge filtrele' }))
    expect(lastAddress({ lang: 'en', q: 'buget', chamber: 'senat', outcome: 'adoptat' })).toEqual({ lang: 'en' })
  })

  it('the empty list offers the same clear-all', () => {
    votesBrowseMock.mockReturnValue(listOf([]))
    renderPage({ q: 'nimic' })
    expect(screen.getByText('Niciun vot nu corespunde căutării.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Șterge filtrele' }))
    expect(lastAddress({ lang: 'en', q: 'nimic' })).toEqual({ lang: 'en' })
  })

  it('a failed read says so and retries; it never reads as no votes', () => {
    const refetch = vi.fn()
    votesBrowseMock.mockReturnValue({ ...listOf([]), data: undefined, isError: true, error: new Error('x'), refetch })
    renderPage()
    expect(screen.getByRole('alert')).toHaveTextContent('Lista voturilor nu a putut fi încărcată.')
    expect(screen.queryByText('Niciun vot nu corespunde căutării.')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Încearcă din nou' }))
    expect(refetch).toHaveBeenCalled()
  })

  it('a later page that failed keeps the rows read, and says so at the foot with a retry for that page', () => {
    const refetch = vi.fn()
    const fetchNextPage = vi.fn()
    votesBrowseMock.mockReturnValue(listOf([vote()], { isError: true, error: new Error('x'), isFetchNextPageError: true, hasNextPage: true, refetch, fetchNextPage }))
    renderPage()
    expect(screen.getByRole('link', { name: /art\.279/u })).toBeInTheDocument()
    expect(screen.queryByText('Lista voturilor nu a putut fi încărcată.')).toBeNull()
    expect(screen.getByRole('alert')).toHaveTextContent('Următoarele rânduri nu s-au încărcat; cele de mai sus rămân.')
    expect(screen.queryByRole('button', { name: 'Încarcă mai multe voturi' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Încearcă din nou' }))
    expect(fetchNextPage).toHaveBeenCalled()
    expect(refetch).not.toHaveBeenCalled()
  })

  it('reads an address the server would refuse as the controls would write it', () => {
    renderPage({ outcome: 'egalitate' })
    expect(votesBrowseMock).toHaveBeenLastCalledWith({ pageSize: 50 })
    renderPage({ grupVot: 'PSD' })
    expect(votesBrowseMock).toHaveBeenLastCalledWith(expect.objectContaining({ grupVot: 'PSD', from: expect.any(String), to: expect.any(String) }))
    expect(navigateMock).not.toHaveBeenCalled()
  })

  it('names the period it adds to a group in words, with no dates from the clock and no ✕', () => {
    const { container, unmount } = renderPage({ grupVot: 'PSD' })
    const implied = container.querySelector('[data-votes-implied-period]')
    expect(implied).toHaveTextContent('Ultimele 12 luni')
    expect(screen.queryByRole('button', { name: /Scoate filtrul .*–/ })).toBeNull()
    unmount()
    // A period the address names is a filter like any other: its dates, and its ✕.
    const named = renderPage({ grupVot: 'PSD', from: '2026-01-01', to: '2026-03-31' })
    expect(named.container.querySelector('[data-votes-implied-period]')).toBeNull()
    expect(screen.getByRole('button', { name: /Scoate filtrul .*2026/ })).toBeInTheDocument()
  })

  it('shows the reading state while the first page loads', () => {
    votesBrowseMock.mockReturnValue({ ...listOf([]), data: undefined, isPending: true, isLoading: false })
    renderPage()
    expect(screen.getByLabelText('Se încarcă voturile')).toHaveAttribute('aria-busy', 'true')
  })

  it('an anonymous reader gets the sign-in control where „more" would be', () => {
    auth.value = auth.anonymous
    votesBrowseMock.mockReturnValue(listOf([vote()], { hasNextPage: true, data: { pages: [{ votes: [vote()], total: 12000, totalEstimated: true }] } }))
    renderPage()
    expect(screen.getByTestId('sign-in-to-see-more')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Încarcă mai multe voturi' })).toBeNull()
    expect(screen.getByText(/din peste 12,000/u)).toBeInTheDocument()
  })

  it("hands the calendar the filters in force for its day links: never the page, the page size only when the address sets it", async () => {
    renderPage({ chamber: 'senat', tipVot: ['legislative'], page: 3 })
    await waitFor(() => expect(calendarProps).toHaveBeenCalled())
    expect(calendarProps).toHaveBeenLastCalledWith({ chamber: 'senat', tipVot: ['legislative'] })
    calendarProps.mockClear()
    renderPage({ grupVot: 'PSD', alegere: 'pentru', from: '2026-01-01', pageSize: 20 })
    await waitFor(() => expect(calendarProps).toHaveBeenCalled())
    expect(calendarProps).toHaveBeenLastCalledWith({ grupVot: 'PSD', alegere: 'pentru', from: '2026-01-01', pageSize: 20 })
  })

  describe('the panel', () => {
    it('reads the kinds under the whole filter and says „peste" only where the server estimated', () => {
      kindCountsMock.mockReturnValue({
        data: {
          legislative: { total: 10000, estimated: true },
          amendment: { total: 10000, estimated: false },
          procedural: { total: 3, estimated: false },
          chamber_decision: { total: 0, estimated: false },
          attendance: { total: 0, estimated: false },
          unclassified: { total: 7, estimated: false },
        },
        isError: false,
        refetch: vi.fn(),
      })
      renderPage({ chamber: 'senat', from: '2026-06-01' })
      fireEvent.click(screen.getByRole('button', { name: /^Filtre/u }))
      expect(kindCountsMock).toHaveBeenCalledWith(expect.objectContaining({ chamber: 'senat', from: '2026-06-01' }), true)
      expect(screen.getByRole('button', { name: /Proiecte de lege/u })).toHaveTextContent('peste 10,000')
      expect(screen.getByRole('button', { name: /Amendamente/u })).not.toHaveTextContent('peste')
      expect(screen.getByRole('button', { name: /Hotărâri ale camerei/u })).toBeDisabled()
    })

    it('a group picked over every chamber brings the last twelve months with it', () => {
      renderPage()
      fireEvent.click(screen.getByRole('button', { name: /^Filtre/u }))
      fireEvent.click(screen.getByRole('button', { name: 'PSD' }))
      const address = lastAddress({ lang: 'en' })
      expect(address).toMatchObject({ lang: 'en', grupVot: 'PSD' })
      expect(typeof address.from).toBe('string')
      expect(typeof address.to).toBe('string')
    })

    it('a group picked in one chamber brings the last twelve months with it, and the reader can take them off', () => {
      const { unmount } = renderPage({ chamber: 'senat' })
      fireEvent.click(screen.getByRole('button', { name: /^Filtre/u }))
      fireEvent.click(screen.getByRole('button', { name: 'PSD' }))
      const address = lastAddress({ chamber: 'senat' })
      expect(address).toEqual({ chamber: 'senat', grupVot: 'PSD', from: expect.any(String), to: expect.any(String) })
      unmount()

      renderPage(address)
      fireEvent.click(document.querySelector('[data-votes-active] button[aria-label^="Scoate filtrul"]') as HTMLElement)
      const everyYear = lastAddress(address)
      expect(everyYear).toEqual({ chamber: 'senat', grupVot: 'PSD' })
      renderPage(everyYear)
      expect(votesBrowseMock).toHaveBeenLastCalledWith({ chamber: 'senat', grupVot: 'PSD', pageSize: 50 })
    })

    it('a shared address over every chamber keeps its twelve months when one chamber is chosen', () => {
      renderPage({ grupVot: 'PSD' })
      expect(document.querySelector('[data-votes-implied-period]')).not.toBeNull()
      fireEvent.click(within(document.querySelector('[data-votes-chamber]') as HTMLElement).getByRole('button', { name: /Senat/u }))
      expect(lastAddress({ grupVot: 'PSD' })).toEqual({ grupVot: 'PSD', chamber: 'senat', from: expect.any(String), to: expect.any(String) })
    })

    it('offers the groups, never the unaffiliated members as one', () => {
      renderPage()
      fireEvent.click(screen.getByRole('button', { name: /^Filtre/u }))
      const groups = document.querySelector('[data-votes-groups]') as HTMLElement
      expect(within(groups).getAllByRole('button').map((button) => button.textContent)).toEqual(['PNL', 'PSD'])
    })

    describe('when the groups of a chamber fail to load', () => {
      const JOINT = 'Grupurile din ședințele comune nu au putut fi încărcate.', SENATE = 'Grupurile din Senat nu au putut fi încărcate.', CHAMBER = 'Grupurile din Camera Deputaților nu au putut fi încărcate.', ALL = 'Grupurile nu au putut fi încărcate.'
      const failed = (error: Error = new Error('boom')) => ({ data: undefined, isError: true, error, errorUpdateCount: 1 })
      const pending = { data: undefined, isPending: true, isFetching: true }
      const open = (search: ParliamentVotesListSearch = {}) => {
        const view = renderPage(search)
        fireEvent.click(screen.getByRole('button', { name: /^Filtre/u }))
        return view
      }
      const list = () => within(document.querySelector('[data-votes-groups]') as HTMLElement)
      const retry = () => screen.queryByRole('button', { name: 'Încearcă din nou' })
      beforeEach(() => {
        groups.read = {}
        groups.refetch = { camera: vi.fn(), senat: vi.fn(), comun: vi.fn() }
      })
      afterEach(() => void (groups.read = {}))

      it.each([
        ['senat', 'PNL', SENATE],
        ['camera', 'PSD', CHAMBER],
        ['comun', 'PSD', JOINT],
      ])('names the one that is missing (%s), outside the scrolling list, and reads only that one again', (chamber, other, words) => {
        groups.read = { [chamber]: failed() }
        open()
        expect(list().getByRole('button', { name: other })).toBeInTheDocument()
        expect(screen.getByRole('alert')).toHaveTextContent(words)
        expect(list().queryByRole('alert')).toBeNull()
        fireEvent.click(retry()!)
        for (const each of ['camera', 'senat', 'comun']) expect(groups.refetch[each]).toHaveBeenCalledTimes(each === chamber ? 1 : 0)
      })

      it('says so while another read is still on its way', () => {
        groups.read = { senat: failed(), comun: pending }
        open()
        expect(screen.getByRole('alert')).toHaveTextContent(SENATE)
      })

      it('keeps the keyboard on the button while it reads again, says so, and names the chamber after a second failure', async () => {
        groups.read = { senat: failed() }
        const { rerender } = open()
        const button = retry()!
        button.focus()
        groups.read = { senat: { ...pending, errorUpdateCount: 1 } }
        rerender(<VotesRegisterPage search={{}} />)
        expect(screen.getByRole('alert')).toHaveTextContent('Se încarcă grupurile…')
        expect(button).toHaveFocus()
        fireEvent.click(button)
        expect(groups.refetch.senat).not.toHaveBeenCalled()
        groups.read = { senat: { ...failed(), errorUpdateCount: 2 } }
        rerender(<VotesRegisterPage search={{}} />)
        expect(screen.getByRole('alert')).toHaveTextContent(SENATE)
        expect(button).toHaveFocus()
        fireEvent.click(button)
        expect(groups.refetch.senat).toHaveBeenCalledTimes(1)
        groups.read = {}
        rerender(<VotesRegisterPage search={{}} />)
        expect(screen.queryByRole('alert')).toBeNull()
        await vi.waitFor(() => expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement))
      })

      it('keeps the other failure on screen while one is read again, and while the read waits for the network', () => {
        const refused = failed(new GraphQLRequestError('refused', { graphQLErrors: [{ message: 'refused', path: ['parliamentVoteCohesion'], extensions: { code: 'INVALID_INPUT' } }] }))
        groups.read = { camera: refused, senat: failed() }
        const { rerender } = open()
        expect(screen.getByRole('alert')).toHaveTextContent(`${CHAMBER}${SENATE}`)
        fireEvent.click(retry()!)
        expect(groups.refetch.camera).not.toHaveBeenCalled()
        expect(groups.refetch.senat).toHaveBeenCalledTimes(1)
        groups.read = { camera: refused, senat: { ...pending, isFetching: false, errorUpdateCount: 1 } }
        rerender(<VotesRegisterPage search={{}} />)
        expect(screen.getByRole('alert')).toHaveTextContent(`${CHAMBER}Se încarcă grupurile…`)
        expect(screen.getByRole('alert')).not.toHaveTextContent(SENATE)
        expect(retry()).toHaveAttribute('aria-disabled', 'true')
      })

      it('does not say that a searched group is not there while a chamber is still to come', () => {
        groups.read = { senat: pending }
        open()
        fireEvent.change(screen.getByRole('textbox', { name: 'Caută în grupuri' }), { target: { value: 'PIR' } })
        expect(list().getByText('Se încarcă grupurile…')).toBeInTheDocument()
        expect(list().queryByText(/^Nimic pentru/u)).toBeNull()
      })

      it.each(['INVALID_INPUT', 'BAD_USER_INPUT'])('offers no retry when the answer would be the same (%s)', (code) => {
        groups.read = { senat: failed(new GraphQLRequestError('refused', { graphQLErrors: [{ message: 'window too large', path: ['parliamentVoteCohesion'], extensions: { code } }] })) }
        open()
        expect(screen.getByRole('alert')).toHaveTextContent(SENATE)
        expect(retry()).toBeNull()
      })

      it('names no chamber when nothing loaded, also beside the group in force', () => {
        groups.read = { camera: failed(), senat: failed(), comun: failed() }
        open({ grupVot: 'PSD' })
        expect(list().getByRole('button', { name: 'PSD' })).toBeInTheDocument()
        expect(list().getByRole('alert')).toHaveTextContent(ALL)
        expect(screen.getAllByRole('alert')).toHaveLength(1)
      })

      it('names no chamber when only one was asked', () => {
        groups.read = { senat: failed() }
        open({ chamber: 'senat' })
        expect(screen.getByRole('alert')).toHaveTextContent(ALL)
      })

      it('does not call a read that waits for the network an empty list', () => {
        groups.read = { camera: { ...pending, isFetching: false }, senat: { ...pending, isFetching: false }, comun: { ...pending, isFetching: false } }
        open()
        expect(list().getByText('Se încarcă grupurile…')).toBeInTheDocument()
      })
    })

    it('says that a tie counts under „Majoritate împotrivă"', async () => {
      renderPage()
      fireEvent.click(screen.getByRole('button', { name: /^Filtre/u }))
      fireEvent.click(screen.getByRole('button', { name: 'Despre „Rezultat"' }))
      expect(await screen.findByText('Un vot la egalitate („pentru" cât „împotrivă") apare la „Majoritate împotrivă".')).toBeInTheDocument()
    })

    it('„Șterge tot" clears the search and the chamber too', () => {
      renderPage({ q: 'buget', chamber: 'camera' })
      fireEvent.click(screen.getByRole('button', { name: /^Filtre/u }))
      fireEvent.click(screen.getByRole('button', { name: 'Șterge tot' }))
      expect(lastAddress({ lang: 'en', q: 'buget', chamber: 'camera' })).toEqual({ lang: 'en' })
    })
  })
})

it('describes a group stance as the unique leading choice', () => {
  renderPage({ chamber: 'senat', grupVot: 'PSD', alegere: 'pentru' })
  expect(screen.getByText(/cea mai frecventă opțiune în grupul PSD/)).toHaveTextContent('„Pentru” a fost cea mai frecventă opțiune în grupul PSD. La egalitate pe primul loc')
  fireEvent.click(screen.getByRole('button', { name: /^Filtre/u }))
  expect(screen.getByText('Cea mai frecventă opțiune în grup')).toBeInTheDocument()
  expect(screen.queryByText(/Majoritatea grupului/u)).toBeNull()
})

it('moves keyboard focus into filters and restores it on Escape', async () => {
  renderPage()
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
