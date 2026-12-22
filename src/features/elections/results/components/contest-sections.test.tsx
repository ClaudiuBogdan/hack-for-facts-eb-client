import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient, fireEvent, render, screen, waitFor, within } from '@/test/test-utils'
import type { ElectionResultTarget } from '../../api/elections-catalog-api'
import { contest, day, event, result, votes } from '../../test/catalog-fixtures'

const { fetchElectionResult, inView } = vi.hoisted(() => ({ fetchElectionResult: vi.fn(), inView: { value: true } }))
vi.mock('../../api/elections-catalog-api', () => ({ fetchElectionResult, fetchElectionContest: vi.fn(), fetchElectionContests: vi.fn(), fetchElectionEvent: vi.fn(), fetchElectionEvents: vi.fn() }))
vi.mock('react-intersection-observer', () => ({ useInView: () => ({ ref: () => undefined, inView: inView.value }) }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ params, children }: { params?: { contestKey?: string }; children: ReactNode }) => <a href={params?.contestKey}>{children}</a>,
}))

const { OtherDays, OtherEditions, SameDay } = await import('./contest-sections')

const served = new Map<string, ReturnType<typeof result> | 'down'>()
const asked = () => fetchElectionResult.mock.calls.map(([target]) => (target as ElectionResultTarget).contestKey)
const named = (name: string) => result({ tallies: [votes('PARTIDUL SOCIAL DEMOCRAT', '10', '60.00', { candidate: { label: name } }), votes('PARTIDUL NAȚIONAL LIBERAL', '5', '40.00', { candidate: { label: 'ALTUL' } })] })
const queryClient = () => createTestQueryClient()

beforeEach(() => {
  served.clear()
  inView.value = true
  fetchElectionResult.mockReset()
  fetchElectionResult.mockImplementation(async (target: ElectionResultTarget) => {
    const found = served.get(target.contestKey ?? '')
    if (found === 'down') throw new Error('upstream down')
    // The API answers a contest it does not have with null, never with an error.
    return found ?? null
  })
})

describe('the same office here at the other elections', () => {
  it('shows each edition once, on its latest day served, and leaves out one the API does not have', async () => {
    served.set('ro:local:2020:2020-09-27:mayor:uat:100004', named('ANA EXEMPLU'))
    served.set('ro:local:2004:2004-06-06:mayor:uat:100004', named('DAN EXEMPLU'))
    served.set('ro:local:2004:2004-06-20:mayor:uat:100004', named('ION EXEMPLU'))
    render(<OtherEditions contest={contest()} />, { queryClient: queryClient() })

    const region = await screen.findByRole('region', { name: 'Aici, la celelalte alegeri' })
    await waitFor(() => expect(within(region).getAllByRole('link')).toHaveLength(2))
    expect(within(region).getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['ro:local:2020:2020-09-27:mayor:uat:100004', 'ro:local:2004:2004-06-20:mayor:uat:100004'])
    expect(region).toHaveTextContent('Ion Exemplu')
    expect(region).not.toHaveTextContent('Dan Exemplu')
    // Its own year is the page itself.
    expect(asked().some((key) => key?.startsWith('ro:local:2024'))).toBe(false)
  })

  it('reads nothing before it comes near, and nothing at all for a national contest', () => {
    inView.value = false
    const { container } = render(<OtherEditions contest={contest()} />, { queryClient: queryClient() })
    expect(container).not.toBeEmptyDOMElement()
    render(<OtherEditions contest={contest({ office: 'president', jurisdiction: { placeKey: 'national', placeType: 'national', sirutaCode: null, countyCode: null, name: null, countyName: null } })} />, { queryClient: queryClient() })
    expect(fetchElectionResult).not.toHaveBeenCalled()
  })

  it('never shows a first round for a runoff whose read failed: the year waits, with a retry', async () => {
    served.set('ro:local:2004:2004-06-06:mayor:uat:100004', named('DAN EXEMPLU'))
    served.set('ro:local:2004:2004-06-20:mayor:uat:100004', 'down')
    render(<OtherEditions contest={contest()} />, { queryClient: queryClient() })
    const region = await screen.findByRole('region', { name: 'Aici, la celelalte alegeri' })
    expect(await within(region).findByRole('alert')).toBeInTheDocument()
    expect(region).not.toHaveTextContent('Dan Exemplu')
    served.set('ro:local:2004:2004-06-20:mayor:uat:100004', named('ION EXEMPLU'))
    fireEvent.click(within(region).getByRole('button', { name: 'Încearcă din nou' }))
    expect(await within(region).findByText('Ion Exemplu')).toBeInTheDocument()
  })

  it('says on its card that an edition’s list of candidates is incomplete', async () => {
    served.set('ro:local:2016:2016-06-05:mayor:uat:100004', result({ race: null, tallies: [votes('LISTA A', '9', '60.00', { issues: ['INCOMPLETE_BALLOT_ROSTER'] })] }))
    render(<OtherEditions contest={contest()} />, { queryClient: queryClient() })
    expect(await screen.findByText('listă de candidați incompletă, fără clasament')).toBeInTheDocument()
  })

  it('goes away when no other edition is served', async () => {
    const { container } = render(<OtherEditions contest={contest()} />, { queryClient: queryClient() })
    await waitFor(() => expect(container).toBeEmptyDOMElement())
  })
})

describe('what else was voted that day', () => {
  const EVENT = event({ occurrences: [day('2024-06-09', { offices: [{ office: 'mayor', contests: 3186 }, { office: 'local_council', contests: 3186 }, { office: 'county_council', contests: 41 }] })] })

  it('offers the place’s and the county’s other contests of the day, only for the offices the day had', async () => {
    served.set('ro:local:2024:2024-06-09:local_council:uat:100004', result())
    served.set('ro:local:2024:2024-06-09:county_council:county:IS', result())
    render(<SameDay contest={contest()} event={EVENT} />, { queryClient: queryClient() })
    const region = await screen.findByRole('region', { name: 'În aceeași zi' })
    await waitFor(() => expect(within(region).getAllByRole('link').map((link) => link.textContent)).toEqual(['Consiliu local', 'Consiliu județean']))
    expect(region).toHaveTextContent('în același loc')
    expect(region).toHaveTextContent('în tot județul')
    expect(asked()).not.toContain('ro:local:2024:2024-06-09:county_council_president:county:IS')
  })

  it('keeps one card when the other’s read fails, says so, and reads it again', async () => {
    served.set('ro:local:2024:2024-06-09:county_council:county:IS', result())
    served.set('ro:local:2024:2024-06-09:local_council:uat:100004', 'down')
    render(<SameDay contest={contest()} event={EVENT} />, { queryClient: queryClient() })
    expect(await screen.findByRole('link', { name: 'Consiliu județean' })).toBeInTheDocument()
    expect(await screen.findByRole('alert')).toHaveTextContent('Unele rezultate nu s-au încărcat.')
    served.set('ro:local:2024:2024-06-09:local_council:uat:100004', result())
    fireEvent.click(screen.getByRole('button', { name: 'Încearcă din nou' }))
    expect(await screen.findByRole('link', { name: 'Consiliu local' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('says on its card that a contest was annulled', async () => {
    served.set('ro:local:2024:2024-06-09:local_council:uat:100004', result({ contest: { status: 'annulled' } }))
    render(<SameDay contest={contest()} event={EVENT} />, { queryClient: queryClient() })
    expect(await screen.findByText('scrutin anulat')).toBeInTheDocument()
  })

  it('asks a sector for the Capital’s own two races, and a commune for neither', async () => {
    const offices = [{ office: 'mayor', contests: 3186 }, { office: 'general_mayor', contests: 1 }, { office: 'general_council', contests: 1 }]
    const capital = event({ occurrences: [day('2024-06-09', { offices })] })
    const sector = contest({ contestKey: 'ro:local:2024:2024-06-09:mayor:uat:179150', jurisdiction: { placeKey: 'uat:179150', placeType: 'uat', sirutaCode: '179150', countyCode: 'B', name: 'SECTORUL 2', countyName: 'MUNICIPIUL BUCUREȘTI' } })
    served.set('ro:local:2024:2024-06-09:general_mayor:uat:179132', result())
    render(<SameDay contest={sector} event={capital} />, { queryClient: queryClient() })
    expect(await screen.findByRole('link', { name: 'Primar general' })).toBeInTheDocument()
    expect(screen.getByText('în tot Bucureștiul')).toBeInTheDocument()
    fetchElectionResult.mockClear()
    render(<SameDay contest={contest()} event={capital} />, { queryClient: queryClient() })
    expect(asked()).toEqual([])
  })
})

describe('the same race on another day', () => {
  it('links a runoff the place had, and nothing where it had none', async () => {
    served.set('ro:local:2024:2024-06-23:mayor:uat:100004', result())
    const { container, unmount } = render(<OtherDays contest={contest()} event={event()} />, { queryClient: queryClient() })
    expect(await screen.findByRole('link', { name: /balotaj/u })).toHaveAttribute('href', 'ro:local:2024:2024-06-23:mayor:uat:100004')
    expect(container.querySelectorAll('a')).toHaveLength(1)
    unmount()

    served.clear()
    const without = render(<OtherDays contest={contest()} event={event()} />, { queryClient: queryClient() })
    await waitFor(() => expect(fetchElectionResult).toHaveBeenCalledTimes(2))
    expect(without.container).toBeEmptyDOMElement()
  })

  it('says beside the link that the other day’s vote was annulled', async () => {
    served.set('ro:local:2024:2024-06-23:mayor:uat:100004', result({ contest: { status: 'annulled' } }))
    render(<OtherDays contest={contest()} event={event()} />, { queryClient: queryClient() })
    expect(await screen.findByRole('link', { name: /balotaj, anulat$/u })).toBeInTheDocument()
  })

  it('links a president’s other round from the election itself, without asking for it', () => {
    const rounds = ['2025-05-04', '2025-05-18'].map((date) => day(date, { occurrenceKey: `ro:presidential:2025:${date}`, offices: [{ office: 'president', contests: 1 }] }))
    render(<OtherDays contest={contest({ contestKey: 'ro:presidential:2025:2025-05-18:president:national', occurrenceKey: 'ro:presidential:2025:2025-05-18', office: 'president', jurisdiction: { placeKey: 'national', placeType: 'national', sirutaCode: null, countyCode: null, name: null, countyName: null } })} event={event({ occurrences: rounds })} />, { queryClient: queryClient() })
    expect(screen.getByRole('link')).toHaveAttribute('href', 'ro:presidential:2025:2025-05-04:president:national')
    expect(fetchElectionResult).not.toHaveBeenCalled()
  })

  it('links the contest that replaced this one, its event unread too', () => {
    render(<OtherDays contest={contest({ status: 'annulled', replacedBy: 'ro:local:2024:2024-07-07:mayor:uat:100004' })} event={null} />, { queryClient: queryClient() })
    expect(screen.getByRole('link', { name: 'Scrutinul care l-a înlocuit' })).toBeInTheDocument()
  })

  it('links the contest that replaced this one', () => {
    render(<OtherDays contest={contest({ status: 'annulled', replacedBy: 'ro:local:2024:2024-07-07:mayor:uat:100004' })} event={event({ occurrences: [day('2024-06-09')] })} />, { queryClient: queryClient() })
    expect(screen.getByRole('link', { name: 'Scrutinul care l-a înlocuit' })).toHaveAttribute('href', 'ro:local:2024:2024-07-07:mayor:uat:100004')
  })
})
