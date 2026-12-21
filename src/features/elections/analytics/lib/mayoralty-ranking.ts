import { t } from '@lingui/core/macro'
import { lineLabel, NAMED_LINES, type Line } from './lines'
import type { MayoraltyEdition } from './mayoralties'

const MIN_WINS = 10

type WinningLine = { readonly key: string; readonly line: Line; readonly label: string; value: number }

/**
 * Count each office once, even when the winner represents several political families. `without` leaves out the places
 * of those counties, as a published total that does not cover them.
 */
export function mayoraltyCounts({ edition, without = [] }: { readonly edition: MayoraltyEdition; readonly without?: readonly string[] }) {
  const wins = new Map<string, WinningLine>()
  let missing = edition.unmatched.size
  let resolved = 0
  for (const [siruta, { winner, county }] of edition.places) {
    if (edition.unmatched.has(siruta) || (county && without.includes(county))) continue
    if (!winner) {
      missing++
      continue
    }
    resolved++
    const { key } = winner
    let row = wins.get(key)
    if (!row) {
      const line = key === 'ind' ? 'ind' : NAMED_LINES.find(name => name === key) ?? 'other'
      row = { key, line, label: line === 'ind' ? lineLabel(line) : winner.label, value: 0 }
      wins.set(key, row)
    }
    row.value++
  }
  return { wins, missing, resolved }
}

/** The places with a winner outside `counties`: the scope of a published total that leaves those counties out. */
export function countedOutside({ edition, counties }: { readonly edition: MayoraltyEdition; readonly counties: readonly string[] }) {
  return mayoraltyCounts({ edition, without: counties }).resolved
}

type RankingRow = Omit<WinningLine, 'value'> & { readonly counts: readonly (number | null)[] }

function byLatest(a: RankingRow, b: RankingRow) {
  for (let i = a.counts.length - 1; i >= 0; i--) {
    const difference = (b.counts[i] ?? 0) - (a.counts[i] ?? 0)
    if (difference) return difference
  }
  return a.label.localeCompare(b.label, 'ro')
}

/**
 * Oldest edition first. A cell is the number of mayoralties a line won that year, „—" when it won none: the tables list
 * only the lines the server indexes, not the ballot, so the ranking says nothing of who stood. „Fără rezultat" counts
 * places, so a complete edition reads 0 there.
 */
export function mayoraltyRanking({ editions }: { readonly editions: readonly MayoraltyEdition[] }) {
  const columns = editions.map(edition => mayoraltyCounts({ edition }))
  const lines = new Map(columns.flatMap(({ wins }) => [...wins]))
  const rows: RankingRow[] = []
  const folded: { key: string; label: string; total: number }[] = []
  // „Alte liste" follows the same rule: „—" in a year none of its pooled lines won a mayoralty.
  const otherCounts: (number | null)[] = columns.map(() => null)
  for (const { key, line, label } of lines.values()) {
    const counts = columns.map(({ wins }) => wins.get(key)?.value ?? null)
    if (key === 'ind' || counts.some(value => value !== null && value >= MIN_WINS)) {
      rows.push({ key, line, label, counts })
    } else {
      counts.forEach((value, i) => { if (value !== null) otherCounts[i] = (otherCounts[i] ?? 0) + value })
      folded.push({ key, label, total: counts.reduce<number>((sum, value) => sum + (value ?? 0), 0) })
    }
  }
  rows.sort(byLatest)
  // The pooled rows close the table whatever their counts: „Alte liste", then „Fără rezultat".
  // The pooled lines, by their five-year total: the ranking lists them under the table.
  const others = folded.sort((a, b) => b.total - a.total || a.label.localeCompare(b.label, 'ro'))
  if (others.length) rows.push({ key: 'other', line: 'other', label: t`Alte liste (${others.length})`, counts: otherCounts })
  rows.push({ key: 'missing', line: 'other', label: t`Fără rezultat`, counts: columns.map(column => column.missing) })
  return { rows, others, resolved: columns.map(column => column.resolved) }
}
