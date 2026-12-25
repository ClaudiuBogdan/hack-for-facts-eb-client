import { beforeEach, describe, expect, it, vi } from 'vitest'
import { detailDataset } from '../../test/detail-fixtures'

vi.mock('@/lib/graphql/graphql-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/graphql/graphql-client')>()),
  graphqlQuery: vi.fn(),
}))
vi.mock('./ins-bootstrap-fetchers', () => ({ getInsDatasetDetails: vi.fn() }))

import { GraphQLRequestError, graphqlQuery } from '@/lib/graphql/graphql-client'
import { getInsDatasetDetails } from './ins-bootstrap-fetchers'
import { fetchStatisticsDatasetTier0 } from './statistics-fetchers'

const request = vi.mocked(graphqlQuery)
const readSetAlone = vi.mocked(getInsDatasetDetails)

/** The API's answer for a selector that names no territory of its own. */
const refused = () =>
  new GraphQLRequestError('refused', {
    graphQLErrors: [{ message: 'refused', path: ['latest'], extensions: { code: 'INVALID_INPUT', field: 'entity' } }],
  })

describe('the dataset page’s first read', () => {
  beforeEach(() => {
    request.mockReset()
    readSetAlone.mockReset()
  })

  it('reads the set without a place the API refuses, and says the place was refused', async () => {
    const dataset = detailDataset()
    request.mockRejectedValueOnce(refused())
    readSetAlone.mockResolvedValueOnce(dataset)
    const signal = new AbortController().signal
    const tier0 = await fetchStatisticsDatasetTier0({ code: 'POP107D', entity: { sirutaCode: '999999' }, signal })
    expect(tier0).toEqual({ nativeContract: 'native-v1', dataset, latest: null, territoryRefused: true })
    expect(readSetAlone).toHaveBeenCalledExactlyOnceWith('POP107D', signal)
  })

  it('answers a set the API does not have as before, whatever the place', async () => {
    request.mockRejectedValueOnce(refused())
    readSetAlone.mockResolvedValueOnce(null)
    await expect(fetchStatisticsDatasetTier0({ code: 'NUEXISTA', entity: { sirutaCode: '999999' } })).resolves.toMatchObject({ dataset: null })
  })

  it('fails as before when the read fails or is late: nothing is read in its place', async () => {
    const failures = [
      new Error('upstream down'),
      new GraphQLRequestError('late', { timedOut: true }),
      new GraphQLRequestError('bad gateway', { status: 502 }),
      new GraphQLRequestError('other', { graphQLErrors: [{ message: 'other', path: ['latest'], extensions: { code: 'INTERNAL_SERVER_ERROR' } }] }),
      // A refusal beside a failure, and the refusal of something else than the place.
      new GraphQLRequestError('both', { graphQLErrors: [...refused().graphQLErrors, { message: 'other', path: ['dataset'], extensions: { code: 'INTERNAL_SERVER_ERROR' } }] }),
      new GraphQLRequestError('code', { graphQLErrors: [{ message: 'refused', path: ['dataset'], extensions: { code: 'INVALID_INPUT', field: 'code' } }] }),
    ]
    for (const failure of failures) {
      request.mockRejectedValueOnce(failure)
      await expect(fetchStatisticsDatasetTier0({ code: 'POP107D', entity: { sirutaCode: '54975' } })).rejects.toBe(failure)
    }
    expect(readSetAlone).not.toHaveBeenCalled()
  })

  it('fails when the set cannot be read alone either', async () => {
    const failure = new Error('upstream down')
    request.mockRejectedValueOnce(refused())
    readSetAlone.mockRejectedValueOnce(failure)
    await expect(fetchStatisticsDatasetTier0({ code: 'POP107D', entity: { sirutaCode: '999999' } })).rejects.toBe(failure)
  })
})
