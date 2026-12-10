import type { ReactNode } from 'react'
import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  search: { lang: 'en', q: 'buget' } as Record<string, unknown>,
  bills: {} as Record<string, unknown>,
  hub: {} as Record<string, unknown>,
  agendas: {} as Record<string, unknown>,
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
}))

import { ParliamentAgendaBand, ParliamentBillsBand, ParliamentMembersBand } from './parliament-main-bands'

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
  it('lists the three latest orders of the day, each a link keeping only the language', () => {
    render(<ParliamentAgendaBand />)
    const band = screen.getByRole('region', { name: 'Ordinea de zi' })
    expect(within(band).getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      '/parlament/agenda/cdep:2026:1?lang=en',
      '/parlament/agenda/k2?lang=en',
      '/parlament/agenda/k3?lang=en',
      '/parlament/agenda?lang=en',
    ])
  })

  it('says when an agenda carries no approval date or no sitting date, rather than invent one', () => {
    render(<ParliamentAgendaBand />)
    expect(screen.getByRole('link', { name: /Fără dată de aprobare publicată/u })).toHaveAttribute('href', '/parlament/agenda/k2?lang=en')
    expect(screen.getByRole('link', { name: /Ședință fără dată publicată/u })).toHaveAttribute('href', '/parlament/agenda/k3?lang=en')
  })

  it('prints the sitting days, the approval day and who sat', () => {
    state.agendas = { data: { agendas: [agenda({}), agenda({ agendaKey: 'j1', title: 'Ordinea de zi a ședința comună a Camerei Deputaților și Senatului' })] } }
    render(<ParliamentAgendaBand />)
    const [first] = screen.getAllByRole('link', { name: /8 – 9 decembrie 2026/u })
    expect(first).toHaveAttribute('href', '/parlament/agenda/cdep:2026:1?lang=en')
    expect(first).toHaveTextContent('Camera Deputaților · 12 puncte')
    expect(first).toHaveTextContent('Aprobată la 5 decembrie 2026')
    expect(screen.getByRole('link', { name: /Ședință comună · Camera Deputaților și Senatul/u })).toHaveAttribute('href', '/parlament/agenda/j1?lang=en')
  })

  it('prints the days in English on a page read with lang=en', () => {
    state.locale = 'en'
    render(<ParliamentAgendaBand />)
    const [first] = screen.getAllByRole('link', { name: /8 – 9 December 2026/u })
    expect(first).toHaveTextContent(/5 December 2026/u)
    expect(first).not.toHaveTextContent(/decembrie/u)
  })

  it('tells a failed read from an empty one', () => {
    state.agendas = { data: { agendas: [] } }
    const { unmount } = render(<ParliamentAgendaBand />)
    expect(screen.getByText('Nicio ordine de zi în lista servită.')).toBeInTheDocument()
    unmount()

    state.agendas = { isError: true, refetch: vi.fn() }
    render(<ParliamentAgendaBand />)
    expect(screen.getByRole('alert')).toBeInTheDocument()
  })
})
