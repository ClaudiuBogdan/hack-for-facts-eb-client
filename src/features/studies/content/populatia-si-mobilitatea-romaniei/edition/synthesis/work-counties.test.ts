import { expect, it } from 'vitest'
import geography from '@/features/statistics/data/county-shapes.json'
import values from './work-counties.json'

it('matches every map code and reproduces the national census totals by residence', () => {
  expect(Object.keys(values).sort()).toEqual(geography.counties.map(c => c.code).sort())
  expect(values.B.rural).toBeNull()
  for (const area of ['urban', 'rural'] as const) {
    const groups = Object.values(values).map(row => row[area]).filter(g => g !== null)
    expect(groups).toHaveLength(area === 'rural' ? 41 : 42)
    const sum = (column: 'total' | 'within' | 'outside') => groups.reduce((n, group) => n + group[column], 0)
    expect([sum('total'), sum('within'), sum('outside')]).toEqual(
      area === 'rural' ? [3_235_256, 939_137, 339_898] : [4_453_915, 291_641, 250_615],
    )
  }
})

it('distinguishes another locality from another county of work', () => {
  const across = []
  for (const [code, { rural, urban }] of Object.entries(values)) {
    if (!rural) continue
    expect((rural.within + rural.outside) / rural.total).toBeGreaterThan((urban.within + urban.outside) / urban.total)
    if (rural.outside > rural.within) across.push(code)
  }
  expect(across.sort()).toEqual(['CL', 'GR', 'IF', 'IL', 'TR'])
})
