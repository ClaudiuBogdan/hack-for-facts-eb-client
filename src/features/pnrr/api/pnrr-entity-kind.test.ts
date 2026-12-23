import { describe, expect, it, vi } from 'vitest'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { fetchPnrrEntityKind } from './pnrr-entity-kind'

vi.mock('@/lib/graphql/graphql-client', () => ({ graphqlQuery: vi.fn() }))

const answer = (kind: string | null, listed: boolean) => ({ entity: { reference: listed ? { cui: '123' } : null }, organizationLabels: [{ kind, status: 'named' }] })

describe('fetchPnrrEntityKind', () => {
  it.each([
    ['ngo', true, 'public_entity'],
    ['unknown', true, 'public_entity'],
    ['company', true, 'company'],
    ['ngo', false, 'ngo'],
    ['company', false, 'company'],
    ['unknown', false, null],
  ])('a hub kind of %s, on the public institutions list: %s, is %s', async (kind, listed, expected) => {
    vi.mocked(graphqlQuery).mockResolvedValue(answer(kind, listed))

    await expect(fetchPnrrEntityKind('123')).resolves.toBe(expected)
    expect(vi.mocked(graphqlQuery).mock.lastCall?.[1]).toEqual({ cui: '123', cuis: ['123'] })
  })
})
