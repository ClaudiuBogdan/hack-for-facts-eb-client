import { beforeEach, describe, expect, it, vi } from 'vitest'

const graphqlQuery = vi.hoisted(() => vi.fn())
vi.mock('@/lib/graphql/graphql-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/graphql/graphql-client')>()),
  graphqlQuery: (...args: unknown[]) => graphqlQuery(...args),
}))
vi.mock('./procurement-da-release-status', () => ({ disclosureVersion: async () => 'k', assertServedUnder: () => undefined }))

const { readLargestDirect } = await import('./procurement-direct-records')

const party = { cui: '4364446', name: 'ORASUL OTOPENI', displayName: null, displayKind: null }
const item = (valueRon: string | null) => ({
  id: '1',
  date: '2025-03-04',
  title: 'Pod',
  cpvLabel: null,
  authority: party,
  supplier: { ...party, displayKind: 'company', displayName: 'Firma Test SRL' },
  valueRon,
})
const answer = (items: readonly unknown[], answerability = 'served') => ({ l: { items, meta: { answerability, disclosureKey: 'k' } } })
const read = () => readLargestDirect({ authorityCui: '4364446', year: 2025 }, 8, 'ProcurementBuyerDirect')

describe('the largest direct purchases', () => {
  beforeEach(() => graphqlQuery.mockReset())

  it('lists the ones with a counted value, and none where there are none', async () => {
    graphqlQuery.mockResolvedValue(answer([item('1500.5'), item(null)]))
    await expect(read()).resolves.toMatchObject([{ id: '1', value: 1500.5 }])
    graphqlQuery.mockResolvedValue(answer([]))
    await expect(read()).resolves.toEqual([])
  })

  it('fails when the analysis abstains: an empty list for want of an answer is never „none"', async () => {
    graphqlQuery.mockResolvedValue(answer([], 'abstained'))
    await expect(read()).rejects.toThrow('not answered')
  })
})
