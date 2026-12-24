import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { PlaceTalliesResponse } from '@/schemas/elections-results'
import { ShareBars } from '../../front-door/components/front-door-parts'
import { placeBallotsOf, placeTurnoutsOf } from './place'
import { placeLeadsOf, topOf } from './place-leads'

type Tally = NonNullable<PlaceTalliesResponse[string]>['tallies'][number]
type Row = readonly [name: string, votes: number, percent: string | null, issues?: readonly string[]]
const place = { siruta: '54975', countyCode: 'CJ', countyName: 'Cluj', name: 'CLUJ-NAPOCA', shape: 'locality' } as const
const tally = ([label, votes, percent, issues = []]: Row) =>
  ({ measure: 'votes', allocationPhase: 'none', value: String(votes), status: 'VERIFIED', issues: [...issues], share: percent === null ? null : { percent }, competitor: { kind: 'independent', label }, candidate: { label } }) as unknown as Tally
const counted = { participation: null, turnout: [], race: { tied: false } }

/** What the server's page gets of one ballot. */
function leadOf(key: string, rows: readonly Row[], turnout: object = {}, others: Readonly<Record<string, readonly Row[]>> = {}) {
  const ballots = placeBallotsOf(Object.fromEntries(Object.entries({ [key]: rows, ...others }).map(([name, list]) => [name, { tallies: list.map(tally) }])))
  return placeLeadsOf({ place, ballots: topOf(ballots), turnouts: placeTurnoutsOf({ [key]: { ...counted, ...turnout } }) })[key]
}
const FOUR: readonly Row[] = [['ANA EXEMPLU', 40, '40'], ['ION AL DOILEA', 30, '30'], ['MARIA A TREIA', 20, '20'], ['VLAD AL PATRULEA', 10, '10']]
const px = (room: readonly number[] | undefined) => room?.map((rem) => rem * 16)

describe('what the server says of a ballot before the browser has it', () => {
  it('names the first place alone, and a ballot without one keeps its room', () => {
    expect(leadOf('mayor2024', FOUR)?.first).toEqual({ name: 'Ana Exemplu', votes: 40, share: 0.4, line: 'ind' })
    const unranked = leadOf('mayor2024', FOUR, { race: null })
    expect(unranked?.first).toBeNull()
    expect(unranked?.room).toHaveLength(2)
    expect(JSON.stringify([leadOf('mayor2024', FOUR), unranked])).not.toMatch(/doilea|treia|patrulea/iu)
  })

  it('gives only the ballots the page draws: whoever is first in the county or the country is not named', () => {
    const ballots = placeBallotsOf(Object.fromEntries(['p2025b', 'p2025bNation', 'p2025bCounty', 'chamber2020'].map((key, i) => [key, { tallies: [tally(FOUR[i]!)] }])))
    const leads = placeLeadsOf({ place, ballots: topOf(ballots), turnouts: placeTurnoutsOf(Object.fromEntries(Object.keys(ballots).map((key) => [key, counted]))) })
    expect(Object.keys(leads)).toEqual(['p2025b'])
    expect(JSON.stringify(leads)).not.toMatch(/doilea|treia|patrulea/iu)
  })

  it('says of a ballot the source has no votes for that it has none, and nothing of one that was not read', () => {
    const leads = placeLeadsOf({ place, ballots: topOf(placeBallotsOf({ p2000b: null, mayor2024: { tallies: FOUR.map(tally) } })), turnouts: {} })
    expect(leads['p2000b']).toBeNull()
    expect(leads).not.toHaveProperty('p2000a')
  })

  it('leaves a referendum without a room: it has answers, not bars', () => {
    expect(leadOf('r2019a', [['Da', 5, '60'], ['Nu', 4, '40']])).toEqual({ first: null })
  })

  it('keeps the height of the bars: each name its lines, each row its bar, on a phone and beside the names', () => {
    // On a phone the bar stands under its name: 4 × (20 + 6 + 12) + 3 × 16; from `sm` beside it: 4 × 20 + 3 × 10.
    expect(px(leadOf('mayor2024', FOUR)?.room)).toEqual([200, 110])
    // As many rows as the page draws: four of a mayor's ballot.
    expect(px(leadOf('mayor2024', [...FOUR, ['ALTUL EXEMPLU', 5, '5']])?.room)).toEqual([200, 110])
    // A long name takes a second line.
    expect(px(leadOf('mayor2024', [...FOUR.slice(0, 3), ['UNGUREANU EMANUEL-DUMITRU ALEXANDRU', 5, '5']])?.room)).toEqual([220, 130])
  })

  it('keeps room for the notes under the bars, and for the first place\'s line of the county and the country', () => {
    const incomplete = FOUR.map(([name, votes, percent]) => [name, votes, percent, ['INCOMPLETE_BALLOT_ROSTER']] as const)
    expect(px(leadOf('mayor2016', incomplete)?.room)).toEqual([240, 150])
    const two = FOUR.slice(0, 2)
    expect(px(leadOf('p2025b', two)?.room)).toEqual([92, 50])
    expect(px(leadOf('p2025b', two, {}, { p2025bNation: two, p2025bCounty: two })?.room)).toEqual([132, 74])
  })

  it('tells the turnout beside the title of an earlier ballot, which the page does not have yet', () => {
    const turnout = [{ measure: 'voted', value: '723', status: 'VERIFIED', issues: [], includesDiaspora: false }]
    expect(leadOf('p2000a', FOUR, { turnout })?.turnout).toEqual({ rate: null, voted: 723 })
    expect(leadOf('mayor2024', FOUR, { turnout })).not.toHaveProperty('turnout')
  })

  it('is never lower than the sentence that stands in it', () => {
    const [phone, wide] = px(leadOf('mayor2024', FOUR.slice(0, 1))?.room)!
    expect(phone).toBeGreaterThanOrEqual(40)
    expect(wide).toBeGreaterThanOrEqual(40)
  })

  it('counts with the measures the bars are drawn in', () => {
    const html = renderToStaticMarkup(<ShareBars wide pct={String} rows={[{ key: 'a', name: 'Ana', line: 'ind', share: 0.4 }]} />)
    for (const measure of ['space-y-4 sm:space-y-2.5', 'gap-y-1.5', 'text-sm', 'h-3', 'sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_3.75rem]']) expect(html).toContain(measure)
  })
})
