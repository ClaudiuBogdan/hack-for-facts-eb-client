import type { ReactNode } from 'react'
import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  search: { lang: 'en', chamber: 'senat' } as Record<string, unknown>,
  votes: {} as Record<string, unknown>,
  hub: {} as Record<string, unknown>,
  freshness: {} as Record<string, unknown>,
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
  useParliamentHub: () => state.hub,
  useParliamentFreshness: () => state.freshness,
  useParliamentVotes: (search: { chamber: string }) => state.votes[search.chamber] ?? { isLoading: true },
}))

import { ParliamentLatestVotesPanel, ParliamentMainHead } from './parliament-main-head'

const vote = (overrides: Record<string, unknown>) => ({
  voteId: 'cdep:1',
  chamber: 'camera',
  title: 'Proiect de lege privind bugetul',
  heldAt: '2026-12-03T10:00:00+02:00',
  outcome: 'adoptat',
  tally: { pentru: 180, impotriva: 40, abtineri: 3, absenti: 0 },
  ...overrides,
})

describe('ParliamentMainHead', () => {
  beforeEach(() => {
    state.locale = 'ro'
    state.search = { lang: 'en', chamber: 'senat' }
    state.hub = { data: { memberCountByChamber: { camera: 330, senat: 136 } } }
    state.freshness = { data: { lastLoadedAt: '2026-12-08T06:00:00Z', latestVoteDate: '2026-12-03' } }
    state.votes = {
      camera: { data: { votes: [vote({})] } },
      senat: { data: { votes: [] } },
    }
  })

  it('is headed by the one h1 and says the seats served', () => {
    render(<ParliamentMainHead />)
    expect(screen.getAllByRole('heading', { level: 1 }).map((heading) => heading.textContent)).toEqual(['ParlamentulRomâniei'])
    expect(screen.getByText(/330 de deputați și 136 de senatori\./u)).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Ești aici' })).toHaveTextContent('Acasă/Parlament')
  })

  it('offers the six lists as "Sau mergi direct la" links, each keeping only the language', () => {
    render(<ParliamentMainHead />)
    const shortcuts = screen.getByRole('navigation', { name: 'Scurtături' })
    expect(shortcuts).toHaveTextContent(/^Sau mergi direct la/u)
    const links = within(shortcuts).getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual(['Voturi', 'Stenograme', 'Proiecte de lege', 'Parlamentari', 'Comisii', 'Ordinea de zi'])
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/parlament/voturi?lang=en',
      '/parlament/stenograme?lang=en',
      '/parlament/proiecte?lang=en',
      '/parlament/grupuri?lang=en',
      '/parlament/comisii?lang=en',
      '/parlament/agenda?lang=en',
    ])
  })

  it('drops every other key of the address from the shortcuts', () => {
    state.search = { q: 'buget', chamber: 'senat' }
    render(<ParliamentMainHead />)
    const links = within(screen.getByRole('navigation', { name: 'Scurtături' })).getAllByRole('link')
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/parlament/voturi',
      '/parlament/stenograme',
      '/parlament/proiecte',
      '/parlament/grupuri',
      '/parlament/comisii',
      '/parlament/agenda',
    ])
  })

  it('keeps the latest votes in the head, from lg only (the votes band shows them on a phone)', () => {
    render(<ParliamentMainHead />)
    const panel = screen.getByRole('region', { name: 'Ultimele voturi din plen' })
    expect(panel.parentElement).toHaveClass('hidden', 'lg:block')
  })

  it('names no seats while the hub has not answered', () => {
    state.hub = { isLoading: true }
    render(<ParliamentMainHead />)
    expect(screen.queryByText(/deputați și/u)).not.toBeInTheDocument()
  })

  it('prints the source line’s dates in the page’s language', () => {
    render(<ParliamentMainHead />)
    expect(screen.getByText(/date încărcate la 8 decembrie 2026/u)).toHaveTextContent(/ultimul vot înregistrat: 3 decembrie 2026/u)
  })

  it('prints them in English on a page read with lang=en', () => {
    state.locale = 'en'
    render(<ParliamentMainHead />)
    const line = screen.getByText(/8 December 2026/u)
    expect(line).toHaveTextContent(/3 December 2026/u)
    expect(line).not.toHaveTextContent(/decembrie/u)
  })

  it('prints the dates the API gives and no others', () => {
    state.freshness = { data: {} }
    render(<ParliamentMainHead />)
    expect(screen.queryByText(/date încărcate/u)).not.toBeInTheDocument()
    expect(screen.queryByText(/ultimul vot/u)).not.toBeInTheDocument()
  })
})

describe('ParliamentLatestVotesPanel', () => {
  beforeEach(() => {
    state.locale = 'ro'
    state.search = { lang: 'en', chamber: 'senat' }
    state.votes = {
      camera: {
        data: {
          votes: [vote({}), vote({ voteId: 'cdep:2', title: 'Fără dată', heldAt: null }), vote({ voteId: 'cdep:3', title: 'A treia' })],
        },
      },
      senat: { data: { votes: [vote({ voteId: 'senat:9', chamber: 'senat', outcome: 'necunoscut', title: 'Vot fără rezultat' })] } },
    }
  })

  it('lists two votes a chamber, each a link to its page that keeps only the language', () => {
    render(<ParliamentLatestVotesPanel idPrefix="t" />)
    const camera = screen.getByRole('list', { name: 'Camera Deputaților' })
    expect(within(camera).getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      '/parlament/voturi/camera/cdep:1?lang=en',
      '/parlament/voturi/camera/cdep:2?lang=en',
    ])
    expect(screen.getByRole('link', { name: /Toate voturile/u })).toHaveAttribute('href', '/parlament/voturi?lang=en')
  })

  it('shows for and against with the words for screen readers, and no zeroes for an unpublished result', () => {
    render(<ParliamentLatestVotesPanel idPrefix="t" />)
    const first = screen.getByRole('link', { name: /bugetul/u })
    expect(first).toHaveTextContent('pentru180')
    expect(first).toHaveTextContent('împotrivă40')
    expect(screen.getByRole('link', { name: /Vot fără rezultat/u })).toHaveTextContent('Rezultat nepublicat')
  })

  it('prints no date for a vote the API serves none for', () => {
    render(<ParliamentLatestVotesPanel idPrefix="t" />)
    // A year anywhere in the row would be a date; the tally's numbers have three digits at most.
    expect(screen.getByRole('link', { name: /Fără dată/u })).not.toHaveTextContent(/\d{4}/u)
  })

  it('tells a failed read from an empty one', () => {
    const refetch = vi.fn()
    state.votes = { camera: { isError: true, refetch }, senat: { data: { votes: [] } } }
    render(<ParliamentLatestVotesPanel idPrefix="t" />)
    expect(screen.getByRole('alert')).toHaveTextContent('Cifrele nu s-au încărcat.')
    expect(screen.getByText('Niciun vot înregistrat.')).toBeInTheDocument()
    screen.getByRole('button', { name: 'Încearcă din nou' }).click()
    expect(refetch).toHaveBeenCalled()
  })
})
