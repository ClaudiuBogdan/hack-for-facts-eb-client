import Papa from 'papaparse'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { asCsv } from './download'
import { edition, domains, institutions, allLines, breakdown, change, flips, publicBudget, state, total, findLine, BASES } from './proposal'
import source from './budget.json'
import { inBillions } from '../numbers'
import { HEIGHT, left, right, ribbons } from '../flow-layout'

describe('21 December 2026 filing · nominal state budget appropriations, source A', () => {
  it('keeps small amounts distinct from zero at a common scale', () => {
    expect(inBillions(0)).toMatch(/^0[,.]00$/)
    expect(inBillions(3_000)).toMatch(/^<0[,.]01$/)
    expect(inBillions(10_000_000)).toMatch(/^0[,.]01$/)
  })

  it('pins the checked research snapshot and distinguishes the two 2027 columns', () => {
    const bytes = readFileSync(path.resolve('src/features/national-budget/proposal/api/budget.json'))
    expect(createHash('sha256').update(bytes).digest('hex')).toBe('1b3d270e985b1c4e383dd16ca3fd25ddea37f740027bf68f1507cebad04e9629')
    expect(edition.stage).toBe('FILED_PROPOSAL')
    expect(source.columns.old27).toMatchObject({ targetYear: 2027, editionYear: 2026, measure: 'FORECAST' })
    expect(source.columns.prelim26.measure).toBe('PRELIMINARY_FULL_YEAR')
    expect(total).toEqual({ draft27: 507_666_977_000, initial26: 526_291_309_000, prelim26: 524_353_853_000, old27: 501_946_089_000 })
    expect(change(total, 'prelim26').delta).toBe(-16_686_876_000)
  })

  it('reconciles all four columns separately from both ends of every published pair', () => {
    expect(domains).toHaveLength(21)
    expect(institutions).toHaveLength(55)
    expect(new Set(allLines.map((line) => line.id)).size).toBe(76)
    expect(state.crosswalk).toHaveLength(133)
    expect(new Set(state.crosswalk.map((cell) => cell.authority + ':' + cell.function)).size).toBe(133)
    expect(state.crosswalk.filter((row) => row.valuesRon.draft27 === null).map((row) => [row.authority, row.function])).toEqual([
      ['13', '61'],
      ['65', '56'],
    ])
    for (const column of [...BASES, 'draft27'] as const) {
      for (const axis of [domains, institutions]) {
        expect(axis.reduce((sum, line) => sum + line.valuesRon[column], 0)).toBe(total[column])
        for (const line of axis) {
          const values = breakdown(line)
            .map((pair) => pair.valuesRon[column])
            .filter((n) => n !== null)
          expect(values.length).toBeGreaterThan(0)
          expect(values.reduce((sum, n) => sum + n, 0)).toBe(line.valuesRon[column])
        }
      }
    }
  })

  it('uses the exact values before rounding all 228 comparisons and distinguishes the direction switches', () => {
    for (const row of [...source.stateBudget.functions, ...source.stateBudget.authorities]) {
      for (const base of BASES) {
        const { delta, percent } = change(
          {
            ...row.valuesRon,
            draft27: Number(row.valuesRon.draft27),
            initial26: Number(row.valuesRon.initial26),
            prelim26: Number(row.valuesRon.prelim26),
            old27: Number(row.valuesRon.old27),
          },
          base,
        )
        expect(String(delta)).toBe(row.comparisons[base].deltaRon)
        expect(percent?.toFixed(2)).toBe(row.comparisons[base].percent)
      }
    }
    expect(
      institutions
        .filter(flips)
        .map((item) => item.code)
        .sort(),
    ).toEqual(['03', '06', '10', '17', '35', '58'])
    expect(
      domains
        .filter(flips)
        .map((item) => item.code)
        .sort(),
    ).toEqual(['81', '83', '86'])
    expect(change(findLine('d83')!.valuesRon, 'initial26').percent).toBeCloseTo(-4.39, 2)
    expect(change(findLine('d83')!.valuesRon, 'prelim26').percent).toBeCloseTo(2.07, 2)
    expect(change(findLine('i35')!.valuesRon, 'initial26').percent).toBeCloseTo(-34.2, 2)
    expect(change(findLine('i35')!.valuesRon, 'prelim26').percent).toBeCloseTo(30.41, 2)
  })

  it('traces chapter 51 to its three subchapters on Annex 1 page 7, in thousands of lei', () => {
    const authorities = findLine('d51')!
    expect(source.stateBudget.functions.find((r) => r.code === '51')?.filed2027.sha256).toBe(
      'd913991f650834f8636ea1c6e633676872d962194e6049d570539069f4e8362b',
    )
    // 51.01 executive and legislative, 51.03 EU budget line, 51.04 co-financing.
    for (const [year, executive, eu, cofinancing] of [
      ['prelim26', 27_395_395, 19_885_978, 15_449_182],
      ['draft27', 20_886_256, 24_260_503, 36_272_342],
    ] as const) {
      expect(authorities.valuesRon[year]).toBe((executive + eu + cofinancing) * 1000)
      const action = breakdown(authorities).find((cell) => cell.other.id === 'i65')
      expect(action?.valuesRon[year]).toBe((eu + cofinancing) * 1000)
    }
  })

  it('counts shared funds only once, for both education and defence', () => {
    const education = findLine('d65')!
    expect(education.valuesRon.draft27).toBe(51_315_535_000)
    expect(findLine('i25')!.valuesRon.draft27).toBe(51_064_859_000)
    expect(breakdown(education)).toHaveLength(8)
    expect(breakdown(education)[0]).toMatchObject({ other: { id: 'i25' }, valuesRon: { draft27: 49_193_626_000 } })
    expect(breakdown(findLine('i18')!)[0]).toMatchObject({ other: { id: 'd60' }, valuesRon: { draft27: 29_985_798_000 } })
    expect(findLine('i18')!.valuesRon.draft27).toBe(40_531_549_000)
  })

  it('conserves amounts and label spacing after grouping small lines into other', () => {
    for (const axis of [left, right]) {
      const connected = axis === left ? 'source' : 'target'
      expect(axis.reduce((sum, row) => sum + row.amount, 0)).toBe(total.draft27)
      let last = 0
      for (const row of axis) {
        expect(ribbons.filter((band) => band[connected] === row).reduce((sum, band) => sum + band.amount, 0)).toBe(row.amount)
        const center = row.y + row.height / 2
        expect(center - 21).toBeGreaterThanOrEqual(last)
        last = center + 21
        expect(last).toBeLessThanOrEqual(HEIGHT)
      }
    }
    expect(ribbons.every((path) => !path.path.includes('NaN'))).toBe(true)
  })

  it('keeps the all-government scope separate and reconciles the gap', () => {
    const { proposalRon: m, preliminary2026Ron: ref } = publicBudget
    expect(m.expenditure).toBe(859_239_500_000)
    expect(m.revenue + m.deficit).toBe(m.expenditure)
    expect(Math.round((m.revenue / m.expenditure) * 100)).toBe(86)
    expect(m.investment - ref.investment).toBe(-38_819_100_000)
    expect(m.expenditure - ref.expenditure).toBe(-3_581_500_000)
    expect(m.expenditure - m.investment - (ref.expenditure - ref.investment)).toBe(35_237_600_000)
  })

  it('links every amount to the right PDF page and exports the selected rows only', () => {
    for (const row of [...allLines, ...state.crosswalk]) {
      const url = new URL(row.filed2027.url)
      expect(url.origin).toBe('https://www.cdep.ro')
      expect(url.hash).toBe('#page=' + row.filed2027.page)
    }
    const exported = Papa.parse<Record<string, string>>(asCsv([findLine('i35')!], 'initial26'), {
      delimiter: ';',
      header: true,
      skipEmptyLines: true,
    })
    expect(exported.errors).toEqual([])
    expect(exported.data).toHaveLength(1)
    expect(exported.data[0]).toMatchObject({
      cod: '35',
      proiect_2027_lei: '2419346000',
      reper: 'initial26',
      variatie_procente: '-34.20',
      link_proiect: findLine('i35')!.filed2027.url,
    })
  })
})
