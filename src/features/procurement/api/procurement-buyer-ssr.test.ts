import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GraphQLRequestError } from '@/lib/graphql/graphql-client'

const profile = vi.hoisted(() => vi.fn())
const records = vi.hoisted(() => vi.fn())
vi.mock('./procurement-buyer-api', () => ({
  fetchProcurementBuyer: (...args: unknown[]) => profile(...args),
  fetchProcurementBuyerRecords: (...args: unknown[]) => records(...args),
}))
vi.mock('../hooks/use-procurement-buyer', () => ({ BUYER_LARGEST_RECORDS: 8 }))

import { readProcurementBuyerForSsr } from './procurement-buyer-ssr'

const refused = (field: string) =>
  new GraphQLRequestError('GraphQL errors: organization identifier is not publicly served', {
    graphQLErrors: [{ message: 'organization identifier is not publicly served', path: ['direct'], extensions: { code: 'INVALID_INPUT', type: 'InvalidInput', field } }],
  })
/** A profile that fails, while its buyer is named (or not). */
const unread = (name: string | null) => async (_cui: string, _choice: unknown, _signal: unknown, onNaming?: (naming: Promise<string | null>) => void) => {
  onNaming?.(Promise.resolve(name))
  throw new Error('categories down')
}

describe('readProcurementBuyerForSsr', () => {
  beforeEach(() => {
    profile.mockReset()
    records.mockReset()
    records.mockResolvedValue({ direct: [] })
  })

  it('answers 404 when the API refuses the code, in whichever read the refusal comes', async () => {
    profile.mockRejectedValueOnce(refused('authorityCui'))
    await expect(readProcurementBuyerForSsr('12345678901', 'recent')).resolves.toEqual({ choice: 'recent', notFound: true })
    profile.mockRejectedValueOnce(new Error('down'))
    records.mockRejectedValueOnce(refused('authorityCui'))
    await expect(readProcurementBuyerForSsr('123456789012', 'recent')).resolves.toEqual({ choice: 'recent', notFound: true })
  })

  it('keeps a failed read a failed read, never a 404: a refusal of another part says nothing of the code', async () => {
    profile.mockRejectedValueOnce(refused('sort'))
    await expect(readProcurementBuyerForSsr('4364446', 'recent')).resolves.toEqual({ choice: 'recent', records: { direct: [] } })
  })

  it('says whose page it is when the profile could not be read, and nothing when nobody named the buyer', async () => {
    profile.mockImplementationOnce(unread('Orașul Otopeni'))
    await expect(readProcurementBuyerForSsr('4364446', 'recent')).resolves.toEqual({ choice: 'recent', name: 'Orașul Otopeni', records: { direct: [] } })
    profile.mockImplementationOnce(unread(null))
    await expect(readProcurementBuyerForSsr('4364446', 'recent')).resolves.toEqual({ choice: 'recent', records: { direct: [] } })
  })
})
