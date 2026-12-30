import type { ReactNode } from 'react'
import { moneyText, rankShareText } from '../../lib/home-format'

/** A ranking in one line a row: the name, a quiet count, the figure; the row's own fill says how it compares with the first. */
export interface RankLine {
  readonly key: string
  readonly name: ReactNode
  readonly note?: ReactNode
  readonly figure: ReactNode
  /** 0..1 of the first row; null draws no fill. */
  readonly fraction: number | null
}

/** A ranking's row as the API serves it; a null is unknown, never 0. */
interface RankedFigures {
  readonly count: number
  readonly value: number | null
  readonly share: number | null
}

/**
 * A ranking's rows as lines. The figure and the fill are what the API ranked by: lei, or a number — in the caller's own
 * words — where it gives no lei. A row with no published money is unknown: a dash and no fill, never 0 lei.
 */
export function rankLines<Row extends RankedFigures>({
  rows,
  rankedBy,
  keyOf,
  nameOf,
  countOf,
  moneyOf = (_row, money) => money,
}: {
  readonly rows: readonly Row[]
  readonly rankedBy: 'value' | 'count'
  readonly keyOf: (row: Row) => string
  readonly nameOf: (row: Row) => ReactNode
  readonly countOf: (count: number) => string
  /** The row's lei as the caller shows them (`PairPurchasesLink`); plain when absent. */
  readonly moneyOf?: (row: Row, money: string) => ReactNode
}): readonly RankLine[] {
  const measure = (row: Row) => (rankedBy === 'value' ? row.value : row.count)
  const top = Math.max(1, ...rows.map((row) => measure(row) ?? 0))
  return rows.map((row) => {
    const measured = measure(row)
    return {
      key: keyOf(row),
      name: nameOf(row),
      note: row.share !== null ? rankShareText(row.share) : null,
      figure: measured === null ? '—' : rankedBy === 'value' ? moneyOf(row, moneyText(measured)) : countOf(measured),
      fraction: measured === null ? null : measured / top,
    }
  })
}
