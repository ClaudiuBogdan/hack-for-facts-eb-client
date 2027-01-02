import { mockAllIsIntersecting } from 'react-intersection-observer/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient, fireEvent, render, screen, within } from '@/test/test-utils'
import type { ElectionContestsSearch, ElectionOccurrence } from '@/schemas/elections-catalog'
import { day, event, pageOf, result, turnout, votes } from '../../test/catalog-fixtures'
import { paintOf, type Contender } from '../lib/contenders'
import { sourcesOf, viewOf, type View } from '../lib/election-views'
import type { Edition } from '../hooks/use-editions'

/** The election page's sections on their own: the states a whole page does not reach. */

const api = vi.hoisted(() => ({ fetchElectionEventsPage: vi.fn(), fetchElectionResult: vi.fn(), fetchElectionScopePlaces: vi.fn(), fetchElectionEvent: vi.fn(), fetchElectionContests: vi.fn(), fetchElectionContest: vi.fn(), fetchEditionResults: vi.fn() }))
const analytics = vi.hoisted(() => ({ fetchMapCounties: vi.fn(), fetchTurnoutDays: vi.fn(), fetchPresidentMap: vi.fn(), fetchReferendumCounties: vi.fn() }))
vi.mock('@tanstack/react-router', async (importOriginal) => {
  const { MockElectionsLink } = await import('@/features/elections/test/elections-router-mock')
  return { ...(await importOriginal<typeof import('@tanstack/react-router')>()), Link: MockElectionsLink }
})
vi.mock('../../api/elections-catalog-api', () => api)
vi.mock('../../analytics/api/elections-analytics-api', () => analytics)

const { EditionStrip } = await import('./edition-strip')
const { TurnoutSection } = await import('./turnout-section')
const { CountyTotals } = await import('./county-totals')
const { CountyStory } = await import('./county-story')
const { countyOnlyOffices } = await import('../../lib/election-days')

const draw = (ui: React.ReactElement) => render(ui, { queryClient: createTestQueryClient() })
const place = (code: string, name: string) => ({ place: { placeKey: `county:${code}`, placeType: 'county', sirutaCode: null, countyCode: code, name, countyName: name } })
const leader: Contender = { key: 'k', name: 'PSD', line: 'psd', paint: paintOf('psd'), votes: null, share: 0.45, seats: null, awarded: false, suspect: false, bucket: false, minority: false }
const edition = (year: number, extra: Partial<Edition> = {}): Edition => ({ eventKey: `ro:parliamentary:${year}`, year, label: String(year), state: 'first', leader, part: 0.45, bySeats: false, invalid: false, ...extra })

beforeEach(() => {
  vi.resetAllMocks()
  api.fetchElectionEventsPage.mockResolvedValue(pageOf([]))
  api.fetchElectionScopePlaces.mockResolvedValue(pageOf([place('AB', 'ALBA'), place('CJ', 'CLUJ')]))
})

describe('the strip of years', () => {
  const strip = (editions: readonly Edition[], listing: 'ready' | 'pending' | 'error' = 'ready', onRetry: (() => void) | null = null) => draw(<EditionStrip family="parliamentary" editions={editions} listing={listing} current="ro:parliamentary:2016" onRetry={onRetry} />)

  it('gives a share only of votes, says an order by seats, and marks the year being read', () => {
    strip([edition(1990, { leader: { ...leader, name: 'FSN' }, part: null, bySeats: true }), edition(2016)])
    const [old, here] = screen.getAllByRole('link')
    expect(old).toHaveTextContent(/^1990 FSN\s+după mandate$/u)
    expect(old).not.toHaveTextContent('%')
    expect(here).toHaveTextContent(/^2016 PSD 45%/u)
  })

  it('says a referendum was not validated', () => {
    draw(<EditionStrip family="referendum" editions={[edition(2018, { leader: { ...leader, name: 'Da' }, invalid: true }), edition(2019)]} listing="ready" current="x" onRetry={null} />)
    expect(screen.getAllByRole('link')[0]).toHaveTextContent('nevalidat')
    expect(screen.getAllByRole('link')[1]).not.toHaveTextContent('nevalidat')
  })

  it('keeps its room while the years are read, and says when they failed', () => {
    const onRetry = vi.fn()
    const { unmount } = strip([edition(2016)], 'pending')
    expect(screen.getByRole('status')).toHaveTextContent('Se încarcă')
    unmount()
    strip([edition(2016)], 'error', onRetry)
    fireEvent.click(within(screen.getByRole('alert')).getByRole('button', { name: 'Încearcă din nou' }))
    expect(onRetry).toHaveBeenCalledOnce()
  })
})

const occurrence = (family: string, year: number, date: string, extra: Partial<ElectionOccurrence>) => day(date, { occurrenceKey: `ro:${family}:${year}:${date}`, eventKey: `ro:${family}:${year}`, ...extra })
const office = (name: string, extra: Partial<ElectionOccurrence['offices'][number]> = {}) => ({ office: name, contests: 3186, hasNationalTotals: true, firstCountyTotal: 'county:AB', ...extra })
const local = event({ eventKey: 'ro:local:2024', occurrences: [occurrence('local', 2024, '2024-06-09', { offices: [office('local_council')] })] })
const councils = (): View => {
  const [source] = sourcesOf(local).filter((item) => item.kind === 'result')
  if (source?.kind !== 'result') throw new Error('no councils')
  return viewOf(source, result({ tallies: [votes('PARTIDUL SOCIAL DEMOCRAT', '60', '60.00'), votes('PARTIDUL NAȚIONAL LIBERAL', '40', '40.00')], race: null }))
}

describe('the turnout by year', () => {
  it('says the annulled round among the others', async () => {
    analytics.fetchTurnoutDays.mockResolvedValue([{ key: 'p2019b', voted: 100 }, { key: 'p2024', voted: 90 }, { key: 'p2025b', voted: 110 }])
    const president = event({ eventKey: 'ro:presidential:2019', family: 'presidential', year: 2019 })
    draw(<TurnoutSection event={president} view={{ ...councils(), result: result() }} label={null} onlyCountry={false} />)
    mockAllIsIntersecting(true)
    const years = (await screen.findByRole('heading', { name: 'Câți au votat în ultimul tur, pe ani' })).parentElement!
    expect(within(years).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['2019100', '2024anulat90', '2025110'])
  })
})

describe('an office’s totals in one county', () => {
  const old = event({ eventKey: 'ro:local:2020', year: 2020, occurrences: [occurrence('local', 2020, '2020-09-27', { offices: [office('local_council', { hasNationalTotals: false }), office('county_council', { firstCountyTotal: null, hasNationalTotals: false })] })] })
  const onSearchChange = vi.fn()
  const totals = (shown: typeof old, search: ElectionContestsSearch) => draw(<CountyTotals event={shown} day={shown.occurrences[0]!} offices={['local_council']} search={search} onSearchChange={onSearchChange} />)
  const seats = result({ tallies: [votes('PARTIDUL NAȚIONAL LIBERAL', '467', null, { measure: 'mandates', allocationPhase: 'final' })], turnout: [], race: null })

  it('opens on the first county where the country has no total, says the votes are missing and what qualifies the figures', async () => {
    api.fetchElectionResult.mockResolvedValue(seats)
    totals(old, {})
    expect(await screen.findByText('467 de mandate')).toBeInTheDocument()
    expect(screen.getByText('Voturile nu sunt în date; ordinea este după mandate.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /De știut despre aceste cifre/u })).toBeInTheDocument()
    fireEvent.change(await screen.findByRole('combobox', { name: 'Județ' }), { target: { value: 'CJ' } })
    expect(onSearchChange).toHaveBeenCalledWith({ zona: 'CJ' })
  })

  it('offers only the choice where the country’s total stands above, and lets a chosen county go', async () => {
    const { unmount } = totals(local, {})
    expect(await screen.findByRole('option', { name: 'Cluj' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Județ' })).toHaveDisplayValue('Alege un județ')
    expect(api.fetchElectionResult).not.toHaveBeenCalled()
    unmount()
    api.fetchElectionResult.mockResolvedValue(seats)
    totals(local, { zona: 'B' })
    expect(await screen.findByText(/aceste rezultate privesc sectoarele/u)).toBeInTheDocument()
    fireEvent.change(screen.getByRole('combobox', { name: 'Județ' }), { target: { value: '' } })
    expect(onSearchChange).toHaveBeenCalledWith({ zona: undefined })
  })

  it('has no way out of a county where the section would not outlive it, or would open on another', async () => {
    api.fetchElectionResult.mockResolvedValue(seats)
    const alba = event({ eventKey: 'ro:parliamentary:2016', family: 'parliamentary', year: 2016, occurrences: [occurrence('parliamentary', 2016, '2016-12-11', { offices: [office('chamber', { contests: 2 })] })] })
    const { unmount } = draw(<CountyTotals event={alba} day={alba.occurrences[0]!} offices={['chamber']} search={{ total: 'chamber', zona: 'AB' }} onSearchChange={onSearchChange} />)
    expect(await screen.findByRole('option', { name: 'Alba' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Alege un județ' })).toBeNull()
    unmount()
    totals(old, { zona: 'CJ' })
    expect(await screen.findByRole('option', { name: 'Cluj' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Alege un județ' })).toBeNull()
  })

  it('gives the votes for a county’s mayors without that round’s own count of town halls, or a defect of it', async () => {
    const mayors = event({ eventKey: 'ro:local:2000', year: 2000, occurrences: [occurrence('local', 2000, '2000-06-04', { offices: [office('mayor')] })] })
    api.fetchElectionResult.mockResolvedValue(result({ tallies: [votes('PARTIDUL DEMOCRAT', '100', '60.00'), votes('PARTIDUL DEMOCRAT', '9', null, { measure: 'mandates', allocationPhase: 'final', status: 'SUSPECT' })], turnout: [turnout('valid', '100')], race: null }))
    draw(<CountyTotals event={mayors} day={mayors.occurrences[0]!} offices={['mayor']} search={{ zona: 'CJ' }} onSearchChange={onSearchChange} />)
    const row = (await screen.findByText('100 de voturi')).closest('li')
    expect(row).toHaveTextContent(/^PD60\.00%100 de voturi$/u)
    fireEvent.click(screen.getByRole('button', { name: /De știut despre aceste cifre/u }))
    expect((await screen.findByText('De știut')).parentElement).not.toHaveTextContent(/Mandatele nu sunt în date|defect cunoscut/u)
  })

  it('is offered for many counties, for an address that names one, and never for by-elections', () => {
    const parliament = (contests: number, kind: ElectionOccurrence['kind'] = 'general') => event({ eventKey: 'ro:parliamentary:2012', family: 'parliamentary', year: 2012, occurrences: [occurrence('parliamentary', 2012, '2012-12-09', { kind, offices: [office('senate', { contests })] })] })
    const offered = (shown: typeof local, zona?: string, total?: string) => countyOnlyOffices(shown, shown.occurrences[0]!, [], { zona, total })
    expect(offered(parliament(43))).toEqual(['senate'])
    // Alba alone, in the oldest parliaments.
    expect(offered(parliament(1))).toEqual([])
    expect(offered(parliament(1), 'AB')).toEqual(['senate'])
    expect(offered(parliament(43, 'partial'))).toEqual([])
    expect(offered(parliament(43, 'partial'), 'CJ')).toEqual([])
    // An older address that names both still answers (Dolj's mayors, 2017).
    expect(offered(parliament(43, 'partial'), 'CJ', 'senate')).toEqual(['senate'])
    expect(countyOnlyOffices(local, local.occurrences[0]!, ['local_council'], { zona: 'CJ' })).toEqual([])
  })
})

describe('the result by county', () => {
  const counties = { ballot: 'lc2024', counties: [{ code: 'B', votes: [{ line: 'psd', value: 6, share: 0.6, suspect: false }, { line: 'pnl', value: 4, share: 0.4, suspect: false }], whole: 10, verified: true }] }
  const story = (county?: string, countryOnly = false) => {
    const view = councils()
    analytics.fetchMapCounties.mockResolvedValue(counties)
    draw(<CountyStory event={local} views={[view]} leading={view.source} countryOnly={countryOnly} edition={undefined} onEditionRetry={null} county={county} onCounty={vi.fn()} />)
    mockAllIsIntersecting(true)
  }

  it('names the General Council in the capital’s county council panel', async () => {
    const shown = event({ occurrences: [day('2024-06-09', { offices: [office('county_council')] })] })
    const source = sourcesOf(shown).find((item) => item.office === 'county_council')
    if (source?.kind !== 'result') throw new Error('no council')
    const view = viewOf(source, result())
    analytics.fetchMapCounties.mockResolvedValue({ ...counties, ballot: 'cj2024' })
    draw(<CountyStory event={shown} views={[view]} leading={source} countryOnly={false} edition={undefined} onEditionRetry={null} county="B" onCounty={vi.fn()} />)
    mockAllIsIntersecting(true)
    const panel = await screen.findByRole('complementary')
    expect(panel).toHaveTextContent('Consiliul General')
    expect(panel).not.toHaveTextContent('Consiliile județene')
  })

  it('gives a council’s every figure in the county chosen, and says București’s are the sectors’', async () => {
    api.fetchElectionResult.mockResolvedValue(result({ race: null, turnout: [turnout('voted', '4567')] }))
    story('B')
    expect(await screen.findByRole('heading', { name: 'București: toate cifrele' })).toBeInTheDocument()
    expect(await screen.findByText('4,567')).toBeInTheDocument()
    expect(screen.getByText(/aceste rezultate privesc sectoarele/u)).toBeInTheDocument()
    expect(api.fetchElectionResult.mock.calls[0]?.[0]).toMatchObject({ office: 'local_council', contestKey: null, jurisdiction: { placeKey: 'county:B' } })
  })

  it('says an office has no counties only where it has none', async () => {
    api.fetchElectionResult.mockResolvedValue(null)
    story('B')
    expect(await screen.findByRole('heading', { name: 'București: toate cifrele' })).toBeInTheDocument()
    expect(screen.queryByText(/doar totalurile naționale/u)).toBeNull()
  })

  it('says a county the data has not, and offers no contest there', async () => {
    story('ZZ')
    expect(await screen.findByText('Județul nu are cifre în date.')).toBeInTheDocument()
    expect(screen.queryByRole('link')).toBeNull()
    expect(api.fetchElectionResult).not.toHaveBeenCalled()
  })
})

describe('a by-election of Parliament', () => {
  it('stands its few seats in a row, and compares no years', async () => {
    const { ElectionPicture } = await import('./election-picture')
    const partial = event({ eventKey: 'ro:parliamentary:2014', family: 'parliamentary', year: 2014, occurrences: [occurrence('parliamentary', 2014, '2014-05-25', { kind: 'partial', offices: [office('chamber', { contests: 0 })] })] })
    const [source] = sourcesOf(partial)
    if (source?.kind !== 'result') throw new Error('no chamber')
    const view = viewOf(source, result({ tallies: [votes('PARTIDUL SOCIAL DEMOCRAT', '60', '60.00'), votes('PARTIDUL SOCIAL DEMOCRAT', '4', null, { measure: 'mandates', allocationPhase: 'final' })], race: null }))
    const { container } = draw(
      <>
        <ElectionPicture event={partial} view={view} views={[view]} onOffice={vi.fn()} />
        <TurnoutSection event={partial} view={view} label={null} onlyCountry={false} />
      </>,
    )
    expect(container.querySelector('circle')).toBeNull()
    expect(screen.getByRole('heading', { name: 'Mandate: 4' })).toBeInTheDocument()
    mockAllIsIntersecting(true)
    expect(analytics.fetchTurnoutDays).not.toHaveBeenCalled()
  })
})
