import { renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const store = vi.hoisted(() => ({ chart: { id: 'c', series: [] as unknown[] }, setSeries: vi.fn() }))
vi.mock('./useChartStore', () => ({ useChartStore: () => store }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const { useCopyPasteChart } = await import('./useCopyPaste')
const line = (id: string, label: string) => ({ id, label, type: 'line-items-aggregated-yearly', filter: { account_category: 'ch' } })
const clipboard = { writeText: vi.fn(async (_text: string) => undefined), readText: vi.fn(async () => '') }

beforeEach(() => vi.stubGlobal('navigator', { ...navigator, clipboard }))
afterEach(() => { vi.unstubAllGlobals(); clipboard.writeText.mockClear() })

it('copies a series once, and a calculation with the series it reads', async () => {
  store.chart.series = [line('a', 'A'), line('b', 'B'), { id: 'sum', label: 'Sum', type: 'aggregated-series-calculation', calculation: { op: 'sum', args: ['a', 'b'] } }]
  const { result } = renderHook(() => useCopyPasteChart())
  const copied = async (id: string) => {
    clipboard.writeText.mockClear()
    await result.current.copySeries(id)
    await waitFor(() => expect(clipboard.writeText).toHaveBeenCalled())
    return (JSON.parse(clipboard.writeText.mock.calls[0]![0]) as { payload: { id: string }[] }).payload.map((series) => series.id)
  }
  expect(await copied('a')).toEqual(['a'])
  expect((await copied('sum')).sort()).toEqual(['a', 'b', 'sum'])
})
