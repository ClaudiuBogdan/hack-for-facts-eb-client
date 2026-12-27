import { describe, expect, it } from 'vitest'
import Papa from 'papaparse'
import { allocationCsv } from './download'
import { BASES, allocationChange, change, domains, findLine, institutions, total, type BudgetLine } from './proposal'
import { tableRows } from './table'
const name = (line: BudgetLine) => line.name
describe('dated proposal exploration', () => {
  for (const lines of [domains, institutions]) {
    it.each(BASES)('keeps both directions and the total on the same axis for %s', (base) => {
      const all = tableRows(lines, base, {}, name, 'ro')
      const up = tableRows(lines, base, { sens: 'crestere', ordine: 'diferenta' }, name, 'ro')
      const down = tableRows(lines, base, { sens: 'scadere', ordine: 'diferenta' }, name, 'ro')
      expect(all.selected).toBe(507258539000)
      expect(all.difference).toBe(total.draft27 - total[base])
      expect(up.difference + down.difference).toBe(all.difference)
      expect(up.visible.length).toBe(all.increaseCount)
      expect(down.visible.length).toBe(all.decreaseCount)
      const deltas = lines.map((line) => change(line.valuesRon, base).delta)
      expect(change(up.visible[0].valuesRon, base).delta).toBe(Math.max(...deltas))
      expect(change(down.visible[0].valuesRon, base).delta).toBe(Math.min(...deltas))
      expect(tableRows(lines, base, { sens: 'schimbat' }, name, 'ro').visible).toEqual(
        tableRows(lines, 'prelim26', { sens: 'schimbat' }, name, 'ro').visible,
      )
    })
  }
  it('orders relative changes, ranks unknown rates last, and never treats blank as zero', () => {
    const row = findLine('i25')!
    const values = { ...row.valuesRon, prelim26: 0 }
    const zero = { ...row, valuesRon: values }
    const { visible } = tableRows([zero, ...institutions], 'prelim26', { ordine: 'procent' }, name, 'ro')
    expect(visible[visible.length - 1]).toBe(zero)
    expect(visible[0].id).toBe('i47')
    expect(allocationChange(values, 'prelim26')).toEqual({ delta: values.draft27, percent: null })
    expect(allocationChange({ ...values, prelim26: null }, 'prelim26')).toEqual({ delta: null, percent: null })
    expect(tableRows([], 'prelim26', {}, name, 'en')).toMatchObject({ visible: [], selected: 0, difference: 0 })
  })
  it('exports all 133 pairs once per axis and preserves both unavailable cells', () => {
    for (const lines of [domains, institutions]) {
      const data = lines.flatMap(
        (line) =>
          Papa.parse<Record<string, string>>(allocationCsv(line, 'prelim26'), { header: true, delimiter: ';', skipEmptyLines: true }).data,
      )
      expect(data).toHaveLength(133)
      expect(new Set(data.map((row) => row.cod_institutie + '/' + row.cod_domeniu)).size).toBe(133)
      expect(data.filter((row) => !row.proiect_2027_lei)).toHaveLength(2)
      expect(data.find((row) => row.cod_institutie === '13' && row.cod_domeniu === '61')).toMatchObject({
        proiect_2027_lei: '',
        diferenta_lei: '',
        variatie_procente: '',
        link_proiect: '',
        link_proiect_21_dec: '',
        link_estimat_2026: expect.stringMatching(/#page=12$/u),
        modificare_21_23_dec_lei: '',
      })
      expect(data.find((row) => row.cod_institutie === '65' && row.cod_domeniu === '56')).toMatchObject({
        link_estimat_2026: '',
        link_proiect_21_dec: '',
        modificare_21_23_dec_lei: '',
      })
      expect(data.find((row) => row.cod_institutie === '25' && row.cod_domeniu === '65')?.proiect_2027_lei).toBe('49193626000')
    }
  })
})
