import { act } from 'react'
import { hydrateRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { QueryClientProvider } from '@tanstack/react-query'
import { TooltipProvider } from '@/components/ui/tooltip'
import { readPlaceForSsr } from '../api/place-api'
import { beforeEach, expect, it, vi } from 'vitest'
import { createTestQueryClient, fireEvent, render, screen, waitFor, within } from '@/test/test-utils'
import { PlacePage } from './place-page'
import { event } from '../../test/catalog-fixtures'

const graphqlQuery = vi.hoisted(() => vi.fn())
vi.mock('@/lib/graphql/graphql-client', async (original) => ({ ...await original<typeof import('@/lib/graphql/graphql-client')>(), graphqlQuery }))
vi.mock('@tanstack/react-router', async () => ({ Link: (await import('../../test/elections-router-mock')).MockElectionsLink }))
vi.mock('../../api/elections-catalog-api', () => ({
  fetchElectionEventsPage: async () => ({
    items: [{ ...event(), occurrences: [
      { occurrenceKey: 'ro:referendum:2007:2007-05-19', referendumValidity: 'valid_binding' },
      { occurrenceKey: 'ro:referendum:2007:2007-11-25:2007-11-25', referendumValidity: 'quorum_not_met' },
    ] }],
  }),
}))

const identity = { siruta: '119386', countyCode: 'MS', countyName: 'Mureș', name: 'Sânger', shape: 'locality' } as const
const aliasesOf = (query: string) => [...query.matchAll(/(\w+): electionResult\(/gu)].map(match => match[1])
const longName = 'Ana Maria Alexandra Exemplu · PSD'
const turnout = { turnout: [{ measure: 'voted', value: '723', status: 'VERIFIED', issues: [], includesDiaspora: false }], participation: null, race: null }

beforeEach(() => {
  graphqlQuery.mockReset().mockImplementation(async (query: string) => {
    if (query.includes('electionIssueDescriptions')) return { electionIssueDescriptions: [{ code: 'HISTORICAL_UAT_BOUNDARIES', description: 'Descriere exemplu.' }] }
    const aliases = aliasesOf(query)
    const tally = { measure: 'votes', allocationPhase: 'none', value: '0', status: 'VERIFIED', issues: ['HISTORICAL_UAT_BOUNDARIES'], share: null }
    return Object.fromEntries(aliases.map(key => {
      if (key === 'mayor2024' || key === 'p2000a') return [key, { ...turnout, tallies: [{ ...tally, share: key === 'mayor2024' ? { percent: '10' } : null, competitor: { kind: 'party', label: 'PARTIDUL SOCIAL DEMOCRAT' }, candidate: { label: 'ANA MARIA ALEXANDRA EXEMPLU' } }] }]
      if (key.startsWith('r2007') || key === 'r2026') return [key, { ...turnout, tallies: [{ ...tally, competitor: { kind: 'ballot_option', label: 'Nu' } }], contest: { ballotQuestion: 'Întrebare exemplu?' } }]
      return [key, null]
    }))
  })
})

it('attributes the turnout rates to a calculation from official figures', () => {
  const row = { rate: 0.5, voted: 50, registered: 100, race: null, notes: [] }
  render(<PlacePage siruta={identity.siruta} initialIdentity={identity} initialTurnouts={{ p2025b: row, eu2024: row }} />, { queryClient: createTestQueryClient() })
  expect(document.body).toHaveTextContent('18 mai 2025, calculată din cifrele oficiale')
  expect(document.body).toHaveTextContent('9 iunie 2024, calculată din cifrele oficiale')
})

it('renders historical ballots, exact-day validity, absent figures and one shared issue marker', async () => {
  render(<PlacePage siruta={identity.siruta} initialIdentity={identity} initialTurnouts={{}} />, { queryClient: createTestQueryClient() })
  const president = screen.getByRole('region', { name: 'Prezidențiale 2000, turul 1' })
  expect(await within(president).findByText(longName)).toBeInTheDocument()
  expect(within(president).getByText('0 voturi')).toBeInTheDocument()
  expect(screen.getByRole('region', { name: 'Prezidențiale 2000, turul 2' })).toHaveTextContent('—')
  for (const [title, validity] of [
    ['Referendum național · May 19, 2007 · întrebarea 1', 'valid, cu efect obligatoriu'],
    ['Referendum național · November 25, 2007 · întrebarea 1', 'nevalid: cvorum neatins'],
    ['Referendum local · June 14, 2026 · întrebarea 1', 'validitatea nu e în date'],
  ]) {
    const question = screen.getByRole('region', { name: title })
    expect(question).toHaveTextContent('Întrebare exemplu?')
    expect(question).toHaveTextContent('0 voturi')
    expect(question).toHaveTextContent(validity)
    expect(question).not.toHaveTextContent('Clasament')
  }
  expect(screen.queryByRole('region', { name: /Referendum local · .*2024/u })).toBeNull()
  // The turnout table names the day the same way.
  const period = /Referendum național · October 6–7, 2018 · întrebarea 1/u
  expect(await screen.findByRole('region', { name: period })).toBeInTheDocument()
  expect(await screen.findByRole('row', { name: period })).toBeInTheDocument()
  expect(await screen.findByRole('row', { name: /Referendum local · June 14, 2026 · întrebarea 1/u })).toBeInTheDocument()
  const marker = screen.getByRole('button', { name: /De știut despre aceste cifre/u })
  fireEvent.click(marker)
  expect(await screen.findByText('Rezultatul corespunde limitelor administrative ale localității la data votului. Acestea pot diferi de limitele actuale.')).toBeInTheDocument()
  expect(graphqlQuery.mock.calls.filter(([query]) => query.includes('electionIssueDescriptions'))).toHaveLength(1)
})

it('keeps the whole printed name and party visible in share and counts-only rows', async () => {
  render(<PlacePage siruta={identity.siruta} initialIdentity={identity} initialTurnouts={{}} />, { queryClient: createTestQueryClient() })
  for (const title of ['Primar, 2024', 'Prezidențiale 2000, turul 1']) {
    const row = within(screen.getByRole('region', { name: title }))
    const label = await row.findByText(longName)
    expect(label).toHaveAttribute('title', 'Ana Maria Alexandra Exemplu · Partidul Social Democrat')
    expect(label).not.toHaveClass('truncate')
    expect(row.getByRole('listitem')).toHaveTextContent(longName)
  }
})

it('prints several independents counted together as „Independenți”, as a contest page does, never under the source’s mark', async () => {
  const read = graphqlQuery.getMockImplementation()!
  const row = (kind: string, label: string, value: string, percent: string) => ({ measure: 'votes', allocationPhase: 'none', value, status: 'VERIFIED', issues: [], share: { percent }, competitor: { kind, label } })
  graphqlQuery.mockImplementation(async (query: string) => {
    const data = await read(query)
    if ('council2024' in data) data.council2024 = { ...turnout, race: { tied: false }, tallies: [row('independents_bucket', '~independent', '7', '60'), row('party', 'PARTIDUL NAȚIONAL LIBERAL', '5', '40')] }
    return data
  })
  render(<PlacePage siruta={identity.siruta} initialIdentity={identity} initialTurnouts={{}} />, { queryClient: createTestQueryClient() })
  const council = within(screen.getByRole('region', { name: 'Consiliul local' }))
  expect(await council.findByText('Independenți')).toBeVisible()
  expect(council.getByText('PNL')).toBeVisible()
  expect(council.queryByText(/~independent/u)).toBeNull()
})

const testedBallots = [
  { key: 'mayor2024', title: 'Primar, 2024', label: longName },
  { key: 'p2000a', title: 'Prezidențiale 2000, turul 1', label: longName },
  { key: 'r2007b', title: 'Referendum național · November 25, 2007 · întrebarea 1', label: 'Întrebare exemplu?' },
]

it.each([...testedBallots.map(ballot => ({ ...ballot, omit: false })), { ...testedBallots[2], omit: true }])(
  'keeps other ballots visible and retries only $key’s batch (missing alias: $omit)', async ({ key, title, label, omit }) => {
    const read = graphqlQuery.getMockImplementation()!
    let fail = true
    graphqlQuery.mockImplementation(async (query: string) => {
      const data = await read(query)
      if (fail && aliasesOf(query).includes(key)) {
        if (!omit) throw new Error('Offline')
        delete data[key]
      }
      return data
    })
    render(<PlacePage siruta={identity.siruta} initialIdentity={identity} initialTurnouts={{}} />, { queryClient: createTestQueryClient() })
    const failed = within(screen.getByRole('region', { name: title }))
    const retry = await failed.findByRole('button', { name: 'Încearcă din nou' })
    for (const other of testedBallots.filter(ballot => ballot.key !== key)) {
      expect(await within(screen.getByRole('region', { name: other.title })).findByText(other.label)).toBeVisible()
    }
    fail = false
    graphqlQuery.mockClear()
    fireEvent.click(retry)
    expect(await failed.findByText(label)).toBeVisible()
    expect(graphqlQuery.mock.calls.map(([query]) => aliasesOf(query).includes(key))).toEqual([true])
  },
)

it.each(['stalled', 'failed'])('renders the original turnout in server HTML with a %s expansion', async mode => {
  graphqlQuery.mockImplementation(async (query: string, _vars: unknown, { signal }: { signal: AbortSignal }) => {
    if (query.includes('ElectionsPlaceIdentity')) return { electionContest: { jurisdiction: {
      ...identity, sirutaCode: identity.siruta, placeType: 'uat', placeKey: 'uat:' + identity.siruta,
    } } }
    if (/p2000a:|eu2007:|r2007b:/u.test(query)) {
      if (mode === 'stalled') await new Promise(resolve => signal.addEventListener('abort', resolve, { once: true }))
      throw new Error('Expansion unavailable')
    }
    return Object.fromEntries(aliasesOf(query).map(key => [key, key === 'mayor2024' ? turnout : null]))
  })
  const seed = await readPlaceForSsr(identity.siruta, new AbortController().signal)
  const html = renderToString(<QueryClientProvider client={createTestQueryClient()}><TooltipProvider>
    <PlacePage siruta={identity.siruta} initialIdentity={seed.identity ?? undefined} initialTurnouts={seed.turnouts} />
  </TooltipProvider></QueryClientProvider>)
  expect(html).toContain('Au votat la alegerile locale')
  expect(html).toMatch(/<td[^>]*>723<\/td>/u)
  // The first places are read beside the turnout; one that is late or fails leaves the page as it is without them.
  expect(graphqlQuery.mock.calls.map(call => call[2].operationName).slice(0, 2)).toEqual(['ElectionsPlaceIdentity', 'ElectionsPlacePageTurnout'])
})

it('renders a historical-only place in server HTML after a current identity miss', async () => {
  graphqlQuery.mockReset().mockResolvedValueOnce({ electionContest: null }).mockResolvedValueOnce({
    p2000a: { place: { placeKey: 'uat:12345', placeType: 'uat', sirutaCode: '12345', name: 'Localitatea Exemplu', countyCode: null, countyName: null } },
  })
  const seed = await readPlaceForSsr('12345', new AbortController().signal)
  const html = renderToString(<QueryClientProvider client={createTestQueryClient()}><TooltipProvider>
    <PlacePage siruta="12345" initialIdentity={seed.identity ?? undefined} initialTurnouts={seed.turnouts} />
  </TooltipProvider></QueryClientProvider>)
  expect(html).toContain('Localitatea Exemplu')
  expect(graphqlQuery.mock.calls.map(call => call[2].operationName)).toEqual(['ElectionsPlaceIdentity', 'ElectionsHistoricalPlace'])
})

it('retries base turnout from its table while successful expansion counts remain visible', async () => {
  const read = graphqlQuery.getMockImplementation()!
  let fail = true
  graphqlQuery.mockImplementation(async (query: string) => {
    if (fail && query.includes('query ElectionsPlacePageTurnout(')) throw new Error('Offline')
    return read(query)
  })
  render(<PlacePage siruta={identity.siruta} initialIdentity={identity} />, { queryClient: createTestQueryClient() })
  const band = within(screen.getByRole('region', { name: 'Câți au votat aici' }))
  const older = await band.findByRole('row', { name: /Prezidențiale 2000, turul 1/u })
  expect(older).toHaveTextContent('723')
  fail = false
  graphqlQuery.mockClear()
  fireEvent.click(band.getByRole('button', { name: 'Încearcă din nou' }))
  expect(await band.findByRole('row', { name: /Locale 2024/u })).toHaveTextContent('723')
  expect(graphqlQuery.mock.calls.map(([query]) => query.includes('query ElectionsPlacePageTurnout('))).toEqual([true])
})

it.each([
  ['63286', '2024', '2024-07-07', 'July 7, 2024'],
  ['34262', '2020', '2020-10-11', 'October 11, 2020'],
  ['60482', '2012', '2012-06-24', 'June 24, 2012'],
  ['51056', '2020', '2021-01-24', 'January 24, 2021'],
])('shows the deciding mayor ballot and contest link for %s', async (siruta, year, date, label) => {
  const contest = `ro:local:${year}:${date}:mayor:uat:${siruta}`
  const read = graphqlQuery.getMockImplementation()!
  graphqlQuery.mockImplementation(async (query: string) => {
    const data = await read(query)
    if (!query.includes(contest)) return data
    const tally = (party: string, value: string) => ({
      measure: 'votes', allocationPhase: 'none', value, status: 'VERIFIED', share: null,
      issues: siruta === '51056' ? ['INCOMPLETE_BALLOT_ROSTER'] : [],
      competitor: { kind: 'party', label: party },
    })
    data['mayor' + year] = query.includes('contest { status }')
      ? { ...turnout, contest: { status: 'held' }, race: siruta === '51056' ? null : { tied: false } }
      : { tallies: siruta === '51056'
          ? [tally('PARTIDUL NAȚIONAL LIBERAL', '2710'), tally('PARTIDUL VERDE', '1184')]
          : [tally('PARTIDUL NAȚIONAL LIBERAL', '1008'), tally('PARTIDUL SOCIAL DEMOCRAT', '1020')] }
    if (siruta === '63286' && query.includes('contest { status }')) {
      data.mayor2024FirstDay = { ...turnout, contest: { status: 'annulled' }, race: { tied: false }, tallies: [] }
    }
    if (siruta === '51056' && query.includes('contest { status }')) {
      data.mayor2020FirstDay = { ...turnout, contest: { status: 'annulled' }, race: { tied: false }, tallies: [] }
    }
    return data
  })
  render(<PlacePage siruta={siruta} initialIdentity={{ ...identity, siruta }} />)
  const card = within(screen.getByRole('region', { name: `Primar, ${year} · ${label}` }))
  expect(await card.findByRole('link')).toHaveAttribute('href', '/alegeri/contest/' + contest)
  if (siruta === '63286') {
    expect(card.getAllByRole('listitem')[0]).toHaveTextContent('PSD')
  }
  if (siruta === '63286' || siruta === '51056') {
    // Only the mayor's ballot was annulled that day, not the local elections (review, 13 December 2026).
    const band = within(screen.getByRole('region', { name: 'Câți au votat aici' }))
    const day = siruta === '63286' ? 'June 9, 2024' : 'September 27, 2020'
    expect(await band.findByRole('row', { name: new RegExp(`Primar · ${day} \\(scrutin anulat\\)`, 'u') })).toHaveTextContent('723')
    expect(band.queryByText(/Locale · .*anulat/u)).toBeNull()
  }
  if (siruta === '51056') expect(card.getByText(/fără clasament/u)).toBeVisible()
})

it('marks an annulled mayor count on its card and in the headline, and never ranks it', async () => {
  const read = graphqlQuery.getMockImplementation()!
  graphqlQuery.mockImplementation(async (query: string) => {
    const data = await read(query)
    if (query.includes('contest { status }') && data.mayor2024) data.mayor2024 = { ...data.mayor2024, contest: { status: 'annulled' }, race: { tied: true } }
    return data
  })
  render(<PlacePage siruta={identity.siruta} initialIdentity={identity} />, { queryClient: createTestQueryClient() })
  const card = within(screen.getByRole('region', { name: 'Primar, 2024' }))
  expect(await card.findByText('Scrutin anulat')).toBeVisible()
  expect(card.queryByText('Egalitate între primii doi.')).toBeNull()
  expect(await screen.findByText('Au votat la scrutinul anulat pentru primar')).toBeVisible()
})

it('names the tab once the browser has read a place the server could not (a 503 with the site’s own title)', async () => {
  document.title = 'Transparenta.eu'
  graphqlQuery.mockImplementation(async (query: string) =>
    query.includes('ElectionsPlaceIdentity')
      ? { electionContest: { jurisdiction: { placeKey: 'uat:119386', placeType: 'uat', sirutaCode: '119386', countyCode: 'MS', name: 'SÂNGER', countyName: 'MUREȘ' } } }
      : Object.fromEntries(aliasesOf(query).map((key) => [key, null])),
  )
  render(<PlacePage siruta={identity.siruta} />, { queryClient: createTestQueryClient() })
  await waitFor(() => expect(document.title).toBe('Sânger (Mureș) — Alegeri — Transparenta.eu'))
})

/** A place whose ballots are scripted: each contestant with its votes, the race as the source gives it. */
type Scripted = { readonly rows: readonly (readonly [name: string, votes: number, percent: string | null, party?: string])[]; readonly race?: { readonly tied: boolean } | null; readonly status?: string; readonly issues?: readonly string[] }
function scriptPlace(place: { readonly siruta: string; readonly name: string; readonly countyCode: string }, ballots: Readonly<Record<string, Scripted>>) {
  const result = (key: string) => {
    const ballot = ballots[key]
    if (!ballot) return null
    return {
      ...turnout,
      race: ballot.race === undefined ? { tied: false } : ballot.race,
      contest: { status: ballot.status ?? 'held' },
      tallies: ballot.rows.map(([label, value, percent, party]) => ({
        measure: 'votes', allocationPhase: 'none', value: String(value), status: 'VERIFIED', issues: ballot.issues ?? [], share: { percent },
        competitor: { kind: party ? 'party' : 'independent', label: party ?? label },
        ...(/^(?:mayor|generalMayor|p)\d/u.test(key) ? { candidate: { label } } : {}),
      })),
    }
  }
  graphqlQuery.mockReset().mockImplementation(async (query: string) => {
    if (query.includes('electionIssueDescriptions')) return { electionIssueDescriptions: [] }
    if (query.includes('ElectionsPlaceIdentity')) return { electionContest: { jurisdiction: { ...place, countyName: null, placeType: 'uat', sirutaCode: place.siruta, placeKey: `uat:${place.siruta}` } } }
    return Object.fromEntries(aliasesOf(query).map(key => [key, result(key)]))
  })
}
const pageOf = (seed: Awaited<ReturnType<typeof readPlaceForSsr>>, siruta: string) => (
  <QueryClientProvider client={createTestQueryClient()}><TooltipProvider>
    <PlacePage siruta={siruta} initialIdentity={seed.identity ?? undefined} initialTurnouts={seed.turnouts} leads={seed.leads} />
  </TooltipProvider></QueryClientProvider>
)
async function serve(place: Parameters<typeof scriptPlace>[0], ballots: Parameters<typeof scriptPlace>[1]) {
  scriptPlace(place, ballots)
  const seed = await readPlaceForSsr(place.siruta, new AbortController().signal)
  const box = document.createElement('div')
  box.innerHTML = renderToString(pageOf(seed, place.siruta))
  const blockOf = (title: RegExp) => [...box.querySelectorAll('section[aria-label]')].find(section => title.test(section.getAttribute('aria-label') ?? ''))
  return { box, seed, blockOf, first: (title: RegExp) => blockOf(title)?.querySelector('[data-testid="loc-primul"]')?.textContent, link: (title: RegExp) => blockOf(title)?.querySelector('a[href*="/alegeri/contest/"]')?.getAttribute('href') }
}

it('gives both days of a two-day referendum in the server HTML', async () => {
  const { blockOf } = await serve({ siruta: '10088', name: 'COMUNA DOUĂ ZILE', countyCode: 'CJ' }, {})
  expect(blockOf(/Referendum național · October 6–7, 2018 ·/u)).toBeDefined()
  expect(blockOf(/Referendum național · October 18–19, 2003 ·/u)).toBeDefined()
})

it('says in the server HTML who received the most votes in each ballot, with its day and round, and links its page', async () => {
  const { box, seed, first, link } = await serve({ siruta: '10011', name: 'COMUNA EXEMPLU', countyCode: 'CJ' }, {
    mayor2024: { rows: [['ION AL DOILEA', 40, '40', 'PARTIDUL SOCIAL DEMOCRAT'], ['ANA EXEMPLU', 60, '60', 'PARTIDUL NAȚIONAL LIBERAL']] },
    council2024: { rows: [['', 50, '50', 'PARTIDUL NAȚIONAL LIBERAL'], ['', 30, '30', 'PARTIDUL SOCIAL DEMOCRAT']] },
    p2025b: { rows: [['MARIA A DOUA', 45, '45', 'PARTIDUL SOCIAL DEMOCRAT'], ['VLAD INDEPENDENT', 55, '55']] },
    p2025a: { rows: [['MARIA A DOUA', 51, '51', 'PARTIDUL SOCIAL DEMOCRAT'], ['VLAD INDEPENDENT', 49, '49']] },
  })
  expect(first(/^Primar, 2024/u)).toBe('June 9, 2024: Ana Exemplu · PNL a primit cele mai multe voturi aici, 60.0%.')
  expect(first(/^Consiliul local/u)).toBe('June 9, 2024: lista PNL a primit cele mai multe voturi aici, 50.0%.')
  expect(first(/^2025, turul 2/u)).toBe('Turul 2, May 18, 2025: Vlad Independent a primit cele mai multe voturi aici, 55.0%.')
  expect(first(/^2025, turul 1/u)).toBe('Turul 1, May 4, 2025: Maria a Doua · PSD a primit cele mai multe voturi aici, 51.0%.')
  // The later round stands first: it is the one that decided.
  expect(box.textContent!.indexOf('Turul 2, ')).toBeLessThan(box.textContent!.indexOf('Turul 1, '))
  expect(decodeURIComponent(link(/^Primar, 2024/u) ?? '')).toContain('/alegeri/contest/ro:local:2024:2024-06-09:mayor:uat:10011')
  // Nobody else who stood, neither in the HTML nor in what the page is given.
  expect(box.textContent! + JSON.stringify(seed)).not.toMatch(/doilea/iu)
  expect(box.textContent).not.toMatch(/câștigat|ales\b/u)
})

it('gives the votes where the source leaves the share out, and the day of a repeated ballot', async () => {
  const { first, link } = await serve({ siruta: '6468', name: 'COMUNA REPETATĂ', countyCode: 'AR' }, { mayor2024: { rows: [['ANA EXEMPLU', 1234, null]] } })
  expect(first(/^Primar, 2024 · June 23, 2024/u)).toBe('June 23, 2024: Ana Exemplu a primit cele mai multe voturi aici, 1.234 de voturi.')
  expect(link(/^Primar, 2024/u)).toContain('2024-06-23')
})

it.each([
  ['an annulled ballot', 'p2024', /^2024, turul 1/u, { status: 'annulled' }],
  ['an incomplete list', 'mayor2016', /^Primar, 2016/u, { issues: ['INCOMPLETE_BALLOT_ROSTER'] }],
  ['an uncomputed race', 'mayor2020', /^Primar, 2020/u, { race: null }],
  ['a tie', 'mayor2012', /^Primar, 2012/u, { race: { tied: true } }],
  ['a referendum', 'r2019a', /^Referendum național · May 26, 2019 · întrebarea 1/u, {}],
] as const)('gives %s its link alone, and no name', async (_what, key, title, extra) => {
  const { box, seed, first, link } = await serve({ siruta: `2${key.replace(/\D/gu, '')}`, name: 'COMUNA EXEMPLU', countyCode: 'CJ' }, { [key]: { rows: [['ANA EXEMPLU', 60, '60', 'PARTIDUL NAȚIONAL LIBERAL'], ['ION AL DOILEA', 40, '40', 'PARTIDUL SOCIAL DEMOCRAT']], ...extra } })
  expect(first(title)).toBeUndefined()
  expect(link(title)).toContain('/alegeri/contest/')
  expect(box.textContent! + JSON.stringify(seed)).not.toMatch(/Exemplu ·|ANA EXEMPLU|doilea/iu)
})

const TWO: Scripted = { rows: [['ION AL DOILEA', 40, '40', 'PARTIDUL SOCIAL DEMOCRAT'], ['ANA EXEMPLU', 60, '60', 'PARTIDUL NAȚIONAL LIBERAL']] }
/** The served page, woken by a browser whose ballots come, or do not. */
async function wake(served: Awaited<ReturnType<typeof serve>>, siruta: string, ballotsFail = false) {
  const answer = graphqlQuery.getMockImplementation()!
  if (ballotsFail) graphqlQuery.mockImplementation((query: string, ...rest: unknown[]) => (query.includes('tallies') ? Promise.reject(new Error('offline')) : answer(query, ...rest)))
  document.body.append(served.box)
  const errors: unknown[] = []
  let root: Root | undefined
  await act(async () => { root = hydrateRoot(served.box, pageOf(served.seed, siruta), { onRecoverableError: error => errors.push(error) }) })
  return { errors, close: () => { act(() => root?.unmount()); served.box.remove() } }
}
const roomOf = (block: Element | null | undefined) => block?.querySelector<HTMLElement>('[data-ballot-room]')?.getAttribute('style')

it('says the first place in the bars\' room, and gives it up to the bars: they say it, and the room stays', async () => {
  const served = await serve({ siruta: '10022', name: 'COMUNA EXEMPLU', countyCode: 'CJ' }, { mayor2024: TWO })
  const block = served.blockOf(/^Primar, 2024/u)!
  const room = block.querySelector('[data-ballot-room]')!
  expect(room.contains(block.querySelector('[data-testid="loc-primul"]'))).toBe(true)
  expect(room.querySelector('.animate-pulse')).toBeNull()
  const [link, kept] = [block.querySelector('a[href*="mayor"]')!, roomOf(block)]
  expect(kept).toMatch(/--room-phone:\s?[\d.]+rem;\s?--room-wide:\s?[\d.]+rem/u)
  const { errors, close } = await wake(served, '10022')
  await waitFor(() => expect(served.box.textContent).toContain('Ion al Doilea · PSD'))
  expect(errors).toEqual([])
  expect(served.box.querySelector('[data-testid="loc-primul"]')).toBeNull()
  expect(served.box.textContent).not.toContain('a primit cele mai multe voturi')
  expect(link.isConnected).toBe(true)
  expect(roomOf(block)).toBe(kept)
  close()
})

it('keeps the first place beside the note where the browser cannot read the votes', async () => {
  const served = await serve({ siruta: '10044', name: 'COMUNA EXEMPLU', countyCode: 'CJ' }, { mayor2024: TWO })
  const { close } = await wake(served, '10044', true)
  await waitFor(() => expect(served.blockOf(/^Primar, 2024/u)).toHaveTextContent('Nu am putut citi voturile.'))
  expect(served.first(/^Primar, 2024/u)).toBe('June 9, 2024: Ana Exemplu · PNL a primit cele mai multe voturi aici, 60.0%.')
  close()
})

it('keeps the empty frame of a ballot without a first place, as high as its bars, and a referendum\'s as it was', async () => {
  const { blockOf } = await serve({ siruta: '10055', name: 'COMUNA EXEMPLU', countyCode: 'CJ' }, { mayor2016: { ...TWO, issues: ['INCOMPLETE_BALLOT_ROSTER'] }, r2019a: { rows: [['Da', 60, '60'], ['Nu', 40, '40']] } })
  const mayor = blockOf(/^Primar, 2016/u)
  expect(mayor?.querySelector('[data-ballot-room] .animate-pulse')?.className).toContain('min-h-(--room-phone)')
  expect(mayor).not.toHaveTextContent('Sursa nu stabilește')
  const referendum = blockOf(/^Referendum național · May 26, 2019 · întrebarea 1/u)
  expect(roomOf(referendum)).toBeUndefined()
  expect(referendum?.querySelector('.animate-pulse')?.className).toContain('h-24')
})

it('writes the dash of a ballot without votes from the start, without a link', async () => {
  const served = await serve({ siruta: '10077', name: 'COMUNA EXEMPLU', countyCode: 'CJ' }, { mayor2024: TWO })
  const block = served.blockOf(/^Prezidențiale 2000, turul 2/u)!
  expect(block).toHaveTextContent('—')
  expect(block.querySelector('.animate-pulse, a')).toBeNull()
  const before = block.innerHTML
  const { errors, close } = await wake(served, '10077')
  await waitFor(() => expect(served.box.textContent).toContain('Ion al Doilea · PSD'))
  expect(errors).toEqual([])
  expect(block.innerHTML).toBe(before)
  close()
})

it('never says it on a page the browser opened by itself: the bars come there without it', async () => {
  scriptPlace({ siruta: '10066', name: 'COMUNA EXEMPLU', countyCode: 'CJ' }, { mayor2024: TWO })
  render(<PlacePage siruta="10066" initialIdentity={{ siruta: '10066', name: 'COMUNA EXEMPLU', countyCode: 'CJ', countyName: 'Cluj', shape: 'locality' }} />, { queryClient: createTestQueryClient() })
  await screen.findByText('Ana Exemplu · PNL')
  expect(screen.queryByTestId('loc-primul')).toBeNull()
})

it('is the page of today when the first places are late, never an error', async () => {
  scriptPlace({ siruta: '10033', name: 'COMUNA EXEMPLU', countyCode: 'CJ' }, { mayor2024: { rows: [['ANA EXEMPLU', 60, '60', 'PARTIDUL NAȚIONAL LIBERAL']] } })
  const answer = graphqlQuery.getMockImplementation()!
  graphqlQuery.mockImplementation((query: string, ...rest: unknown[]) => (query.includes('tallies(') ? new Promise(() => undefined) : answer(query, ...rest)))
  const started = performance.now()
  const seed = await readPlaceForSsr('10033', new AbortController().signal)
  expect(performance.now() - started).toBeLessThan(900)
  expect(seed).toMatchObject({ identity: { siruta: '10033' }, turnouts: { mayor2024: { voted: 723 } } })
  expect(seed).not.toHaveProperty('leads')
})
