import { caReservedSupplierBucket } from './withheld-party'
import type { Ranking, RankedRow, YearPoint } from './home-model'

/**
 * The front door's charts, as pure data: the buyers by awarded value, the
 * procedure mix of each year, the direct purchases' months and value bands,
 * and who wins the contract awards.
 *
 * Every figure the page prints is one the API served — a count, a sum or a
 * `shareOfScope` of a bucket. Nothing here adds shares up, divides a count
 * by a total or averages: a group the API does not serve as one bucket is
 * drawn (its segments side by side) but never given a figure of its own.
 */

// ───────────────────────────────────────────────────────────── trends ──

/** The first year the procedure mix is asked for: the contract awards' first comparable year while the API names no floor (`POPULATIONS.contracte.comparableFrom`). */
export const PROCEDURE_FROM = 2021

export interface ProcedureRow {
  /** The procedure type as SEAP writes it. */
  readonly key: string
  readonly count: number
  /** The bucket's share of the year's awards, as served. */
  readonly share: number | null
}

export interface ProcedureYear {
  readonly year: number
  readonly rows: readonly ProcedureRow[]
}

export interface DirectMonth {
  /** `YYYY-MM`. */
  readonly month: string
  readonly value: number | null
  readonly count: number
}

export interface TrendsRead {
  readonly year: number
  readonly procedures: readonly ProcedureYear[]
  readonly months: readonly DirectMonth[]
  /** The year's direct purchases by value band. */
  readonly bands: readonly ValueBand[]
}

/** The procedure types the chart names, as SEAP writes them (lower case): one served bucket each. */
export const PROCEDURE_OPEN = 'licitatie deschisa'
export const PROCEDURE_SIMPLIFIED = 'procedura simplificata'
export const PROCEDURE_UNPUBLISHED = 'negociere fara publicare prealabila'

/** A year's served share for one procedure type; null when the year has no such bucket. */
export function procedureShare(year: ProcedureYear, procedure: string): number | null {
  return year.rows.find((row) => row.key.trim().toLowerCase() === procedure)?.share ?? null
}

// ──────────────────────────────────────────────────────── value bands ──

/** The bands a direct purchase's value falls in, lei without VAT: lower edge kept, upper edge left out. */
export const VALUE_BANDS: readonly { readonly min: number; readonly max: number | null }[] = [
  { min: 0, max: 1_000 },
  { min: 1_000, max: 10_000 },
  { min: 10_000, max: 50_000 },
  { min: 50_000, max: 100_000 },
  { min: 100_000, max: 270_000 },
  { min: 270_000, max: null },
]

export interface ValueBand {
  readonly min: number
  readonly max: number | null
  /** The band's purchases and their money, as served; null when the API abstains. */
  readonly count: number | null
  readonly value: number | null
}

/** The band's upper bound as the API and the analytics page take it: both bounds are inclusive, so a band stops a ban short of the next one's floor. */
export function bandCeiling(band: { readonly max: number | null }): number | null {
  return band.max === null ? null : band.max - 0.01
}

// ──────────────────────────────────────────────────────────── months ──

export interface MonthCell {
  readonly month: string
  readonly value: number | null
  /** Past the source's newest complete month: drawn as not yet complete, never as a fall. */
  readonly incomplete: boolean
}

export interface MonthGridYear {
  readonly year: number
  /** Twelve places; null where the source has no month. */
  readonly cells: readonly (MonthCell | null)[]
  /** The year's value as the page's year series holds it; null when it has none. */
  readonly total: number | null
  /** The year in progress: its total covers only the complete months. */
  readonly part: boolean
}

export interface MonthGrid {
  readonly years: readonly MonthGridYear[]
  /** The complete months' largest value: the scale's top. */
  readonly max: number
}

/**
 * The direct purchases' months as a year × month grid, through the cutoff.
 * A year's total is the year series' own figure (`years`), never the months
 * added here.
 */
export function monthGrid(months: readonly DirectMonth[], cutoff: string | null, years: readonly YearPoint[]): MonthGrid {
  const byMonth = new Map(months.map((point) => [point.month, point]))
  const totals = new Map(years.map((point) => [point.year, point.value]))
  const first = Number(months[0]?.month.slice(0, 4))
  const last = Number((cutoff ?? months[months.length - 1]?.month ?? '').slice(0, 4))
  if (!Number.isInteger(first) || !Number.isInteger(last)) return { years: [], max: 0 }
  let max = 0
  const rows: MonthGridYear[] = []
  for (let year = first; year <= last; year += 1) {
    const cells = Array.from({ length: 12 }, (_, index): MonthCell | null => {
      const month = `${year}-${String(index + 1).padStart(2, '0')}`
      const point = byMonth.get(month)
      return point ? { month, value: point.value, incomplete: cutoff !== null && month > cutoff } : null
    })
    const complete = cells.filter((cell): cell is MonthCell => cell !== null && !cell.incomplete && cell.value !== null)
    for (const cell of complete) max = Math.max(max, cell.value ?? 0)
    // A year's total only when it is complete: the year in progress is summed from another read's months, which need not agree with these cells.
    const part = complete.length < 12
    rows.push({ year, cells, total: part ? null : (totals.get(year) ?? null), part })
  }
  return { years: rows, max }
}

/** A year's largest complete month, or null when the year has none. */
export function peakMonth(grid: MonthGrid, year: number): MonthCell | null {
  const cells = (grid.years.find((row) => row.year === year)?.cells ?? []).filter((cell): cell is MonthCell => cell !== null && !cell.incomplete && cell.value !== null)
  return cells.length === 0 ? null : cells.reduce((best, cell) => ((cell.value ?? 0) > (best.value ?? 0) ? cell : best))
}

// ─────────────────────────────────────────────────────────── sellers ──

/** A supplier ranking's bucket, as the analytics read returns it. */
export interface SellerBucket {
  readonly key: string | null
  readonly kind: 'top' | 'other' | 'unknown'
  readonly displayKind?: string | null
  readonly displayName?: string | null
  readonly count: number
  readonly money: number | null
  readonly share: number | null
}

export interface SellersRead {
  /** The firms that won alone, ranked by awarded value, with the reserved groups (`joint`, `withheld`) as the API ranks them. */
  readonly ranking: Ranking
  /** The firms' own rows: each a segment with its served share. */
  readonly firms: readonly RankedRow[]
  /** Served shares of the year's awarded value, one bucket each; null when the API served no such bucket. */
  readonly joint: number | null
  readonly withheld: number | null
  readonly others: number | null
}

/** Who wins the contract awards: the ranking's rows and the three groups the API serves as buckets. `name` labels a bucket from the API's own fields. */
export function sellersOf(read: { readonly rankedBy: 'count' | 'value'; readonly buckets: readonly SellerBucket[] }, name: (bucket: SellerBucket) => string): SellersRead {
  const rows = read.buckets
    // A 13-digit key is a person's code: never a row of its own, never printed or linked (root, 1 December 2026).
    .filter((bucket) => bucket.kind === 'top' && bucket.key !== null && !/^\d{13}$/u.test(bucket.key.trim()))
    .map((bucket) => ({ key: bucket.key ?? '', label: name(bucket), count: bucket.count, value: bucket.money, share: bucket.share, displayKind: bucket.displayKind ?? null, displayName: bucket.displayName ?? null }))
  const reserved = (group: 'joint' | 'withheld') => read.buckets.find((bucket) => bucket.kind === 'top' && caReservedSupplierBucket(bucket) === group)?.share ?? null
  return {
    ranking: { rankedBy: read.rankedBy, rows },
    firms: rows.filter((row) => caReservedSupplierBucket({ key: row.key, displayKind: row.displayKind }) === null),
    joint: reserved('joint'),
    withheld: reserved('withheld'),
    others: read.buckets.find((bucket) => bucket.kind === 'other')?.share ?? null,
  }
}

// ──────────────────────────────────────────────────────────── treemap ──

export interface Rect {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

/** A squarified treemap of values (largest first) in a `width` × 1 box; rectangles as fractions of the box, in the values' order. A value of zero or less takes no rectangle (null). */
export function squarify(values: readonly number[], width: number): readonly (Rect | null)[] {
  const total = values.reduce((sum, value) => sum + Math.max(value, 0), 0)
  const rects: (Rect | null)[] = values.map(() => null)
  if (total <= 0 || width <= 0) return rects
  let x = 0
  let y = 0
  let w = width
  let h = 1
  let row: { readonly at: number; readonly area: number }[] = []
  const worst = (candidate: readonly { readonly area: number }[], side: number) => {
    const sum = candidate.reduce((acc, item) => acc + item.area, 0)
    const max = Math.max(...candidate.map((item) => item.area))
    const min = Math.min(...candidate.map((item) => item.area))
    return Math.max((side * side * max) / (sum * sum), (sum * sum) / (side * side * min))
  }
  const flush = () => {
    const sum = row.reduce((acc, item) => acc + item.area, 0)
    if (w >= h) {
      const thick = sum / h
      let top = y
      for (const item of row) {
        rects[item.at] = { x: x / width, y: top, w: thick / width, h: item.area / thick }
        top += item.area / thick
      }
      x += thick
      w -= thick
    } else {
      const thick = sum / w
      let left = x
      for (const item of row) {
        rects[item.at] = { x: left / width, y, w: item.area / thick / width, h: thick }
        left += item.area / thick
      }
      y += thick
      h -= thick
    }
    row = []
  }
  values.forEach((value, at) => {
    if (value <= 0) return
    const item = { at, area: (value / total) * width }
    const side = Math.min(w, h)
    if (row.length > 0 && worst([...row, item], side) > worst(row, side)) flush()
    row.push(item)
  })
  if (row.length > 0) flush()
  return rects
}
