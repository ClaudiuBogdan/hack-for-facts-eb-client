import { afterEach, describe, expect, it, vi } from 'vitest'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { event } from '@/features/elections/test/catalog-fixtures'
import { countyMayorLeader, readDays, readEvents, turnoutOf } from './data'

vi.mock('@/lib/graphql/graphql-client', () => ({ graphqlQuery: vi.fn() }))
vi.mock('@/config/env', () => ({ getApiBaseUrl: () => 'https://api.example.test' }))
const signal = new AbortController().signal

afterEach(() => {
  vi.resetAllMocks()
  vi.unstubAllGlobals()
})

describe('published results on the elections prototype', () => {
  it('follows the REST page metadata and keeps separate editions in the same year', async () => {
    const referendum = (eventKey: string, ballotDate: string) => event({
      family: 'referendum', year: 2007, eventKey,
      occurrences: [{ ...event().occurrences[0]!, eventKey, occurrenceKey: `${eventKey}:${ballotDate}`, ballotDate, offices: [{ office: 'referendum:q1', contests: 1 }] }],
    })
    const may = referendum('ro:referendum:2007', '2007-05-19')
    const november = referendum('ro:referendum:2007:2007-11-25', '2007-11-25')
    const fetchPage = vi.fn((url: string) => {
      const page = Number(new URL(url).searchParams.get('page'))
      return Promise.resolve(Response.json({
        ok: true, data: [page === 1 ? may : november],
        meta: { page: { page, pageSize: 1, total: 2 }, hasMore: page === 1 },
      }))
    })
    vi.stubGlobal('fetch', fetchPage)
    expect((await readEvents(signal)).map((edition) => edition.eventKey)).toEqual([november.eventKey, may.eventKey])
    expect(fetchPage).toHaveBeenCalledTimes(2)
  })

  it('sends no empty summary query for a catalog containing only referendum metadata', async () => {
    expect(await readDays([event({ family: 'referendum' })], signal)).toEqual([])
    expect(graphqlQuery).not.toHaveBeenCalled()
  })

  it('bounds summary queries and keeps each response attached to its ballot', async () => {
    const editions = Array.from({ length: 24 }, (_, i) => {
      const edition = event({ family: 'european', year: 2000 + i })
      const day = { ...edition.occurrences[0]!, occurrenceKey: `european:${i}:day`, offices: [{ office: 'european_parliament', contests: 1 }] }
      return { ...edition, eventKey: `european:${i}`, occurrences: [day] }
    })
    vi.mocked(graphqlQuery).mockImplementation(async (document) => {
      const aliases = Array.from(document.matchAll(/(d\d+): electionResult/g), ([, alias]) => alias!)
      expect(aliases.length).toBeLessThanOrEqual(10)
      return Object.fromEntries(aliases.map((alias) => [alias, { tallies: [], participation: { percent: alias.slice(1) } }]))
    })
    const days = await readDays(editions, signal)
    expect(days.map((day) => day.turnout?.value)).toEqual(editions.map((_, i) => i / 100))
    expect(graphqlQuery).toHaveBeenCalledTimes(3)
  })

  it('preserves a withheld participation rate even when both counts exist, and displays a genuine zero', () => {
    const figures = { tallies: [], turnout: [{ measure: 'registered', value: '100', includesDiaspora: false }, { measure: 'voted', value: '60', includesDiaspora: true }] }
    expect(turnoutOf({ ...figures, participation: null })).toBeNull()
    expect(turnoutOf({ ...figures, participation: { percent: '0.00' } })).toEqual({ value: 0 })
  })

  it('ranks individual ballot competitors before grouping them for the legend', () => {
    const award = (label: string, value: string) => ({ competitor: { kind: 'list', label, actorKey: null }, measure: 'mandates', allocationPhase: 'final', value, status: 'VERIFIED', issues: [] })
    const leader = countyMayorLeader([award('Lista A', '5'), award('Lista B', '4'), award('Lista C', '4')])
    expect(leader).toMatchObject({ label: 'Lista A', value: 5, tied: false })
    expect(countyMayorLeader([award('Lista A', '5'), award('Lista B', '5')])?.tied).toBe(true)
    expect(countyMayorLeader([{ ...award('Lista A', '5'), status: 'SUSPECT' }])?.suspect).toBe(true)
    expect(countyMayorLeader([award('A', '5'), award('B', '5'), { ...award('C', '5'), status: 'SUSPECT' }])).toMatchObject({ tied: true, suspect: true })
    expect(countyMayorLeader([])).toBeNull()
  })
})
