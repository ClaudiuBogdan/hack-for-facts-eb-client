import Papa from 'papaparse'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { asCsv } from './download'
import {
  edition,
  domains,
  institutions,
  allLines,
  breakdown,
  change,
  flips,
  publicBudget,
  state,
  total,
  findLine,
  BASES,
} from './proposal'
import source from './budget.json'
import { inBillions } from '../numbers'
import { buildFlow, hitBand } from '../flow-layout'
import { ends } from '../weave/labels'

describe('23 December 2026 amended proposal · nominal state budget appropriations, source A', () => {
  it('keeps small amounts distinct from zero at a common scale', () => {
    expect(inBillions(0)).toMatch(/^0[,.]00$/)
    expect(inBillions(3_000)).toMatch(/^<0[,.]01$/)
    expect(inBillions(10_000_000)).toMatch(/^0[,.]01$/)
  })

  it('pins the checked research snapshot and distinguishes the two 2027 columns', () => {
    const bytes = readFileSync(path.resolve('src/features/national-budget/proposal/api/budget.json'))
    expect(createHash('sha256').update(bytes).digest('hex')).toBe('47401a31251fc9c41fc23ba57145c6468d5eab9f8e9da1bb92beba9673230fa4')
    expect(edition.stage).toBe('RESPONSIBILITY_PROPOSAL')
    expect(source.columns.draft27.editionStage).toBe(edition.stage)
    expect(source.columns.prelim26.editionStage).toBe('FILED_PROPOSAL')
    expect(state.sources[0].url).toBe('https://www.cdep.ro/proiecte/2026/800/20/5/Anexa%20nr.%201b.pdf#page=4')
    expect(findLine('d66')!.valuesRon.draft27).toBe(18_816_120_000)
    expect(source.columns.old27).toMatchObject({ targetYear: 2027, editionYear: 2026, measure: 'FORECAST' })
    expect(source.columns.prelim26.measure).toBe('PRELIMINARY_FULL_YEAR')
    expect(total).toEqual({ draft27: 507_258_539_000, initial26: 526_291_309_000, prelim26: 524_353_853_000, old27: 501_946_089_000 })
    expect(change(total, 'prelim26').delta).toBe(-17_095_314_000)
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
      '58cde1d295e62e2c4607fce0922e5f07a01947be9c864018c2e60c3293f4cf2c',
    )
    // 51.01 executive and legislative, 51.03 EU budget line, 51.04 co-financing.
    for (const [year, executive, eu, cofinancing] of [
      ['prelim26', 27_395_395, 19_885_978, 15_449_182],
      ['draft27', 20_886_256, 24_260_503, 35_633_089],
    ] as const) {
      expect(authorities.valuesRon[year]).toBe((executive + eu + cofinancing) * 1000)
      const action = breakdown(authorities).find((cell) => cell.other.id === 'i65')
      expect(action?.valuesRon[year]).toBe((eu + cofinancing) * 1000)
    }
  })

  it('counts shared funds only once, for both education and defence', () => {
    const education = findLine('d65')!
    expect(education.valuesRon.draft27).toBe(51_315_535_000)
    expect(findLine('i25')!.valuesRon.draft27).toBe(51_175_159_000)
    expect(breakdown(education)).toHaveLength(8)
    expect(breakdown(education)[0]).toMatchObject({ other: { id: 'i25' }, valuesRon: { draft27: 49_193_626_000 } })
    expect(breakdown(findLine('i18')!)[0]).toMatchObject({ other: { id: 'd60' }, valuesRon: { draft27: 29_985_798_000 } })
    expect(findLine('i18')!.valuesRon.draft27).toBe(40_531_549_000)
  })

  it('draws the amended cells with matching endpoints in both directions at every viewport', () => {
    for (const [w, h] of [
      [320, 544],
      [760, 544],
      [780, 580],
      [1440, 758],
      [1920, 980],
    ]) {
      for (const axis of ['institution', 'domain'] as const) {
        const chart = buildFlow(w, h, axis)
        expect(chart.scaleTotal).toBe(507_258_539_000)
        expect(chart.unit).toBe(1e9)
        expect(chart.bands).toHaveLength(131)
        expect(chart.left.axis).toBe(axis)
        expect(chart.x0).toBeLessThan(chart.x1)
        for (const side of [chart.left, chart.right]) {
          expect(side.group).toHaveLength(side.axis === 'institution' ? 10 : 21)
          expect(side.group.reduce((sum, row) => sum + row.amount, 0)).toBe(total.draft27)
          for (const row of side.group) {
            const expected =
              row.line?.valuesRon.draft27 ?? institutions.slice(9).reduce((sum, line) => sum + line.valuesRon.draft27, 0)
            expect(row.amount).toBe(expected)
            expect(row.dy).toBeCloseTo(
              row.parts.reduce((sum, p) => sum + p.dy, 0),
              7,
            )
            let y = row.mid - row.dy / 2
            for (const band of row.parts) {
              expect(band.ink).toMatch(/^#[a-f0-9]{6}$/)
              expect(side === chart.left ? band.y0 : band.y1).toBeCloseTo(y, 7)
              expect(band.dy / chart.pitch).toBeCloseTo(band.size / chart.unit, 9)
              y += band.dy
            }
            expect(y).toBeLessThanOrEqual(chart.h + 0.001)
          }
          let last = 0
          for (const entry of ends(chart, side === chart.left)) {
            expect(entry.y - entry.height / 2).toBeGreaterThanOrEqual(last)
            last = entry.y + entry.height / 2
            expect(last).toBeLessThanOrEqual(chart.h)
          }
        }
        const education = chart.bands.find((b) => b.pair.function === '65' && b.pair.authority === '25')!
        expect(education.size).toBe(49_193_626_000)
        expect(hitBand(chart, 0, education.y0 + education.dy / 2)).toBe(education)
        expect(hitBand(chart, w, education.y1 + education.dy / 2)).toBe(education)
      }
    }
  })

  it('rescales the weave for all 76 detail views without turning an unpublished cell into zero', () => {
    for (const line of allLines) {
      for (const [w, h] of [
        [390, 405],
        [1300, 620],
      ]) {
        const chart = buildFlow(w, h, 'domain', line)
        expect(chart.scaleTotal).toBe(line.valuesRon.draft27)
        expect(chart.left.group).toHaveLength(1)
        expect(chart.bands.every((p) => p.size > 0)).toBe(true)
        expect(chart.left.group[0].line).toBe(line)
        expect(chart.right.group.map((row) => row.amount)).toEqual(
          breakdown(line).flatMap(({ valuesRon: v }) => (v.draft27 === null ? [] : [v.draft27])),
        )
        expect(chart.bands.every((p) => Number.isFinite(p.dy) && p.y0 >= 0 && p.y1 >= 0)).toBe(true)
      }
    }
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
      if (!row.filed2027) {
        expect(row.valuesRon.draft27).toBeNull()
        continue
      }
      expect(row.valuesRon.draft27).not.toBeNull()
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
