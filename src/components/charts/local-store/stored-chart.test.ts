import { describe, expect, it, vi } from 'vitest'
import { createDefaultChart } from '@/schemas/constants'
import { parseChartCategories, parseStoredCharts } from './stored-chart'

vi.mock('@/lib/logger', () => ({ createLogger: () => ({ warn: vi.fn(), error: vi.fn() }) }))

const chart = (id: string) => ({ ...createDefaultChart(), id, title: `Grafic ${id}` })

describe('parseStoredCharts', () => {
  it('fills the list fields an older chart lacks, as the old store did on every read', () => {
    const [parsed] = parseStoredCharts([chart('a')])
    expect(parsed).toMatchObject({ id: 'a', favorite: false, deleted: false, categories: [] })
  })

  it('skips a record that is not a chart and keeps the rest', () => {
    expect(parseStoredCharts([{ id: 'broken' }, chart('b'), null]).map((c) => c.id)).toEqual(['b'])
  })
})

describe('parseChartCategories', () => {
  it('keeps the valid categories, sorted by name', () => {
    const categories = parseChartCategories([
      { id: '2', name: 'Sănătate', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
      { name: 42 },
      { id: '1', name: 'Educație', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
    ])
    expect(categories.map((c) => c.name)).toEqual(['Educație', 'Sănătate'])
  })
})
