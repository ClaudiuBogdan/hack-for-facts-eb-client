import type { ReactNode } from 'react'
import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  search: { lang: 'en', q: 'buget' } as Record<string, unknown>,
  bills: {} as Record<string, unknown>,
  hub: {} as Record<string, unknown>,
  agendas: {} as Record<string, unknown>,
  votes: {} as Record<string, unknown>,
  votesSearch: undefined as unknown,
  points: {} as Record<string, unknown>,
  locale: 'ro' as 'ro' | 'en',
}))

vi.mock('../hooks/use-parliament-locale', () => ({ useParliamentLocale: () => state.locale }))

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    to,
    params,
    search,
    children,
    className,
  }: {
    to: string
    params?: Record<string, string>
    search?: (previous: Record<string, unknown>) => Record<string, unknown>
    children: ReactNode
    className?: string
  }) => {
    const path = Object.entries(params ?? {}).reduce((acc, [key, value]) => acc.replace(`$${key}`, value), to)
    const next = typeof search === 'function' ? search(state.search) : {}
    const query = new URLSearchParams(Object.entries(next).map(([key, value]) => [key, String(value)])).toString()
    return (
      <a href={query ? `${path}?${query}` : path} className={className}>
        {children}
      </a>
    )
  },
}))

vi.mock('../hooks/use-parliament-data', () => ({
  useParliamentBills: () => state.bills,
  useParliamentHub: () => state.hub,
  useParliamentAgendas: () => state.agendas,
  useParliamentVotes: (search: unknown) => {
    state.votesSearch = search
    return state.votes
  },
}))

vi.mock('../hooks/use-agenda-list', () => ({ useAgendaPoints: () => state.points }))

import { HUB_VOTES_BAND_SEARCH } from '../hooks/parliament-hub-queries'
import { ParliamentAgendaBand, ParliamentAllPagesBand, ParliamentBillsBand, ParliamentMembersBand, ParliamentVotesBand } from './parliament-main-bands'

const bill = (overrides: Record<string, unknown>) => ({
  billId: '23604',
  number: 'PL-x 690/2026',
  title: 'Proiect de lege privind administrația',
  currentStageLabel: 'la Senat',
  lastUpdatedAt: '2026-10-26T00:00:00+02:00',
  ...overrides,
})

const group = (overrides: Record<string, unknown>) => ({ groupId: 'psd-camera', chamber: 'camera', name: 'PSD', memberCount: 90, color: '#e00', ...overrides })

const agenda = (overrides: Record<string, unknown>) => ({
  agendaKey: 'cdep:2026:1',
  title: 'Ordinea de zi',
  sittings: [{ date: '2026-12-08' }, { date: '2026-12-09' }],
  itemCount: 12,
  namedBillCount: 4,
  approvedDate: '2026-12-05',
  ...overrides,
})

beforeEach(() => {
  state.locale = 'ro'
  state.search = { lang: 'en', q: 'buget' }
  state.bills = { data: { bills: [bill({}), bill({ billId: '1', number: 'L1/2024', title: 'Fără dată publicată', lastUpdatedAt: undefined })] } }
  state.hub = {
    data: {
      groups: [
        group({ groupId: 'neafiliati-camera', name: 'Neafiliați', memberCount: 20, color: undefined }),
        group({}),
        group({ groupId: 'pnl-camera', name: 'PNL', memberCount: 50 }),
        group({ groupId: 'psd-senat', chamber: 'senat', memberCount: 40 }),
      ],
      memberCountByChamber: { camera: 160, senat: 40 },
    },
  }
  state.agendas = {
    data: { agendas: [agenda({}), agenda({ agendaKey: 'k2', approvedDate: undefined, namedBillCount: 0 }), agenda({ agendaKey: 'k3', sittings: [] }), agenda({ agendaKey: 'k4' })] },
  }
  state.points = {
    data: {
      agendaKey: 'cdep:2026:1',
      itemCount: 12,
      points: [{ agendaItemKey: 'p1', numberText: '1.', billKey: '23604', billLabel: 'PL-x 690/2026', titleText: 'Proiect de lege privind administrația', procedureUrgency: false, debateReservation: false }],
      debateCount: 8,
      urgentCount: 0,
      reservedCount: 0,
    },
  }
  state.votes = {
    data: {
      votes: [
        vote({}),
        vote({ voteId: 'senat:9', chamber: 'senat', title: 'Lege privind bugetul', divisionNumber: undefined }),
        vote({ voteId: 'cdep:2', title: 'Vot din ziua dinainte', heldAt: '2026-12-08T10:00:00+02:00' }),
      ],
    },
  }
})

const vote = (overrides: Record<string, unknown>) => ({
  voteId: 'cdep:1',
  chamber: 'camera',
  title: 'Proiect de lege privind administrația',
  heldAt: '2026-12-09T10:00:00+02:00',
  outcome: 'adoptat',
  divisionNumber: 12,
  tally: { pentru: 180, impotriva: 40, abtinere: 3, nuAVotat: 0 },
  ...overrides,
})

describe('ParliamentBillsBand', () => {
  it('lists the bills that moved last, each a link to its page keeping only the language', () => {
    render(<ParliamentBillsBand />)
    const band = screen.getByRole('region', { name: 'Proiecte de lege' })
    const links = within(band).getAllByRole('link')
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['/parlament/proiecte/23604?lang=en', '/parlament/proiecte/1?lang=en', '/parlament/proiecte?lang=en'])
    expect(links[0]).toHaveTextContent('PL-x 690/2026 · la Senat')
  })

  it('prints no date for a bill the source dated nowhere', () => {
    render(<ParliamentBillsBand />)
    expect(screen.getByRole('link', { name: /Fără dată publicată/u })).toHaveTextContent(/^Fără dată publicatăL1\/2024 · la Senat$/u)
    expect(screen.getByRole('link', { name: /administrația/u })).toHaveTextContent(/26 octombrie 2026/u)
  })

  it('prints the date in English on a page read with lang=en', () => {
    state.locale = 'en'
    render(<ParliamentBillsBand />)
    expect(screen.getByRole('link', { name: /administrația/u })).toHaveTextContent(/26 October 2026/u)
  })

  it('tells loading, empty and failed apart', () => {
    state.bills = { isLoading: true }
    const { unmount } = render(<ParliamentBillsBand />)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByText(/Niciun proiect/u)).not.toBeInTheDocument()
    unmount()

    state.bills = { data: { bills: [] } }
    const empty = render(<ParliamentBillsBand />)
    expect(screen.getByText('Niciun proiect de lege în lista servită.')).toBeInTheDocument()
    empty.unmount()

    const refetch = vi.fn()
    state.bills = { isError: true, refetch }
    render(<ParliamentBillsBand />)
    expect(screen.queryByText(/Niciun proiect/u)).not.toBeInTheDocument()
    screen.getByRole('button', { name: 'Încearcă din nou' }).click()
    expect(refetch).toHaveBeenCalled()
  })
})

describe('ParliamentMembersBand', () => {
  it('is titled Parlamentari and leads to the members list', () => {
    render(<ParliamentMembersBand />)
    expect(screen.getByRole('heading', { name: 'Parlamentari' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Toți parlamentarii/u })).toHaveAttribute('href', '/parlament/grupuri?lang=en')
  })

  it('names each chamber by its neutral mark, with the seats served', () => {
    render(<ParliamentMembersBand />)
    const camera = screen.getByRole('list', { name: /Camera Deputaților/u })
    expect(screen.getByRole('heading', { name: /Camera Deputaților/u })).toHaveTextContent('160 de locuri ocupate')
    // Largest group first, the unaffiliated members last.
    expect(within(camera).getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      '/parlament/grupuri/psd-camera?lang=en',
      '/parlament/grupuri/pnl-camera?lang=en',
      '/parlament/grupuri/neafiliati-camera?lang=en',
    ])
    expect(screen.getByText('Parlamentarii neafiliați nu formează un grup; sunt numărați separat.')).toBeInTheDocument()
  })

  it('puts the seats on their own line under each chamber, so the two columns start level', () => {
    render(<ParliamentMembersBand />)
    for (const name of [/Camera Deputaților/u, /Senat/u]) {
      const seats = within(screen.getByRole('heading', { name })).getByText(/locuri ocupate/u)
      expect(seats).toHaveClass('block')
    }
  })

  it('tells a failed read from an empty one', () => {
    state.hub = { data: { groups: [], memberCountByChamber: { camera: 0, senat: 0 } } }
    const { unmount } = render(<ParliamentMembersBand />)
    expect(screen.getByText('Niciun grup parlamentar în lista servită.')).toBeInTheDocument()
    unmount()

    state.hub = { isError: true, refetch: vi.fn() }
    render(<ParliamentMembersBand />)
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(screen.queryByText(/Niciun grup/u)).not.toBeInTheDocument()
  })
})

describe('ParliamentAgendaBand', () => {
  it('opens the newest order of the day, as the agenda list does, under the band’s own h2', () => {
    render(<ParliamentAgendaBand />)
    const band = screen.getByRole('region', { name: 'Ordinea de zi' })
    expect(within(band).getByRole('heading', { level: 2, name: 'Ordinea de zi' })).toBeInTheDocument()
    const sitting = within(band).getByRole('heading', { level: 3, name: /decembrie 2026/u })
    expect(sitting).toHaveAttribute('id', 'parlament-main-agenda-newest')
    expect(within(band).getByRole('region', { name: sitting.textContent ?? '' })).toHaveAttribute('data-agenda-newest')
    expect(within(band).getByText('Aprobată la 5 decembrie 2026')).toBeInTheDocument()
    // Only the newest agenda: the others stay on the list.
    expect(within(band).queryByRole('link', { name: /k2/u })).not.toBeInTheDocument()
  })

  it('shows the first debate points, each bill a link keeping only the language, then the agenda and the list', () => {
    render(<ParliamentAgendaBand />)
    const band = screen.getByRole('region', { name: 'Ordinea de zi' })
    expect(within(band).getByRole('link', { name: /privind administrația/u })).toHaveAttribute('href', '/parlament/proiecte/23604?lang=en')
    expect(within(band).getByRole('link', { name: /Toate cele 12 puncte/u })).toHaveAttribute('href', '/parlament/agenda/cdep:2026:1?lang=en')
    expect(within(band).getByRole('link', { name: /Toate ordinile de zi/u })).toHaveAttribute('href', '/parlament/agenda?lang=en')
  })

  it('tells loading, empty and failed apart', () => {
    state.agendas = { isLoading: true }
    const loading = render(<ParliamentAgendaBand />)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByText(/Nicio ordine de zi/u)).not.toBeInTheDocument()
    loading.unmount()

    state.agendas = { data: { agendas: [] } }
    const empty = render(<ParliamentAgendaBand />)
    expect(screen.getByText('Nicio ordine de zi în lista servită.')).toBeInTheDocument()
    empty.unmount()

    const refetch = vi.fn()
    state.agendas = { isError: true, refetch }
    render(<ParliamentAgendaBand />)
    expect(screen.queryByText(/Nicio ordine de zi/u)).not.toBeInTheDocument()
    screen.getByRole('button', { name: 'Încearcă din nou' }).click()
    expect(refetch).toHaveBeenCalled()
  })
})

describe('ParliamentVotesBand', () => {
  it('reads the band’s own few votes of all chambers', () => {
    render(<ParliamentVotesBand />)
    expect(state.votesSearch).toEqual(HUB_VOTES_BAND_SEARCH)
    expect(HUB_VOTES_BAND_SEARCH).toEqual({ page: 1, pageSize: 8 })
  })

  it('draws the votes as their list does, the days as h3 under the band’s h2 and the chambers under them', () => {
    render(<ParliamentVotesBand />)
    const band = screen.getByRole('region', { name: 'Voturile din ultimele ședințe' })
    expect(within(band).getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual(['Voturile din ultimele ședințe'])
    expect(within(band).getAllByRole('heading', { level: 3 })).toHaveLength(2)
    expect(within(band).getAllByRole('heading', { level: 4 }).map((heading) => heading.textContent)).toEqual(['Camera Deputaților', 'Senat', 'Camera Deputaților'])
  })

  it('links each vote to its page and the band to the list, keeping only the language', () => {
    render(<ParliamentVotesBand />)
    const band = screen.getByRole('region', { name: 'Voturile din ultimele ședințe' })
    const links = within(band).getAllByRole('link')
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/parlament/voturi/camera/cdep:1?lang=en',
      '/parlament/voturi/senat/senat:9?lang=en',
      '/parlament/voturi/camera/cdep:2?lang=en',
      '/parlament/voturi?lang=en',
    ])
    expect(links[3]).toHaveTextContent('Toate voturile')
  })

  it('tells loading, empty and failed apart', () => {
    state.votes = { isLoading: true }
    const loading = render(<ParliamentVotesBand />)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByText(/Niciun vot/u)).not.toBeInTheDocument()
    loading.unmount()

    state.votes = { data: { votes: [] } }
    const empty = render(<ParliamentVotesBand />)
    expect(screen.getByText('Niciun vot înregistrat.')).toBeInTheDocument()
    empty.unmount()

    const refetch = vi.fn()
    state.votes = { isError: true, refetch }
    render(<ParliamentVotesBand />)
    expect(screen.queryByText(/Niciun vot/u)).not.toBeInTheDocument()
    screen.getByRole('button', { name: 'Încearcă din nou' }).click()
    expect(refetch).toHaveBeenCalled()
  })
})

describe('ParliamentAllPagesBand', () => {
  it('closes the page on the six lists, each with its own title and sentence, keeping only the language', () => {
    render(<ParliamentAllPagesBand />)
    const band = screen.getByRole('region', { name: 'Toate paginile Parlamentului' })
    const links = within(band).getAllByRole('link')
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/parlament/voturi?lang=en',
      '/parlament/stenograme?lang=en',
      '/parlament/proiecte?lang=en',
      '/parlament/grupuri?lang=en',
      '/parlament/comisii?lang=en',
      '/parlament/agenda?lang=en',
    ])
    expect(links[0]).toHaveTextContent(/^Voturile din Parlament/u)
    expect(links[3]).toHaveTextContent(/^ParlamentariDeputații și senatorii/u)
  })
})
