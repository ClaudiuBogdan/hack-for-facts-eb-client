import { describe, expect, it } from 'vitest'
import type { Series } from '@/schemas/charts'
import { filteredSeriesIds } from './filtered-series'

const series = (id: string, type: Series['type'], extra: Record<string, unknown> = {}) => ({ id, type, enabled: true, label: id, unit: 'RON', ...extra }) as unknown as Series
const calculation = (id: string, args: unknown[]) => series(id, 'aggregated-series-calculation', { calculation: { op: 'sum', args } })

describe('filteredSeriesIds', () => {
  it('names the budget series, which hold what their filters pick', () => {
    const chart = { series: [series('budget', 'line-items-aggregated-yearly'), series('commitments', 'commitments-analytics'), series('ins', 'ins-series'), series('firms', 'companies-analytics'), series('static', 'static-series'), series('typed', 'custom-series')] }
    expect([...filteredSeriesIds(chart)]).toEqual(['budget', 'commitments'])
  })

  it('names a calculation that reads budget series only, at any depth', () => {
    const chart = {
      series: [series('budget', 'line-items-aggregated-yearly', { enabled: false }), series('ins', 'ins-series'), calculation('double', ['budget', 2]), calculation('nested', ['double']), calculation('mixed', ['budget', 'ins']), calculation('numbers', [1, 2])],
    }
    expect([...filteredSeriesIds(chart)]).toEqual(['budget', 'double', 'nested'])
  })

  it('goes by the type a series has now, not by a calculation left from before', () => {
    const chart = {
      series: [series('budget', 'line-items-aggregated-yearly'), series('ins', 'ins-series'), series('now-static', 'static-series', { calculation: { op: 'sum', args: ['budget'] } }), series('now-budget', 'line-items-aggregated-yearly', { calculation: { op: 'sum', args: ['ins'] } })],
    }
    expect([...filteredSeriesIds(chart)]).toEqual(['budget', 'now-budget'])
  })
})
