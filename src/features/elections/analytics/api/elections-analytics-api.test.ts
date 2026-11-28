import { describe, expect, it, vi } from 'vitest'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { LOCAL_2024 } from '../lib/mandates'
import { fetchCountyCouncil } from './elections-analytics-api'

vi.mock('@/lib/graphql/graphql-client', () => ({ graphqlQuery: vi.fn() }))

describe('council mandate lookup', () => {
  it.each([
    ['B', 'general_council', 'uat:179132'],
    ['CJ', 'county_council', 'county:CJ'],
  ])('opens the council at the correct jurisdiction for %s', async (county, office, scopeKey) => {
    vi.mocked(graphqlQuery).mockResolvedValueOnce({ electionResult: null })
    expect(await fetchCountyCouncil(county)).toEqual({ first: null, second: null })
    expect(graphqlQuery).toHaveBeenCalledWith(
      expect.stringContaining('office: $office'),
      { occurrenceKey: LOCAL_2024, office, scopeKey, contestKey: `${LOCAL_2024}:${office}:${scopeKey}` },
      expect.objectContaining({ operationName: 'ElectionsCountyCouncil' }),
    )
  })
})
