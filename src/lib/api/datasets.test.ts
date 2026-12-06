import { beforeEach, describe, expect, it, vi } from 'vitest'

const graphqlQuery = vi.hoisted(() => vi.fn())
vi.mock('@/lib/graphql/graphql-client', () => ({ graphqlQuery }))

const { getDatasets, searchDatasets } = await import('./datasets')

const node = { id: 'ro.economics.gdp.yearly', name: 'PIB', description: '', sourceName: 'INS', sourceUrl: '', xAxis: { name: 'An', type: 'INTEGER', unit: 'an' }, yAxis: { name: 'PIB', type: 'FLOAT', unit: 'RON' } }

/**
 * The static chart datasets are read from the current API (`/api/v1/graphql`, through `graphqlQuery`): the legacy
 * `/graphql` they used was retired and answers 404 (owner's report, 6 Dec 2026).
 */
describe('static chart datasets', () => {
  beforeEach(() => graphqlQuery.mockReset())

  it('reads the labels of a chart’s series by id, asking only for fields the API has (no `data`)', async () => {
    graphqlQuery.mockResolvedValue({ datasets: { nodes: [node] } })
    expect(await getDatasets(['ro.economics.gdp.yearly'], 'ro')).toEqual([node])
    const [query, variables, options] = graphqlQuery.mock.calls[0]
    expect(query).toMatch(/query GetDatasets/)
    expect(query).not.toMatch(/\bdata\s*\{/)
    expect(variables).toEqual({ ids: ['ro.economics.gdp.yearly'], lang: 'RO' })
    expect(options).toMatchObject({ auth: 'none' })
  })

  it('searches the datasets page by page for the static series editor', async () => {
    const pageInfo = { totalCount: 1, hasNextPage: false, hasPreviousPage: false }
    graphqlQuery.mockResolvedValue({ datasets: { nodes: [node], pageInfo } })
    const signal = new AbortController().signal
    expect(await searchDatasets({ search: 'PIB', limit: 100, offset: 0, lang: 'en', signal })).toEqual({ nodes: [node], pageInfo })
    const [query, variables, options] = graphqlQuery.mock.calls[0]
    expect(query).toMatch(/query Datasets/)
    expect(query).toMatch(/pageInfo \{ totalCount hasNextPage hasPreviousPage \}/)
    expect(variables).toEqual({ search: 'PIB', limit: 100, offset: 0, lang: 'en' })
    expect(options).toMatchObject({ auth: 'none', signal })
  })
})
