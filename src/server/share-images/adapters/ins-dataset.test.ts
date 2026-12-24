import { beforeEach, expect, it, vi } from 'vitest'

const { fetchDatasetTier0, resolveDatasetSeries, insShareView } = vi.hoisted(() => ({ fetchDatasetTier0: vi.fn(), resolveDatasetSeries: vi.fn(), insShareView: vi.fn() }))
vi.mock('@/features/statistics/api/dataset-detail-api', () => ({ fetchDatasetTier0 }))
vi.mock('@/features/statistics/lib/detail-series-resolution', () => ({ resolveDatasetSeries }))
vi.mock('@/features/statistics/lib/ins-share-view', () => ({ insShareView }))
vi.mock('@/features/statistics/lib/dataset-status', () => ({ getDatasetDataStatus: () => 'available' }))

const { loadInsDatasetShare } = await import('./ins-dataset')
const load = () => loadInsDatasetShare({ params: { code: 'POP107D', search: {}, v: null }, locale: 'ro', signal: new AbortController().signal })

beforeEach(() => {
  fetchDatasetTier0.mockReset().mockResolvedValue({ dataset: { code: 'POP107D' }, latest: null })
  resolveDatasetSeries.mockReset().mockResolvedValue({ series: {} })
  insShareView.mockReset().mockReturnValue({ updated: '2026-04-02' })
})

it('has nothing to draw for a set the API does not have, and for an address the page refuses', async () => {
  fetchDatasetTier0.mockResolvedValueOnce({ dataset: null, latest: null })
  await expect(load()).resolves.toBeNull()
  insShareView.mockReturnValueOnce(null)
  await expect(load()).resolves.toBeNull()
})

it('fails when the set or its series cannot be read: no answer about the set', async () => {
  fetchDatasetTier0.mockRejectedValueOnce(new Error('API down'))
  await expect(load()).rejects.toThrow('API down')
  resolveDatasetSeries.mockRejectedValueOnce(new Error('series down'))
  await expect(load()).rejects.toThrow('series down')
})
