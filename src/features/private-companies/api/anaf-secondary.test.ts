import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GraphQLRequestError, graphqlQuery } from '@/lib/graphql/graphql-client'
import { findAnafEvidence, groupAnafBranches, mapAnafPage } from './anaf-secondary'

vi.mock('@/lib/graphql/graphql-client', async (original) => ({
  ...(await original<typeof import('@/lib/graphql/graphql-client')>()),
  graphqlQuery: vi.fn(),
}))

const cui = '900000018'
const large = { effectiveDate: '2024-07-01', taxpayerClass: 'LARGE' }
const medium = { effectiveDate: '2023-01-01', taxpayerClass: 'MEDIUM' }
const link = { parentCui: cui, branchCui: '900000026', edition: large, pdf: { sourceUrl: 'https://static.anaf.ro/list.pdf', page: 4 } }
const response = (nodes: typeof link[]) => ({
  companyAnafSecondaryLinks: {
    availableEditions: [large, medium],
    selectedEditions: [large, medium],
    asSecondary: [],
    asCentral: { edges: nodes.map((node) => ({ node })), visibleObservationCount: nodes.length, pageInfo: { hasNextPage: false, endCursor: null } },
  },
})

describe('ANAF lists', () => {
  beforeEach(() => vi.mocked(graphqlQuery).mockReset())

  it('keeps observations of the same code in separate class and date groups', () => {
    const other = { ...link, edition: medium }
    const page = mapAnafPage(response([link, other]), { cui })
    expect(groupAnafBranches(page.branches)).toEqual([[link], [other]])
    expect(page.dates).toEqual(['2024-07-01', '2023-01-01'])
  })

  it('rejects another taxpayer, long codes, foreign sources and an unavailable field', () => {
    for (const change of [{ parentCui: '900000034' }, { branchCui: '1234567890123' }, { pdf: { ...link.pdf, sourceUrl: 'https://notanaf.ro/test.pdf' } }]) {
      expect(() => mapAnafPage(response([{ ...link, ...change }]), { cui })).toThrow()
    }
    expect(() => mapAnafPage({ companyAnafSecondaryLinks: null }, { cui })).toThrow()
  })

  it('asks for the latest per class, then the earlier list only on a miss', async () => {
    const empty = response([])
    empty.companyAnafSecondaryLinks.selectedEditions = [large]
    const earlier = response([{ ...link, edition: medium }])
    earlier.companyAnafSecondaryLinks.selectedEditions = [medium]
    vi.mocked(graphqlQuery).mockResolvedValueOnce(empty).mockResolvedValueOnce(earlier)
    // The newest earlier list that holds the code wins; a failed one is never an absence.
    await expect(findAnafEvidence(cui)).resolves.toMatchObject({ historical: true, page: { effectiveDate: medium.effectiveDate } })
    expect(vi.mocked(graphqlQuery).mock.calls.map((call) => call[1])).toEqual([{ cui, first: 20 }, { cui, first: 20, effectiveDate: medium.effectiveDate }])
  })

  it('fails rather than answer from only some of the earlier lists', async () => {
    const empty = response([])
    empty.companyAnafSecondaryLinks.selectedEditions = [large]
    vi.mocked(graphqlQuery).mockResolvedValueOnce(empty).mockRejectedValueOnce(new Error('offline'))
    await expect(findAnafEvidence(cui)).rejects.toThrow('offline')
  })

  it('asks once for a company page, found or not', async () => {
    const empty = response([])
    empty.companyAnafSecondaryLinks.selectedEditions = [large]
    vi.mocked(graphqlQuery).mockResolvedValueOnce(empty)
    await expect(findAnafEvidence(cui, undefined, false)).resolves.toBeNull()
    expect(graphqlQuery).toHaveBeenCalledTimes(1)
  })

  it('treats INVALID_INPUT alone as absent and lets failures through', async () => {
    const invalid = { message: 'invalid', extensions: { code: 'INVALID_INPUT' } }
    vi.mocked(graphqlQuery).mockRejectedValueOnce(new GraphQLRequestError('invalid', { graphQLErrors: [invalid] }))
    await expect(findAnafEvidence(cui)).resolves.toBeNull()
    vi.mocked(graphqlQuery).mockRejectedValueOnce(new GraphQLRequestError('failed', { graphQLErrors: [invalid, { message: 'unavailable' }] }))
    await expect(findAnafEvidence(cui)).rejects.toThrow('failed')
  })
})
