import { beforeEach, describe, expect, it, vi } from 'vitest'

const graphqlQueryMock = vi.fn()
const mockMode = vi.hoisted(() => ({ on: false }))

vi.mock('@/lib/graphql/graphql-client', async () => {
  const actual = await vi.importActual<typeof import('@/lib/graphql/graphql-client')>('@/lib/graphql/graphql-client')
  return { ...actual, graphqlQuery: (...args: unknown[]) => graphqlQueryMock(...args) }
})
vi.mock('../lib/mock-mode', () => ({ isParliamentMockEnabled: () => mockMode.on }))
vi.mock('./parliament-api.mock', () => ({
  fetchParliamentCommitteesMock: (params: { chamber?: string; legislature?: string }) =>
    Promise.resolve({
      committees: [
        { committeeKey: 'c1', chamber: 'camera_deputatilor', name: 'Comisia pentru afaceri europene', legislature: '2020', sourceUrl: 'x' },
        { committeeKey: 's1', chamber: 'senat', name: 'Comisia pentru apărare', legislature: '2024', sourceUrl: 'x' },
        { committeeKey: 'c2', chamber: 'camera_deputatilor', name: 'Comisia pentru buget', legislature: '2024', sourceUrl: 'x' },
      ].filter((row) => (!params.chamber || row.chamber === params.chamber) && (!params.legislature || row.legislature === params.legislature)),
      hasNextPage: false,
    }),
}))

import { committeeNameMatches, committeesListVariables, fetchCommitteesList } from './committees-list-api'

const node = (key: string) => ({
  committeeKey: key,
  chamber: 'senat',
  name: `Comisia ${key}`,
  legislature: '2024',
  committeeType: null,
  sourceUrl: 'https://www.senat.ro/',
})

describe('the Comisii list read', () => {
  beforeEach(() => {
    graphqlQueryMock.mockReset()
    mockMode.on = false
  })

  it('leaves an unset legislature and search out of the variables: `legislature: null` answers no rows', () => {
    const variables = committeesListVariables({ sort: 'LEGISLATURE_DESC', first: 1000 })
    expect(variables).toEqual({ sort: 'LEGISLATURE_DESC', first: 1000 })
    expect(variables).not.toHaveProperty('legislature')
    expect(variables).not.toHaveProperty('chamber')
    expect(variables).not.toHaveProperty('q')
    expect(committeesListVariables({ chamber: 'senat', legislature: '2024', q: '  buget ', sort: 'NAME', first: 100 })).toEqual({
      chamber: 'senat',
      legislature: '2024',
      q: 'buget',
      sort: 'NAME',
      first: 100,
    })
  })

  it('reads the whole directory in one request, latest legislature first', async () => {
    graphqlQueryMock.mockResolvedValue({ parliamentCommittees: { edges: [{ node: node('a') }, { node: node('b') }], pageInfo: { hasNextPage: false } } })
    const page = await fetchCommitteesList({ sort: 'LEGISLATURE_DESC', first: 1000 })
    expect(graphqlQueryMock).toHaveBeenCalledTimes(1)
    const [query, variables] = graphqlQueryMock.mock.calls[0] as [string, Record<string, unknown>]
    expect(query).toContain('sort: $sort')
    expect(query).toContain('q: $q')
    expect(variables).toEqual({ sort: 'LEGISLATURE_DESC', first: 1000 })
    expect(page.committees.map((committee) => committee.committeeKey)).toEqual(['a', 'b'])
    // A null type stays absent: the row goes to "Tip nepublicat", never to a type.
    expect(page.committees[0]).not.toHaveProperty('committeeType')
    expect(page.hasNextPage).toBe(false)
  })

  it('treats a null root as a failed read, never as an empty list', async () => {
    graphqlQueryMock.mockResolvedValue({ parliamentCommittees: null })
    await expect(fetchCommitteesList({ chamber: 'senat', legislature: '2024', sort: 'NAME', first: 100 })).rejects.toThrow(/returned null/)
  })

  it('answers from the mock like the server: every word of the search, diacritics aside, latest first', async () => {
    mockMode.on = true
    const page = await fetchCommitteesList({ q: 'APARARE', sort: 'LEGISLATURE_DESC', first: 1000 })
    expect(page.committees.map((committee) => committee.committeeKey)).toEqual(['s1'])
    const all = await fetchCommitteesList({ sort: 'LEGISLATURE_DESC', first: 1000 })
    expect(all.committees.map((committee) => committee.legislature)).toEqual(['2024', '2024', '2020'])
    expect(graphqlQueryMock).not.toHaveBeenCalled()
    expect(committeeNameMatches('Comisia pentru afaceri europene', 'europene afaceri')).toBe(true)
    expect(committeeNameMatches('Comisia pentru afaceri europene', 'afaceri externe')).toBe(false)
  })
})
