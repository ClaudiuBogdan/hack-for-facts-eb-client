import { beforeEach, describe, expect, it, vi } from 'vitest'
import { noteKey, resetNewestKeyForTests } from '@/lib/disclosure-key'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { fetchSupplierOwnPage } from './procurement-supplier-own-page'

vi.mock('@/lib/graphql/graphql-client', () => ({ graphqlQuery: vi.fn() }))

const NOTHING = { company: null, institution: null, ngo: null }

describe('fetchSupplierOwnPage', () => {
  beforeEach(() => {
    vi.mocked(graphqlQuery).mockReset()
    resetNewestKeyForTests()
  })

  it.each([
    ['a company', { ...NOTHING, company: { cui: '123' } }, 'company'],
    ['an institution', { ...NOTHING, institution: { cui: '123' } }, 'institution'],
    ['a registered association or foundation', { ...NOTHING, ngo: { cui: '123' } }, 'ngo'],
    ['none of these', NOTHING, 'none'],
  ])('%s, in one request', async (_case, answer, page) => {
    noteKey('2026-12-01T00:00:00Z')
    vi.mocked(graphqlQuery).mockResolvedValue(answer)
    await expect(fetchSupplierOwnPage('123')).resolves.toBe(page)
    expect(graphqlQuery).toHaveBeenCalledTimes(1)
    // D6: held to the publication seen when it was asked.
    expect(vi.mocked(graphqlQuery).mock.calls[0]?.slice(1)).toEqual([{ cui: '123' }, expect.objectContaining({ operationName: 'ProcurementSupplierOwnPage', disclosureSeen: '2026-12-01T00:00:00Z' })])
  })

  it('a failed or unreadable answer is a failure, never "none"', async () => {
    vi.mocked(graphqlQuery).mockRejectedValueOnce(new Error('down'))
    await expect(fetchSupplierOwnPage('123')).rejects.toThrow('down')
    vi.mocked(graphqlQuery).mockResolvedValueOnce({ company: null, institution: null })
    await expect(fetchSupplierOwnPage('123')).rejects.toThrow()
  })
})
