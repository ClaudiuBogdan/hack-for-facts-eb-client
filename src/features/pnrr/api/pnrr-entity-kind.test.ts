import { beforeEach, describe, expect, it, vi } from 'vitest'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { fetchPnrrEntityKind } from './pnrr-entity-kind'

vi.mock('@/lib/graphql/graphql-client', () => ({ graphqlQuery: vi.fn() }))

const answer = (kind: string | null, listed: boolean) => ({ entity: { reference: listed ? { cui: '123' } : null }, organizationLabels: [{ kind, status: 'named' }] })

describe('fetchPnrrEntityKind', () => {
  beforeEach(() => {
    vi.mocked(graphqlQuery).mockReset()
  })

  it.each([
    ['ngo', true, 'public_entity'],
    ['unknown', true, 'public_entity'],
    ['company', true, 'company'],
    ['company', false, 'company'],
    ['public_entity', false, 'public_entity'],
    ['unknown', false, null],
  ])('a hub kind of %s, on the public institutions list: %s, is %s, in one request', async (kind, listed, expected) => {
    vi.mocked(graphqlQuery).mockResolvedValue(answer(kind, listed))

    await expect(fetchPnrrEntityKind('123')).resolves.toBe(expected)
    expect(graphqlQuery).toHaveBeenCalledTimes(1)
    expect(vi.mocked(graphqlQuery).mock.lastCall?.[1]).toEqual({ cui: '123', cuis: ['123'] })
  })

  it.each([
    [{ cui: '123' }, 'ngo'],
    // The page would answer „not found": no link.
    [null, null],
  ])('an NGO is one only with its page: %o is %s', async (page, expected) => {
    vi.mocked(graphqlQuery).mockResolvedValueOnce(answer('ngo', false)).mockResolvedValueOnce({ ngoOrganizationProfile: page })

    await expect(fetchPnrrEntityKind('123')).resolves.toBe(expected)
    expect(vi.mocked(graphqlQuery).mock.lastCall?.[0]).toContain('ngoOrganizationProfile(cui: $cui)')
    expect(vi.mocked(graphqlQuery).mock.lastCall?.[1]).toEqual({ cui: '123' })
  })
})
