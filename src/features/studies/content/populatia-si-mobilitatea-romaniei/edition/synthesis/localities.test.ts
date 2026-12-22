import { expect, it } from 'vitest'
import { UAT_MAP_GEOMETRY as geo } from '@/components/maps/uat/uat-map-geometry'
import values from './localities.json'

const places = values.places as Record<string, (number | string | null)[]>
const groups = Object.values(values.groups)
const outer = [...new Set(groups.flatMap(g => g.law))].filter(id => !(id in values.groups))
const growth = (id: string) => Number(places[id][4]) - Number(places[id][2])
const total = (ids: string[]) => ids.reduce((n, id) => n + growth(id), 0)

it('covers every mapped SIRUTA, keeping overlaps only within each comparison', () => {
  const shapeIds = new Set(geo.siruta)
  expect(Object.keys(places).filter(id => !shapeIds.has(id))).toEqual([])
  expect(Object.keys(places)).toHaveLength(1258)
  expect(groups).toHaveLength(100)
  expect(groups.flatMap(g => g.law)).toHaveLength(1193)
  expect(outer).toHaveLength(1155)
  for (const [id, g] of Object.entries(values.groups)) {
    for (const ids of [g.law, g.fua]) {
      if (ids === null) continue
      expect(ids.length).toBeGreaterThan(0)
      expect(ids).not.toContain(id)
      expect(new Set(ids).size).toBe(ids.length)
      expect(ids.every(i => places[i])).toBe(true)
    }
  }
  expect(outer.filter(id => places[id][7] === null)).toHaveLength(318)
  expect(outer.filter(id => places[id][7] === 0)).toHaveLength(5)
})

it('reconstructs the chapter 4 and 9 comparisons from the two January totals', () => {
  const lists = groups.map(g => g.law)
  const losses = lists.filter(ids => total(ids) < 0)
  expect(losses).toHaveLength(67)
  expect(losses.filter(ids => ids.some(id => growth(id) > 0))).toHaveLength(44)
  expect(lists.filter(ids => total(ids) > 0 && ids.some(id => growth(id) < 0))).toHaveLength(32)
  expect(groups.filter(g => g.fua)).toHaveLength(35)
  expect(groups.filter(g => g.fua && total(g.fua) > 0 && total(g.law) < 0)).toHaveLength(12)
  const ph = values.groups['130534']
  expect(total(ph.law.filter(id => growth(id) > 0))).toBe(3456)
  expect(total(ph.law.filter(id => growth(id) < 0))).toBe(-3547)
  expect(total(ph.fua)).toBe(3023)
  const tm = groups.find(g => g.law.includes('157834'))!
  expect(tm.fua).not.toContain('157834')
  expect(Math.max(...tm.law.map(growth))).toBe(9473)
})

it('reproduces chapter 7 over the four aligned years before rounding', () => {
  const both = outer.filter(id => {
    const [, , , a, b, c, d] = places[id].map(Number)
    return b > a && d > c
  })
  expect(both).toHaveLength(445)
  const fast = both.filter(id => {
    const [, , , a, b, c, d] = places[id].map(Number)
    return 5*b >= 6*a && 5*d >= 6*c
  })
  expect(fast).toHaveLength(13)
  expect(values.rows.map(row => row[0]).sort()).toEqual(fast.map(id => places[id].slice(0, 2).join(' · ')).sort())
  expect(values.rows.reduce((sum, row) => sum + Number(row[5].split('.').join('')), 0)).toBe(30586)
})
