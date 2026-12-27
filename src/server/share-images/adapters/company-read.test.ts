import { beforeEach, expect, it, vi } from 'vitest'
import { companyProfile } from '@/features/private-companies/lib/company-profile.fixture'

const state = vi.hoisted(() => ({ current: true, fetched: [] as unknown[] }))

vi.mock('@/features/private-companies/api/private-company-api', () => ({
  fetchPrivateCompanyProfile: vi.fn(async (cui: string, signal?: AbortSignal, options?: object) => {
    state.fetched.push([cui, signal, options])
    return companyProfile({ cui })
  }),
}))
vi.mock('@/features/procurement/api/procurement-da-release-status', () => ({
  seededUnder: vi.fn(async (read: () => Promise<object>) => ({ ...(await read()), disclosure: 'on:2026-12-01:d6:2026-12-01', disclosureReadAt: 0 })),
}))
vi.mock('@/features/procurement/lib/disclosure-seed', () => ({
  // Current only for the stamped read: the profile under the publication it was read with.
  isSeedCurrent: vi.fn((read: { readonly disclosure?: string; readonly profile?: { readonly cui?: string } }) => state.current && read.disclosure === 'on:2026-12-01:d6:2026-12-01' && typeof read.profile?.cui === 'string'),
}))

const { readCompanyForShare } = await import('./company')

beforeEach(() => {
  state.current = true
  state.fetched = []
})

it('reads the profile the way the page does: under the publication read, with the request signal, without the public money', async () => {
  const signal = new AbortController().signal
  expect((await readCompanyForShare('22202108', signal))?.cui).toBe('22202108')
  expect(state.fetched).toEqual([['22202108', signal, { publicMoney: false }]])
})

it('fails a read stamped with a publication older than one this process has seen: no answer about the company', async () => {
  state.current = false
  await expect(readCompanyForShare('22202108', new AbortController().signal)).rejects.toThrow('older publication')
})
