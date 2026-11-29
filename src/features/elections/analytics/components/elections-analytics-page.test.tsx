import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient, fireEvent, render, screen, waitFor, within } from '@/test/test-utils'
import {
  localMandatesResponseSchema,
  countyCouncilResponseSchema,
  countyMayorRacesResponseSchema,
  countyTurnoutResponseSchema,
  partyResultsResponseSchema,
  placeTurnoutResponseSchema,
  turnoutDaysResponseSchema,
} from '@/schemas/elections-results'
import turnoutFixture from '../lib/fixtures/turnout-2020-2025.json'
import { countyPlacesOf, countyTurnoutOf, turnoutDaysOf } from '../lib/turnout'
import type { ElectionsAnalyticsSearch } from '@/schemas/elections-search'
import fixture from '../lib/fixtures/local-2024-mandates.json'
import racesFixture from '../lib/fixtures/local-2024-mayor-races.json'
import partiesFixture from '../lib/fixtures/national-party-results.json'
import { countyCouncilOf, localMandatesOf } from '../lib/mandates'
import { partyResultsOf } from '../lib/parties'
import { countyRacesOf } from '../lib/races'

const { fetchLocalMandates, fetchCountyCouncil, fetchCountyMayorRaces, fetchPartyResults, fetchTurnoutDays, fetchCountyTurnout, fetchPlaceTurnout, fetchElectionEvents } = vi.hoisted(() => ({
  fetchLocalMandates: vi.fn(),
  fetchCountyCouncil: vi.fn(),
  fetchCountyMayorRaces: vi.fn(),
  fetchPartyResults: vi.fn(),
  fetchTurnoutDays: vi.fn(),
  fetchCountyTurnout: vi.fn(),
  fetchPlaceTurnout: vi.fn(),
  fetchElectionEvents: vi.fn(),
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    search,
    className,
    onClick,
    ...rest
  }: {
    readonly children: ReactNode
    readonly to: string
    readonly search?: unknown
    readonly className?: string
    readonly onClick?: () => void
    readonly 'aria-current'?: 'location' | 'page'
  }) => (
    <a
      href={to}
      className={className}
      aria-current={rest['aria-current']}
      // The address the link writes, from an empty one: what a test can read of a search function.
      data-search={typeof search === 'function' ? JSON.stringify((search as (previous: object) => object)({})) : undefined}
      onClick={(event) => {
        event.preventDefault()
        onClick?.()
      }}
    >
      {children}
    </a>
  ),
}))
vi.mock('../api/elections-analytics-api', () => ({ fetchLocalMandates, fetchCountyCouncil, fetchCountyMayorRaces, fetchPartyResults, fetchTurnoutDays, fetchCountyTurnout, fetchPlaceTurnout }))
vi.mock('../../api/elections-catalog-api', () => ({ fetchElectionEvents }))

const { ElectionsAnalyticsPage } = await import('./elections-analytics-page')

const MANDATES = localMandatesOf(localMandatesResponseSchema.parse(fixture.mandates))
const CJ_COUNCIL = countyCouncilOf(countyCouncilResponseSchema.parse(fixture.countyCouncilCJ))
const CJ_RACES = countyRacesOf([countyMayorRacesResponseSchema.parse(racesFixture.CJ)])
const PARTIES = partyResultsOf(partyResultsResponseSchema.parse(partiesFixture))
const TURNOUT_DAYS = turnoutDaysOf(turnoutDaysResponseSchema.parse(turnoutFixture.days))
const COUNTY_TURNOUT = countyTurnoutOf(countyTurnoutResponseSchema.parse(turnoutFixture.counties))
const CJ_PLACES = countyPlacesOf([placeTurnoutResponseSchema.parse(turnoutFixture.placesCJ)])
const BARE: ElectionsAnalyticsSearch = { tip: undefined, dupa: undefined, judet: undefined }
const onSearchChange = vi.fn()

function renderPage(search: Partial<ElectionsAnalyticsSearch> = {}, initial: typeof MANDATES | null = MANDATES) {
  return render(<ElectionsAnalyticsPage search={{ ...BARE, ...search }} onSearchChange={onSearchChange} {...(initial ? { initialMandates: initial } : {})} />, {
    queryClient: createTestQueryClient(),
  })
}

const sectionTitles = () => screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)

beforeEach(() => {
  fetchLocalMandates.mockReset()
  fetchCountyCouncil.mockReset()
  fetchCountyMayorRaces.mockReset()
  fetchPartyResults.mockReset()
  fetchTurnoutDays.mockReset().mockResolvedValue(TURNOUT_DAYS)
  fetchCountyTurnout.mockReset().mockResolvedValue(COUNTY_TURNOUT)
  fetchPlaceTurnout.mockReset().mockResolvedValue(CJ_PLACES)
  fetchElectionEvents.mockReset().mockResolvedValue({ items: [], page: 1, pageSize: 20, total: 0, hasMore: false })
  onSearchChange.mockReset()
  Element.prototype.scrollIntoView = vi.fn()
})

describe('the analysis page', () => {
  it('opens on the Mandate view for the whole country, with the five views in the bar and its five sections', () => {
    renderPage()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Cine a obținut mandatele la alegerile locale din 2024, în toată țara')
    const views = within(screen.getByRole('navigation', { name: 'Ce citești' })).getAllByRole('link')
    expect(views.map((link) => link.textContent)).toEqual(['Partide', 'Mandate', 'Hartă', 'Prezență', 'Curse'])
    expect(screen.getByRole('link', { name: 'Mandate' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Partide' })).not.toHaveAttribute('aria-current')
    expect(sectionTitles()).toEqual([
      'Primăriile, pe partide',
      'Primăriile, la ultimele trei alegeri locale',
      'Consiliile județene, cele două repartizări',
      'Cine are cele mai multe primării, pe județe',
      'Consilierii locali, pe partide',
    ])
    expect(fetchLocalMandates).not.toHaveBeenCalled()
  })

  it('draws the mandates by party, with a SUSPECT line marked and the two county-council phases apart', () => {
    renderPage()
    const mayors = document.getElementById('mandate-primarii') as HTMLElement
    expect(within(mayors).getByRole('img')).toHaveAccessibleName(expect.stringMatching(/^PSD 1,674, PNL 1,133, UDMR 200, AUR 30, ADU 28, PSD \+ PNL 24, USR 10, Independenți 43, Alte partide 36$/u))
    expect(within(mayors).getAllByText('defect cunoscut').length).toBeGreaterThan(0)
    const council = document.getElementById('mandate-consiliu') as HTMLElement
    expect(within(council).getByText('Prima repartizare')).toBeInTheDocument()
    expect(within(council).getByText('A doua repartizare')).toBeInTheDocument()
    expect(within(council).getByText('1,261')).toBeInTheDocument()
    expect(within(council).getByText('77')).toBeInTheDocument()
  })

  it('reads county and city councils and preserves the missing-data state', async () => {
    fetchCountyCouncil.mockResolvedValue(CJ_COUNCIL)
    const { unmount } = renderPage({ judet: 'CJ' })
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('în județul Cluj')
    const council = document.getElementById('mandate-consiliu') as HTMLElement
    expect(await within(council).findByText('33')).toBeInTheDocument()
    expect(fetchCountyCouncil).toHaveBeenCalledWith('CJ', expect.any(AbortSignal))
    unmount()

    fetchCountyCouncil.mockResolvedValue({ first:null,second:null })
    renderPage({ judet: 'B' })
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('în București')
    expect(await within(document.getElementById('mandate-primarii') as HTMLElement).findByText('Nu e încă în date.')).toBeInTheDocument()
    expect(await within(document.getElementById('mandate-consiliu') as HTMLElement).findByText('Consiliul General al Municipiului București')).toBeInTheDocument()
    expect(screen.getByText('București: mandatele nu sunt încă în date.')).toBeInTheDocument()
    expect(fetchCountyCouncil).toHaveBeenCalledWith('B',expect.any(AbortSignal))
  })

  it('shows the separately published General Council phases and final seats', async () => {
    const line = (value:number) => [{line:'psd',value,suspect:false}]
    fetchCountyCouncil.mockResolvedValue({first:line(51),second:line(4),final:line(55)})
    renderPage({judet:'B'})
    const council=within(document.getElementById('mandate-consiliu') as HTMLElement)
    expect(await council.findByText('Mandate în repartizarea finală')).toBeInTheDocument()
    expect(council.getAllByText('55').length).toBeGreaterThan(0)
    expect(council.getAllByText('51').length).toBeGreaterThan(0)
    expect(council.getAllByText('4').length).toBeGreaterThan(0)
  })

  it('names a tie and a county without figures on the tiles, and a tile chooses its county', () => {
    renderPage()
    const tiles = document.getElementById('mandate-judete') as HTMLElement
    expect(within(tiles).getByRole('button', { name: 'Cluj: PNL 51' })).toBeInTheDocument()
    expect(within(tiles).getByRole('button', { name: 'București: nu e încă în date' })).toBeInTheDocument()
    expect(within(tiles).getByRole('button', { name: 'Arad: nu e încă în date' })).toBeInTheDocument()
    fireEvent.click(within(tiles).getByRole('button', { name: 'Cluj: PNL 51' }))
    expect(onSearchChange).toHaveBeenCalledWith({ ...BARE, judet: 'CJ' })
  })

  it('marks a tile whose leading party has a known defect, in its label and on the tile', () => {
    const counties = MANDATES.counties.map((county) =>
      county.code === 'CJ' ? { ...county, mayors: (county.mayors ?? []).map((row, index) => (index === 0 ? { ...row, suspect: true } : row)) } : county,
    )
    renderPage({}, { ...MANDATES, counties })
    const tiles = document.getElementById('mandate-judete') as HTMLElement
    expect(within(tiles).getByRole('button', { name: 'Cluj: PNL 51, defect cunoscut' })).toBeInTheDocument()
    expect(within(tiles).getByRole('button', { name: 'Covasna: UDMR 34' })).toBeInTheDocument()
  })

  it('says what the national figures leave out, as the API names it', () => {
    const { unmount } = renderPage()
    expect(screen.getByRole('region', { name: 'Cifre-cheie' })).toHaveTextContent('fără București')
    unmount()
    renderPage({}, { ...MANDATES, missing: ['B', 'CJ'] })
    expect(screen.getByRole('region', { name: 'Cifre-cheie' })).toHaveTextContent('fără București, Cluj')
    expect(screen.getByRole('button', { name: /2 atenționări/u })).toBeInTheDocument()
  })

  it('lists every section of a view not drawn yet, each saying what it will draw, with no figures band', () => {
    renderPage({ tip: 'harta', judet: 'CJ' })
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Unde e puternic fiecare partid')
    expect(screen.getByRole('heading', { level: 1 })).not.toHaveTextContent('Cluj')
    expect(sectionTitles()).toEqual(['Putere', 'Schimbare', 'Primării', 'Fluxuri', 'Prezență', 'Diferențe'])
    expect(screen.getAllByText('În curând')).toHaveLength(4)
    expect(screen.getAllByText('Încă nu e în date')).toHaveLength(2)
    expect(screen.queryByRole('region', { name: 'Cifre-cheie' })).not.toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Județul' })).not.toBeInTheDocument()
  })

  it('links each view keeping the county and dropping the section, and opens on the section the address names', () => {
    renderPage({ judet: 'CJ', dupa: 'consilieri' })
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('link', { name: 'Curse' })).toHaveAttribute('data-search', JSON.stringify({ tip: 'curse', judet: 'CJ' }))
    expect(screen.getByRole('link', { name: 'Curse' })).toHaveAttribute('href', '/alegeri/analize')
  })

  it('shows a failed read as a failure with a retry, never as zero', async () => {
    fetchLocalMandates.mockRejectedValue(new Error('down'))
    renderPage({}, null)
    const errors = await screen.findAllByText('Nu am putut citi mandatele.')
    expect(errors).toHaveLength(5)
    expect(screen.queryByText('0')).not.toBeInTheDocument()
  })
})

describe('the Curse view', () => {
  it('asks for a county first, reads nothing, and a tile chooses one', () => {
    renderPage({ tip: 'curse' }, null)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Cât de strânse au fost cursele pentru primărie, într-un județ')
    expect(screen.getByRole('combobox', { name: 'Județul' })).toHaveDisplayValue('Alege un județ')
    expect(screen.getAllByText('Alege un județ mai sus.')).toHaveLength(4)
    expect(fetchCountyMayorRaces).not.toHaveBeenCalled()
    expect(fetchLocalMandates).not.toHaveBeenCalled()
    fireEvent.click(within(screen.getByRole('list', { name: 'Alege un județ' })).getByRole('button', { name: 'Cluj' }))
    expect(onSearchChange).toHaveBeenCalledWith({ ...BARE, tip: 'curse', judet: 'CJ' })
  })

  it('draws a county’s races: the figures, the gaps, the closest races and the candidates', async () => {
    fetchCountyMayorRaces.mockResolvedValue(CJ_RACES)
    renderPage({ tip: 'curse', judet: 'CJ' })
    const figures = screen.getByRole('region', { name: 'Cifre-cheie' })
    expect(await within(figures).findByText('Curse pentru primărie')).toBeInTheDocument()
    expect(fetchCountyMayorRaces).toHaveBeenCalledWith('CJ', expect.any(AbortSignal))
    const closest = within(document.getElementById('curse-stranse') as HTMLElement).getAllByRole('listitem')
    expect(closest).toHaveLength(10)
    expect(closest[0]).toHaveTextContent('1.63 puncte')
    expect(within(document.getElementById('curse-candidati') as HTMLElement).getByText('10+')).toBeInTheDocument()
    expect(within(document.getElementById('curse-diferente') as HTMLElement).getByText(/3 cu un singur candidat/u)).toBeInTheDocument()
  })

  it('names an independent „independent", never by a name', async () => {
    const withIndependent = {
      ...CJ_RACES,
      races: [{ ...CJ_RACES.races[0], marginPoints: 0.01, leader: { line: 'ind' as const, label: null, votes: 10 } } as (typeof CJ_RACES.races)[number], ...CJ_RACES.races.slice(1)],
    }
    fetchCountyMayorRaces.mockResolvedValue(withIndependent)
    renderPage({ tip: 'curse', judet: 'CJ', dupa: 'stranse' })
    const first = (await within(document.getElementById('curse-stranse') as HTMLElement).findAllByRole('listitem'))[0]
    expect(first).toHaveTextContent('independent')
  })

  it('shows a failed read as a failure with a retry, never as no races', async () => {
    fetchCountyMayorRaces.mockRejectedValue(new Error('down'))
    renderPage({ tip: 'curse', judet: 'CJ' })
    await screen.findAllByText('Nu am putut citi cursele.')
    const failed = ['diferente', 'stranse', 'candidati', 'tip'].filter((key) => within(document.getElementById(`curse-${key}`) as HTMLElement).queryByText('Nu am putut citi cursele.'))
    expect(failed).toEqual(['diferente', 'stranse', 'candidati', 'tip'])
  })

  it('reads no mandates: another view never pays for the Mandate view’s read', () => {
    renderPage({ tip: 'curse' }, null)
    expect(fetchLocalMandates).not.toHaveBeenCalled()
  })
})

describe('the Partide view', () => {
  const section = (key: string) => document.getElementById(`partide-${key}`) as HTMLElement

  it('answers for the country, reads the party results once and no mandates, and draws four sections', async () => {
    fetchPartyResults.mockResolvedValue(PARTIES)
    renderPage({ tip: 'partide' }, null)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Cum au votat românii partidele, de la o alegere la alta')
    expect(screen.queryByRole('combobox', { name: 'Județul' })).not.toBeInTheDocument()
    const figures = screen.getByRole('region', { name: 'Cifre-cheie' })
    expect(await within(figures).findByText('Cel mai votat la Cameră, 2024: PSD')).toBeInTheDocument()
    expect(within(figures).getByText('Cel mai mare câștig la Cameră: AUR')).toBeInTheDocument()
    expect(sectionTitles()).toEqual(['Camera și Senatul, de la o alegere la alta', 'Partid cu partid', 'Cine a câștigat și cine a pierdut', 'Cum s-au împărțit voturile la fiecare alegere', 'Clasament'])
    expect(fetchPartyResults).toHaveBeenCalledTimes(1)
    expect(fetchLocalMandates).not.toHaveBeenCalled()
  })

  it('draws a party missing in 2020 as one point, never from zero; USR PLUS on the USR line', async () => {
    fetchPartyResults.mockResolvedValue(PARTIES)
    renderPage({ tip: 'partide' }, null)
    const [chamber] = await within(section('timp')).findAllByRole('img')
    expect(chamber).toHaveAccessibleName(expect.stringContaining('SOS România: 2020 nu apare în date, 2024 7.4%'))
    expect(chamber).toHaveAccessibleName(expect.stringContaining('USR: 2020 15.4%, 2024 12.4%'))
    // The marks themselves: SOS has its 2024 point and no line from 2020; USR has both points and the line.
    expect(chamber?.querySelector('line[data-line="sos"]')).toBeNull()
    expect(chamber?.querySelectorAll('[data-mark="sos"] circle')).toHaveLength(1)
    expect(chamber?.querySelector('line[data-line="usr"]')).not.toBeNull()
    expect(chamber?.querySelectorAll('[data-mark="usr"] circle')).toHaveLength(2)
  })

  it('keeps every mark visible where two points coincide (POT and UDMR in the Senate, 2024)', async () => {
    fetchPartyResults.mockResolvedValue(PARTIES)
    renderPage({ tip: 'partide' }, null)
    const senate = (await within(section('timp')).findAllByRole('img'))[1]
    // The 2024 point: the last of the line's marks.
    const x = (line: string) => [...(senate?.querySelectorAll(`[data-mark="${line}"] circle`) ?? [])].map((circle) => circle.getAttribute('cx')).pop()
    expect(x('pot')).not.toBe(x('udmr'))
  })

  it('marks a known defect wherever a figure built on it appears', async () => {
    const c2020 = PARTIES.c2020 && { ...PARTIES.c2020, votes: PARTIES.c2020.votes.map((row) => (row.line === 'psd' ? { ...row, suspect: true } : row)) }
    fetchPartyResults.mockResolvedValue({ ...PARTIES, c2020 })
    renderPage({ tip: 'partide' }, null)
    const [chamber] = await within(section('timp')).findAllByRole('img')
    expect(chamber).toHaveAccessibleName(expect.stringContaining('PSD: 2020 28.9%, defect cunoscut, 2024 22.0%'))
    const psdCard = within(section('fise')).getAllByRole('listitem')[0] as HTMLElement
    expect(within(psdCard).getAllByText('defect cunoscut')).toHaveLength(1)
    expect(within(section('castiguri')).getAllByText('defect cunoscut')).toHaveLength(2)
    expect(within(section('ponderi')).getByRole('img', { name: /^Camera 2020: PSD 28\.9%, defect cunoscut/u })).toBeInTheDocument()
  })

  it('labels the missing seat territory on party cards and keeps the national vote share complete', async () => {
    fetchPartyResults.mockResolvedValue(PARTIES)
    renderPage({ tip: 'partide' }, null)
    expect(await within(section('fise')).findAllByText(/mandate \(fără București\)/u)).not.toHaveLength(0)
    expect(within(section('fise')).queryByText(/% \(fără București\)/u)).not.toBeInTheDocument()
  })

  it('draws no change when an election is missing, rather than calling every party new', async () => {
    fetchPartyResults.mockResolvedValue({ ...PARTIES, c2020: null })
    renderPage({ tip: 'partide' }, null)
    expect(await within(section('castiguri')).findAllByText('Una dintre cele două alegeri nu e încă în date.')).toHaveLength(2)
    expect(within(section('castiguri')).queryByText(/Doar în 2024/u)).not.toBeInTheDocument()
  })

  it('shows a missing election’s column as missing, and the others fill their whole', async () => {
    fetchPartyResults.mockResolvedValue({ ...PARTIES, eu2024: null })
    renderPage({ tip: 'partide' }, null)
    const columns = section('ponderi')
    expect(await within(columns).findByText('Nu e încă în date.')).toBeInTheDocument()
    const chamber = within(columns).getByRole('img', { name: /^Camera 2024:/u })
    const grown = [...chamber.querySelectorAll<HTMLElement>('[data-line]')].reduce((sum, block) => sum + Number(block.style.flexGrow), 0)
    expect(grown).toBeCloseTo(1, 9)
  })

  it('dates each election in the sources line', async () => {
    const event = (eventKey: string, activatedAt: string) => ({ eventKey, publication: { activatedAt } })
    fetchElectionEvents.mockResolvedValue({
      items: [event('ro:parliamentary:2020', '2026-10-22T10:00:00Z'), event('ro:parliamentary:2024', '2026-10-22T10:00:00Z'), event('ro:european:2024', '2026-10-22T10:00:00Z'), event('ro:local:2024', '2026-10-20T10:00:00Z')],
      page: 1,
      pageSize: 20,
      total: 4,
      hasMore: false,
    })
    fetchPartyResults.mockResolvedValue(PARTIES)
    renderPage({ tip: 'partide' }, null)
    expect(await screen.findByText(/^Surse: rezultatele oficiale, publicate în platformă: parlamentare 2020 pe October 22, 2026; .*locale 2024 pe October 20, 2026\.$/u)).toBeInTheDocument()
  })

  it('shows gains only for parties both elections name, and lists the others', async () => {
    fetchPartyResults.mockResolvedValue(PARTIES)
    renderPage({ tip: 'partide' }, null)
    const gains = section('castiguri')
    expect(await within(gains).findAllByText('+8.9 pp')).toHaveLength(1)
    expect(within(gains).getAllByText('Doar în 2024: SOS România, POT. Doar în 2020: PMP, PRO România.')).toHaveLength(2)
  })

  it('stacks each election’s votes, the European column with the joint lists, the local one without București', async () => {
    fetchPartyResults.mockResolvedValue(PARTIES)
    renderPage({ tip: 'partide' }, null)
    const columns = section('ponderi')
    expect(await within(columns).findByRole('img', { name: /^Europarlamentare 2024: PSD \+ PNL 48\.6%, ADU 8\.7%, UDMR 6\.5%, AUR 14\.9%/u })).toBeInTheDocument()
    expect(within(columns).queryByText('fără București')).not.toBeInTheDocument()
  })

  it('puts its caveats behind the one marker, read from the figures', async () => {
    fetchPartyResults.mockResolvedValue(PARTIES)
    renderPage({ tip: 'partide' }, null)
    expect(await screen.findByRole('button', { name: /3 atenționări/u })).toBeInTheDocument()
  })

  it('shows a failed read as a failure with a retry, never as zero, and the retry draws the figures', async () => {
    fetchPartyResults.mockRejectedValueOnce(new Error('down')).mockResolvedValue(PARTIES)
    renderPage({ tip: 'partide' }, null)
    expect(await screen.findAllByText('Nu am putut citi rezultatele partidelor.')).toHaveLength(4)
    expect(screen.queryByText('0')).not.toBeInTheDocument()
    fireEvent.click(within(section('timp')).getByRole('button', { name: /Reîncearcă|Încearcă din nou/u }))
    expect(await within(section('timp')).findAllByRole('img')).toHaveLength(2)
  })
})

describe('the Prezență view', () => {
  const section = (key: string) => document.getElementById(`prezenta-${key}`) as HTMLElement
  const ANNULLED = {
    items: [{ eventKey: 'ro:presidential:2024', publication: null, occurrences: [{ occurrenceKey: 'ro:presidential:2024:2024-11-24', status: 'annulled' }] }],
    page: 1,
    pageSize: 20,
    total: 1,
    hasMore: false,
  }

  it('answers for the country, asks a county only for the localities, and reads no mandates', async () => {
    renderPage({ tip: 'prezenta' }, null)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Câți au votat, unde și când, în toată țara')
    expect(screen.getByRole('combobox', { name: 'Județul' })).toHaveDisplayValue('Toată țara')
    expect(await within(section('localitati')).findByRole('list', { name: 'Alege un județ' })).toBeInTheDocument()
    expect(fetchPlaceTurnout).not.toHaveBeenCalled()
    expect(fetchLocalMandates).not.toHaveBeenCalled()
  })

  // Owner, 29 November 2026: a rate only where the API serves one; otherwise both counts with what each takes in.
  it('shows both counts every day, a rate only where the API serves one, what the counts take in, and the annulled round', async () => {
    fetchElectionEvents.mockResolvedValue(ANNULLED)
    renderPage({ tip: 'prezenta' }, null)
    const days = await within(section('timp')).findByRole('img')
    // Each note's number sits on the count it qualifies: 1 the protocol's lists, 2 the roll inside Romania, 3 postal envelopes.
    expect(days).toHaveAccessibleName(expect.stringContaining('Parlamentare 2024, Dec 1, 2024: 9.45 mil. [3], rata nu e în date, înscriși pe liste: 19.50 mil. [1]'))
    expect(days).toHaveAccessibleName(expect.stringContaining('Europarlamentare 2024, Jun 9, 2024: 9.44 mil., rata nu e în date, înscriși pe liste: 18.03 mil. [2]'))
    expect(days).toHaveAccessibleName(expect.stringContaining('Prezidențiale 2025, turul 2, May 18, 2025: 11.64 mil. [3], rata nu e în date, înscriși pe liste: 18.00 mil.'))
    expect(days).toHaveAccessibleName(expect.not.stringContaining('calculată'))
    expect(within(section('timp')).getByText('Registrul cuprinde listele din țară. Participanții includ și alegătorii care au votat în străinătate.')).toBeInTheDocument()
    expect(within(section('timp')).getByText('Participanții includ și plicurile votului prin corespondență.')).toBeInTheDocument()
    expect(await within(section('timp')).findByText('tur anulat')).toBeInTheDocument()
    expect(section('timp').querySelector('[data-day="p2024"]')?.className).toContain('repeating-linear-gradient')
  })

  it('draws abroad as a share of all votes, never a rate, and leaves the local elections out of it', async () => {
    renderPage({ tip: 'prezenta' }, null)
    const abroad = section('strainatate')
    expect(await within(abroad).findByText('Prezidențiale 2025, turul 2')).toBeInTheDocument()
    expect(within(abroad).getByText('14.1%')).toBeInTheDocument()
    expect(within(abroad).queryByText('Locale 2024')).not.toBeInTheDocument()
  })

  it('maps the counties on the days with served county rates, a chosen county ringed, and tables the local councils', async () => {
    renderPage({ tip: 'prezenta', judet: 'CJ' }, null)
    const maps = section('judete')
    expect(await within(maps).findByRole('list', { name: 'Prezidențiale 2025, turul 2' })).toBeInTheDocument()
    expect(within(maps).getAllByRole('button', { name: 'Cluj: 69.61%' })[0]).toHaveAttribute('aria-pressed', 'true')
    expect(within(maps).getByRole('button', { name: 'Alba: 55.93%' })).toBeInTheDocument()
    // Four maps and their steps: the local councils serve no county rate, so they get a table, not a map.
    expect(within(maps).queryByRole('list', { name: 'Locale 2024' })).not.toBeInTheDocument()
    expect(within(maps).getByRole('list', { name: 'Pașii prezenței' })).toBeInTheDocument()
    const table = within(maps).getByRole('table', { name: /^Locale 2024:/u })
    expect(within(table).getAllByRole('row')).toHaveLength(43)
    expect(within(within(table).getByRole('rowheader', { name: 'Cluj' }).closest('tr') as HTMLElement).getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['312,271', '623,716'])
    expect(within(maps).getByText(/^Formularul însumează mai multe liste/u)).toBeInTheDocument()
  })

  it('keeps the counts of a county the map has no served rate for, in its tile and under the map', async () => {
    const gap = { ...COUNTY_TURNOUT, eu2024: { ...COUNTY_TURNOUT.eu2024, rates: COUNTY_TURNOUT.eu2024.rates.filter((county) => county.code !== 'CJ') } }
    fetchCountyTurnout.mockResolvedValue(gap)
    renderPage({ tip: 'prezenta' }, null)
    const map = await within(section('judete')).findByRole('list', { name: 'Europarlamentare 2024' })
    expect(within(map).getByRole('button', { name: 'Cluj: fără rată; au votat 336,749, înscriși pe liste 614,765' })).toHaveClass('border-dashed')
    expect(within(map.closest('figure') as HTMLElement).getByText('Cluj: fără rată; au votat 336,749, înscriși pe liste 614,765')).toBeInTheDocument()
  })

  it('reads a county’s localities at the Chamber and keeps every one as a row of counts, with no rate ranking unserved', async () => {
    renderPage({ tip: 'prezenta', judet: 'CJ' }, null)
    const places = section('localitati')
    const table = await within(places).findByRole('table')
    expect(within(table).getAllByRole('rowheader')).toHaveLength(81)
    const cluj = within(table).getByRole('rowheader', { name: 'MUNICIPIUL CLUJ-NAPOCA' }).closest('tr') as HTMLElement
    expect(within(cluj).getAllByRole('cell').slice(0, 2).map((cell) => cell.textContent)).toEqual(['156,743', '281,339'])
    expect(within(places).queryByRole('img', { name: /^Camera 2024:/u })).not.toBeInTheDocument()
    expect(within(places).queryByText('Cea mai mică prezență, 2024')).not.toBeInTheDocument()
    expect(fetchPlaceTurnout).toHaveBeenCalledWith('CJ', expect.any(AbortSignal))
    expect(fetchPlaceTurnout).toHaveBeenCalledTimes(1)
  })

  it('shows a failed read as a failure with a retry, never as zero, and the retry draws the days', async () => {
    fetchTurnoutDays.mockRejectedValueOnce(new Error('down')).mockResolvedValue(TURNOUT_DAYS)
    renderPage({ tip: 'prezenta' }, null)
    await waitFor(() => expect(screen.getAllByText('Nu am putut citi prezența.')).toHaveLength(2))
    expect(within(section('timp')).getByText('Nu am putut citi prezența.')).toBeInTheDocument()
    expect(within(section('strainatate')).getByText('Nu am putut citi prezența.')).toBeInTheDocument()
    expect(screen.queryByText('0 mil.')).not.toBeInTheDocument()
    fireEvent.click(within(section('timp')).getByRole('button', { name: 'Încearcă din nou' }))
    expect(await within(section('timp')).findByRole('img')).toHaveAccessibleName(expect.stringContaining('Parlamentare 2024'))
  })

  it('marks the annulled round on the abroad rows too, even before the events load', async () => {
    fetchElectionEvents.mockReturnValue(new Promise(() => undefined))
    renderPage({ tip: 'prezenta' }, null)
    const row = (await within(section('strainatate')).findByText('Prezidențiale 2024, turul 1')).closest('li') as HTMLElement
    expect(within(row).getByText('tur anulat')).toBeInTheDocument()
  })

  it('makes no rate by type of place from localities without a served rate', async () => {
    renderPage({ tip: 'prezenta', judet: 'CJ' }, null)
    const kinds = section('tip')
    expect(await within(kinds).findByText('API-ul nu dă rate pe localitățile acestui județ; cifrele fiecărei localități sunt la Localități.')).toBeInTheDocument()
    expect(within(kinds).queryByText('Comune')).not.toBeInTheDocument()
  })
})
