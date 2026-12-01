import { describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  fetchProcurementHomeNational: vi.fn(async () => ({ year: 2025 })),
  fetchProcurementHomeCategories: vi.fn(async () => ({ roadsConsortium: null })),
  fetchProcurementHomeAwards: vi.fn(async () => ({ rows: [], newestFirst: false, unavailable: false })),
}))
vi.mock('./procurement-home-api', () => api)

const { readProcurementHomeForSsr } = await import('./procurement-home-ssr')

describe('readProcurementHomeForSsr', () => {
  it('reads the national figures, the categories and the year’s largest contract awards', async () => {
    const read = await readProcurementHomeForSsr(2025)
    expect(Object.keys(read).sort()).toEqual(['awards', 'categories', 'national', 'year'])
    expect(api.fetchProcurementHomeNational).toHaveBeenCalledWith(2025, expect.anything())
    expect(api.fetchProcurementHomeCategories).toHaveBeenCalledWith(2025, expect.anything())
    // The whole year, eight awards, under a deadline of their own.
    expect(api.fetchProcurementHomeAwards).toHaveBeenCalledWith({ from: '2025-01', to: '2025-12' }, 8, expect.any(AbortSignal))
  })

  it('leaves out a failed read, and the others stand', async () => {
    api.fetchProcurementHomeCategories.mockRejectedValueOnce(new Error('deadline'))
    api.fetchProcurementHomeAwards.mockRejectedValueOnce(new Error('deadline'))
    const read = await readProcurementHomeForSsr(2025)
    expect(read).toEqual({ year: 2025, national: { year: 2025 } })
  })
})
