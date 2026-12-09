import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { AdvancedMapDatasetDraftRow } from '../types'
import { useVisibleRows, type GridFilters } from './use-visible-rows'

const row = (sirutaCode: string, name: string, countyName: string, valueNumber = ''): AdvancedMapDatasetDraftRow => ({
  uatId: sirutaCode,
  sirutaCode,
  cui: sirutaCode,
  name,
  countyName,
  levelName: 'Comuna',
  valueNumber,
  valueJson: null,
})

// In name order, as the draft keeps them.
const ROWS = [row('1001', 'Arad', 'Arad'), row('1002', 'Bârsana', 'Maramureș', '4'), row('1003', 'Ciugud', 'Alba'), row('1004', 'Victoria', 'Iași', '7'), row('1005', 'Victoria', 'Brașov')]
const ALL: GridFilters = { query: '', county: '', filledOnly: false }
const names = (rows: readonly AdvancedMapDatasetDraftRow[]) => rows.map((entry) => `${entry.name}/${entry.sirutaCode}`)

describe('useVisibleRows', () => {
  it('puts the rows that had a value first, then the rest, each in name order', () => {
    const { result } = renderHook(() => useVisibleRows({ rows: ROWS, filters: ALL, filledKeys: new Set(['1004', '1002']) }))
    expect(names(result.current)).toEqual(['Bârsana/1002', 'Victoria/1004', 'Arad/1001', 'Ciugud/1003', 'Victoria/1005'])
  })

  it('keeps the order frozen: a value cleared or typed does not move its row', () => {
    const filledKeys = new Set(['1002'])
    const { result, rerender } = renderHook(({ rows }) => useVisibleRows({ rows, filters: ALL, filledKeys }), { initialProps: { rows: ROWS } })
    const changed = ROWS.map((entry) => (entry.sirutaCode === '1002' ? { ...entry, valueNumber: '' } : entry.sirutaCode === '1005' ? { ...entry, valueNumber: '3' } : entry))
    rerender({ rows: changed })
    expect(names(result.current)).toEqual(['Bârsana/1002', 'Arad/1001', 'Ciugud/1003', 'Victoria/1004', 'Victoria/1005'])
  })

  it('„Only filled” keeps only that set', () => {
    const { result } = renderHook(() => useVisibleRows({ rows: ROWS, filters: { ...ALL, filledOnly: true }, filledKeys: new Set(['1004', '1002']) }))
    expect(names(result.current)).toEqual(['Bârsana/1002', 'Victoria/1004'])
  })

  it('finds a name without diacritics or case, a SIRUTA code by its start, and filters by county', () => {
    const filledKeys = new Set<string>()
    const search = (filters: Partial<GridFilters>) => {
      const { result } = renderHook(() => useVisibleRows({ rows: ROWS, filters: { ...ALL, ...filters }, filledKeys }))
      return names(result.current)
    }
    expect(search({ query: 'barsa' })).toEqual(['Bârsana/1002'])
    expect(search({ query: ' VIC ' })).toEqual(['Victoria/1004', 'Victoria/1005'])
    expect(search({ query: '1003' })).toEqual(['Ciugud/1003'])
    expect(search({ query: 'vic', county: 'Brașov' })).toEqual(['Victoria/1005'])
  })

  it('gives the same list while nothing changes (the grid’s rows stay put)', () => {
    const filledKeys = new Set(['1002'])
    const { result, rerender } = renderHook(() => useVisibleRows({ rows: ROWS, filters: ALL, filledKeys }))
    const first = result.current
    rerender()
    expect(result.current).toBe(first)
  })
})
