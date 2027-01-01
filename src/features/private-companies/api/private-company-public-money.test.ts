import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GraphQLRequestError } from '@/lib/graphql/graphql-client'
import { fetchCompanyPublicMoneyLive, fetchPrivateCompanyProfileLive } from './private-company-api.live'
import { COMPANY_PUBLIC_MONEY_QUERY, companyProfileDocuments } from './graphql/company-queries'

/**
 * The company page reads its profile without the public money and the money on its own (owner, 11 December 2026):
 * the aggregate took seconds for a company paid hundreds of thousands of times, and the server render waited for it.
 */

const transport = vi.hoisted(() => ({
  calls: [] as { readonly document: string; readonly label: string | undefined }[],
  answers: [] as Array<() => Promise<unknown>>,
}))

vi.mock('@/lib/graphql/graphql-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/graphql/graphql-client')>()
  return {
    ...actual,
    graphqlQuery: (document: string, _variables: unknown, options?: { readonly operationName?: string }) => {
      transport.calls.push({ document, label: options?.operationName })
      const next = transport.answers.shift()
      return next ? next() : Promise.reject(new Error('no answer queued'))
    },
  }
})

beforeEach(() => {
  transport.calls = []
  transport.answers = []
})

describe('the company page’s reads', () => {
  it('asks the profile without the public money, and an API from before the eligibility the same chain without it', async () => {
    const preEligibility = new GraphQLRequestError('validation', { graphQLErrors: [{ message: 'Cannot query field "legalPersonEligibility" on type "CompanyRegistryCuiProfile".' }] })
    transport.answers.push(
      () => Promise.reject(preEligibility),
      () => Promise.resolve({ company: null, companyFinancials: null }),
    )
    await expect(fetchPrivateCompanyProfileLive('2816464', undefined, { publicMoney: false })).resolves.toBeNull()
    expect(transport.calls.map((call) => call.document)).toEqual([companyProfileDocuments(true, false).current, companyProfileDocuments(false, false).current])
    for (const { document } of transport.calls) expect(document).not.toContain('publicMoney')
  })

  it('keeps the money in the full profile other pages read', async () => {
    transport.answers.push(() => Promise.resolve({ company: null, companyFinancials: null }))
    await fetchPrivateCompanyProfileLive('2816464')
    expect(transport.calls[0]?.document).toBe(companyProfileDocuments(true).current)
    expect(transport.calls[0]?.document).toContain('publicMoney {')
  })

  it('reads the public money on its own: the profile’s answer for it, null for none and for no company, a failure as a failure', async () => {
    transport.answers.push(
      () =>
        Promise.resolve({
          company: {
            cui: '2816464',
            publicMoney: { totalRon: '1500', flowCount: 3, byFlowType: [{ flowType: 'direct_acquisition', totalRon: '1500', count: 3 }], byYear: [{ year: 2025, flowType: 'direct_acquisition', totalRon: '1500', count: 3 }] },
            directPurchaseCoverage: { from: '2018-01-01', through: '2026-12-16', state: 'COVERED' },
            pnrrCommitmentsAsOf: '2026-03-01',
          },
        }),
      () => Promise.resolve({ company: { cui: '2816464', publicMoney: null } }),
      () => Promise.resolve({ company: null }),
      () => Promise.reject(new Error('network')),
    )
    await expect(fetchCompanyPublicMoneyLive('2816464')).resolves.toEqual({
      totalRon: 1500,
      flowCount: 3,
      byFlowType: [{ flowType: 'direct_acquisition', totalRon: 1500, count: 3 }],
      byYear: [{ year: 2025, flowType: 'direct_acquisition', totalRon: 1500, count: 3 }],
      directPurchases: { from: '2018-01-01', through: '2026-12-16', shown: true },
      pnrrCommitmentsAsOf: '2026-03-01',
    })
    await expect(fetchCompanyPublicMoneyLive('2816464')).resolves.toBeNull()
    await expect(fetchCompanyPublicMoneyLive('2816464')).resolves.toBeNull()
    await expect(fetchCompanyPublicMoneyLive('2816464')).rejects.toThrow('network')
    expect(transport.calls.every((call) => call.document === COMPANY_PUBLIC_MONEY_QUERY && call.label === 'companyPublicMoney')).toBe(true)
  })

  it('keeps the sums when the day of the commitments’ list is missing or cannot be read: then it is not known', async () => {
    for (const pnrrCommitmentsAsOf of [undefined, null, '', 'martie 2026', 20260301]) {
      transport.answers.push(() => Promise.resolve({ company: { cui: '2816464', publicMoney: { totalRon: '900', flowCount: 1, byFlowType: [{ flowType: 'pnrr_commitment', totalRon: '900', count: 1 }] }, pnrrCommitmentsAsOf } }))
      await expect(fetchCompanyPublicMoneyLive('2816464')).resolves.toMatchObject({ totalRon: 900, pnrrCommitmentsAsOf: null })
    }
  })
})
