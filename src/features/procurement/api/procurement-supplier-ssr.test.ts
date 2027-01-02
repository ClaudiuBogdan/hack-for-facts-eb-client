import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GraphQLRequestError } from '@/lib/graphql/graphql-client'

const profile = vi.hoisted(() => vi.fn())
const direct = vi.hoisted(() => vi.fn())
const awarded = vi.hoisted(() => vi.fn())
const forget = vi.hoisted(() => vi.fn())
vi.mock('./procurement-supplier-api', () => ({
  SUPPLIER_LARGEST_RECORDS: 5,
  fetchProcurementSupplier: (...args: unknown[]) => profile(...args),
  fetchProcurementSupplierDirect: (...args: unknown[]) => direct(...args),
}))

vi.mock('./procurement-supplier-award-probe', async (importOriginal) => ({
  AwardProbeBusyError: (await importOriginal<typeof import('./procurement-supplier-award-probe')>()).AwardProbeBusyError,
  supplierHasAwards: Object.assign((...args: unknown[]) => awarded(...args), { forget: (...args: unknown[]) => forget(...args) }),
}))

import { readProcurementSupplierForSsr } from './procurement-supplier-ssr'
import { AwardProbeBusyError } from './procurement-supplier-award-probe'

const refused = (field = 'supplierCui') => new GraphQLRequestError('GraphQL errors: organization identifier is not publicly served', { graphQLErrors: [{ message: 'organization identifier is not publicly served', extensions: { code: 'INVALID_INPUT', type: 'InvalidInput', field } }] })
const legacyOff = () => new GraphQLRequestError('GraphQL errors: legacy procurement data is not served by this API', { graphQLErrors: [{ message: 'legacy procurement data is not served by this API', extensions: { code: 'SERVICE_UNAVAILABLE' } }] })

describe('readProcurementSupplierForSsr', () => {
  beforeEach(() => {
    profile.mockReset()
    direct.mockReset()
    awarded.mockReset()
    forget.mockReset()
  })

  it('never asks about a code the API answers as withheld, and drops any answer kept for it (PROC-DG0B)', async () => {
    const withheld = { identity: { cui: '37443961' }, directYears: [], withheld: true }
    profile.mockResolvedValueOnce(withheld)
    direct.mockResolvedValueOnce([])
    await expect(readProcurementSupplierForSsr('37443961', 2025)).resolves.toEqual({ choice: 2025, profile: withheld, direct: [] })
    expect(awarded).not.toHaveBeenCalled()
    expect(forget).toHaveBeenCalledWith('37443961')
  })

  it('answers 404 when the API refuses the code, in whichever read the refusal comes', async () => {
    profile.mockRejectedValueOnce(refused())
    direct.mockResolvedValueOnce([])
    await expect(readProcurementSupplierForSsr('12345678901', 2025)).resolves.toEqual({ choice: 2025, notFound: true })
    // Legacy switched off: the profile fails on its contracts first, the direct read carries the refusal.
    profile.mockRejectedValueOnce(legacyOff())
    direct.mockRejectedValueOnce(refused())
    await expect(readProcurementSupplierForSsr('12345678901', 2025)).resolves.toEqual({ choice: 2025, notFound: true })
  })

  it('keeps a failed read a failed read, never a 404', async () => {
    profile.mockRejectedValueOnce(legacyOff())
    direct.mockResolvedValueOnce([])
    await expect(readProcurementSupplierForSsr('14837428', 2025)).resolves.toEqual({ choice: 2025, direct: [] })
    // Nor two errors that together only look like one: another part refused, the code's own read down.
    const mixed = new GraphQLRequestError('GraphQL errors', { graphQLErrors: [{ message: 'metric', extensions: { code: 'INVALID_INPUT', field: 'metric' } }, { message: 'down', extensions: { code: 'SERVICE_UNAVAILABLE', field: 'supplierCui' } }] })
    profile.mockRejectedValueOnce(mixed)
    direct.mockResolvedValueOnce([])
    await expect(readProcurementSupplierForSsr('14837428', 2025)).resolves.toEqual({ choice: 2025, direct: [] })
    // Nor is the profile read refusing another part: the firm exists, its page could not be read.
    profile.mockRejectedValueOnce(refused('metric'))
    direct.mockResolvedValueOnce([])
    await expect(readProcurementSupplierForSsr('14837428', 2025)).resolves.toEqual({ choice: 2025, direct: [] })
    // The direct read refusing another part (a sort the API withholds) is no verdict on the code: the profile stands.
    const shown = { identity: { cui: '14837428' }, directYears: [{ year: 2025, value: 10, count: 1 }] }
    profile.mockResolvedValueOnce(shown)
    direct.mockRejectedValueOnce(refused('sort'))
    await expect(readProcurementSupplierForSsr('14837428', 2025)).resolves.toEqual({ choice: 2025, profile: shown })
    expect(awarded).not.toHaveBeenCalled()
  })

  it('says whose page it is when the profile could not be read, and asks about awards only for a firm that sold nothing directly', async () => {
    const unread = (named: unknown) => async (_cui: string, _choice: unknown, _signal: unknown, onNaming?: (naming: Promise<unknown>) => void) => {
      onNaming?.(Promise.resolve(named))
      throw new Error('categories down')
    }
    direct.mockResolvedValue([])
    profile.mockImplementationOnce(unread({ name: 'Costalex Construct SRL', soldDirectly: true }))
    await expect(readProcurementSupplierForSsr('9813902', 2025)).resolves.toEqual({ choice: 2025, named: { name: 'Costalex Construct SRL', soldDirectly: true }, direct: [] })
    expect(awarded).not.toHaveBeenCalled()
    awarded.mockResolvedValueOnce(true)
    profile.mockImplementationOnce(unread({ name: 'Verizon Art SRL', soldDirectly: false }))
    await expect(readProcurementSupplierForSsr('34378400', 2025)).resolves.toMatchObject({ named: { name: 'Verizon Art SRL' }, awarded: true })
    profile.mockImplementationOnce(unread(null))
    await expect(readProcurementSupplierForSsr('37443961', 2025)).resolves.toEqual({ choice: 2025, direct: [] })
    expect(awarded).toHaveBeenCalledOnce()
  })

  it('asks whether a firm with no direct purchase won an award, for its robots line, and leaves it unsaid when that read fails', async () => {
    const none = { identity: { cui: '36744060' }, directYears: [{ year: 2025, value: null, count: 0 }] }
    profile.mockResolvedValue(none)
    direct.mockResolvedValue([])
    awarded.mockResolvedValueOnce(true)
    await expect(readProcurementSupplierForSsr('36744060', 2025)).resolves.toEqual({ choice: 2025, profile: none, direct: [], awarded: true })
    expect(awarded).toHaveBeenCalledWith('36744060', undefined)
    // The reader's own signal: one who leaves gives up the place in the line.
    const { signal } = new AbortController()
    awarded.mockResolvedValueOnce(false)
    await expect(readProcurementSupplierForSsr('36744060', 2025, signal)).resolves.toEqual({ choice: 2025, profile: none, direct: [], awarded: false })
    expect(awarded).toHaveBeenLastCalledWith('36744060', signal)
    awarded.mockRejectedValueOnce(new Error('deadline'))
    await expect(readProcurementSupplierForSsr('36744060', 2025)).resolves.toEqual({ choice: 2025, profile: none, direct: [] })
    // No turn in time, or the line full: unsaid, as a failure (the route then answers a 503).
    awarded.mockRejectedValueOnce(new AwardProbeBusyError())
    await expect(readProcurementSupplierForSsr('36744060', 2025)).resolves.toEqual({ choice: 2025, profile: none, direct: [] })
    // No profile: nothing to judge by, nothing asked.
    awarded.mockClear()
    profile.mockRejectedValueOnce(legacyOff())
    await expect(readProcurementSupplierForSsr('36744060', 2025)).resolves.toEqual({ choice: 2025, direct: [] })
    expect(awarded).not.toHaveBeenCalled()
  })
})
