import { describe, expect, it, vi } from 'vitest'
import { directPurchasesCount } from '../../lib/home-format'
import { rankLines } from './rank-lines'

vi.mock('@/lib/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/utils')>()), getUserLocale: () => 'ro' }))

/** A ranking's rows as lines: the figure is what the API ranked by, a missing one is unknown, and the shares round as one. */
describe('rankLines', () => {
  const row = (key: string, count: number, value: number | null, share: number | null = null) => ({ key, count, value, share })
  const linesOf = (rankedBy: 'value' | 'count', rows: readonly ReturnType<typeof row>[]) =>
    rankLines({ rows, rankedBy, keyOf: ({ key }) => key, nameOf: ({ key }) => `Firma ${key}`, countOf: directPurchasesCount })

  it('measures by lei where the API ranked by lei; a row with none is unknown, never 0 lei', () => {
    const [first, second, unknown] = linesOf('value', [row('a', 9, 2_000_000), row('b', 40, 500_000), row('c', 3, null)])
    expect(first).toMatchObject({ key: 'a', name: 'Firma a', fraction: 1 })
    expect(first?.figure).toMatch(/^2,0\smil\.\slei$/u)
    expect(second?.fraction).toBe(0.25)
    expect(unknown).toMatchObject({ figure: '—', fraction: null })
  })

  it('measures by number, in the caller’s own words, where it did not', () => {
    expect(linesOf('count', [row('a', 40, null), row('b', 1, 9_000)])).toMatchObject([
      { figure: '40 de achiziții directe', fraction: 1 },
      { figure: '1 achiziție directă', fraction: 0.025 },
    ])
  })

  it('never rounds a part up to the whole', () => {
    expect(linesOf('value', [row('a', 1, 3, 0.996), row('b', 1, 2, 0.9999999995), row('c', 1, 1, 1)]).map((line) => line.note)).toEqual(['99,6%', '99,9%', '100%'])
  })

  it('keeps a decimal of a share under a tenth, none above it, and says nothing of one not served', () => {
    expect(linesOf('value', [row('a', 1, 3, 0.122), row('b', 1, 2, 0.081), row('c', 1, 1)]).map((line) => line.note)).toEqual(['12%', '8,1%', null])
  })

  it('lets the caller make the lei a link, and only the lei', () => {
    const rows = [row('a', 2, 1_000), row('b', 1, null)]
    const moneyOf = ({ key }: { readonly key: string }, money: string) => `${key}: ${money}`
    const figures = (rankedBy: 'value' | 'count') =>
      rankLines({ rows, rankedBy, keyOf: ({ key }) => key, nameOf: () => '', countOf: directPurchasesCount, moneyOf }).map((line) => line.figure)
    expect(figures('value')).toEqual([expect.stringMatching(/^a: 1\.000\slei$/u), '—'])
    expect(figures('count')).toEqual(['2 achiziții directe', '1 achiziție directă'])
  })
})
