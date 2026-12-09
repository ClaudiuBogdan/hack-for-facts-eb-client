import { createElement, type ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient } from '@/test/test-utils'
import type { AdvancedMapDatasetDetail } from '@/features/advanced-map-datasets/api/schemas'
import { consumeMapCloneHandoff } from '@/features/advanced-map-analytics/store/map-clone-handoff'
import { useStartMapWithSeries } from './use-start-map-with-series'

const navigate = vi.hoisted(() => vi.fn(() => Promise.resolve()))
vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useNavigate: () => navigate,
}))

const api = vi.hoisted(() => ({ getAdvancedMapDataset: vi.fn(), getPublicAdvancedMapDataset: vi.fn() }))
vi.mock('@/features/advanced-map-datasets/api/advanced-map-datasets-api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  ...api,
}))

const sonner = vi.hoisted(() => ({ toast: Object.assign(vi.fn(), { error: vi.fn() }) }))
vi.mock('sonner', () => ({ toast: sonner.toast }))

/** Series ids are UUIDs: the map's state accepts nothing else. */
const OWN_ID = '11111111-1111-4111-8111-111111111111'
const PUBLIC_ID = '22222222-2222-4222-8222-222222222222'

const detail = (overrides: Partial<AdvancedMapDatasetDetail>): AdvancedMapDatasetDetail => ({
  id: OWN_ID,
  userId: 'u1',
  publicId: null,
  title: 'Șomaj',
  description: 'Rata șomajului',
  markdown: null,
  markdownText: null,
  unit: '%',
  visibility: 'private',
  rowCount: 1,
  referenceCount: 0,
  replacedAt: null,
  createdAt: '2026-11-01T10:00:00Z',
  updatedAt: '2026-11-02T10:00:00Z',
  rows: [],
  ...overrides,
})

function start() {
  const queryClient = createTestQueryClient()
  const wrapper = ({ children }: { readonly children: ReactNode }) => createElement(QueryClientProvider, { client: queryClient }, children)
  return renderHook(() => useStartMapWithSeries(), { wrapper }).result
}

/** The address the hook went to, and the map state its handoff carries. */
function opened() {
  const call = navigate.mock.lastCall as unknown as [{ readonly to: string; readonly search: { readonly lang?: string; readonly cloneRef: string } }]
  const [{ to, search }] = call
  return { to, lang: search.lang, state: consumeMapCloneHandoff(search.cloneRef)?.mapState }
}

afterEach(() => {
  vi.clearAllMocks()
})

describe('useStartMapWithSeries', () => {
  it('„Folosește într-o hartă nouă” starts a map with the author’s series, keeping lang', async () => {
    api.getAdvancedMapDataset.mockResolvedValue(detail({}))
    const result = start()
    await act(() => result.current({ datasetId: OWN_ID }))
    expect(api.getAdvancedMapDataset).toHaveBeenCalledWith(OWN_ID)
    const { to, lang, state } = opened()
    expect(to).toBe('/maps/editor/new')
    expect(lang).toBe('en')
    expect(state?.mapName).toBe('Șomaj')
    expect(state?.series[0]).toMatchObject({ type: 'uploaded-map-dataset', datasetId: OWN_ID })
  })

  it('a public series is used by its public id', async () => {
    api.getPublicAdvancedMapDataset.mockResolvedValue(detail({ id: PUBLIC_ID, publicId: PUBLIC_ID, visibility: 'public', title: 'Sate' }))
    const result = start()
    await act(() => result.current({ publicId: PUBLIC_ID }))
    expect(api.getPublicAdvancedMapDataset).toHaveBeenCalledWith(PUBLIC_ID)
    expect(api.getAdvancedMapDataset).not.toHaveBeenCalled()
    expect(opened().state?.series[0]).toMatchObject({ datasetPublicId: PUBLIC_ID })
  })

  it('a failed read says so in words and goes nowhere', async () => {
    api.getAdvancedMapDataset.mockRejectedValue(new TypeError('Failed to fetch'))
    const result = start()
    await act(() => result.current({ datasetId: OWN_ID }))
    expect(navigate).not.toHaveBeenCalled()
    expect(sonner.toast.error).toHaveBeenCalledWith("The map couldn't be started. Try again.")
  })
})
