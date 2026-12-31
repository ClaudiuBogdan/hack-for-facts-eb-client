import type { AwardRow } from '../shared/award-rows'
import type { ProfileSide } from './reads'

/**
 * A list of awards by the notice they came from: one notice often gives a
 * contract to each of a dozen firms, all under one title, and a page of them
 * reads as the same line over and over.
 */
export interface NoticeGroup {
  readonly key: string
  readonly title: string | null
  readonly cpvCode: string | null
  /** In the list's own order. */
  readonly rows: readonly AwardRow[]
  /**
   * The contracts and orders that count, and their sum. On a firm's page a
   * joint win is not among them: SEAP publishes the whole contract's amount,
   * not the firm's part.
   */
  readonly counted: number
  readonly countedLei: number
  /** The framework agreements' ceilings, lowest and highest: limits, never added. */
  readonly frameworks: number
  readonly ceilings: { readonly from: number; readonly to: number } | null
  readonly firstDay: string | null
  readonly lastDay: string | null
}

/** An amount is one firm's own only when it won alone. */
const isShared = (row: AwardRow, side: ProfileSide) => side === 'firm' && row.winners.length > 1

export function groupByNotice(rows: readonly AwardRow[], side: ProfileSide): readonly NoticeGroup[] {
  const groups = new Map<string, AwardRow[]>()
  for (const row of rows) {
    // A record with no notice number is a group of its own.
    const key = row.noticeNo ?? row.id
    groups.set(key, [...(groups.get(key) ?? []), row])
  }
  return [...groups].map(([key, own]) => {
    const counted = own.filter((row) => row.counted && row.amount !== null && !isShared(row, side))
    const frameworks = own.filter((row) => row.kind === 'framework_agreement')
    const ceilings = frameworks.flatMap((row) => (row.amount !== null && row.amount > 0 ? [row.amount] : []))
    const days = own.flatMap((row) => (row.day ? [row.day] : [])).sort()
    return {
      key,
      title: own.find((row) => row.title !== null)?.title ?? null,
      cpvCode: own[0]!.cpvCode,
      rows: own,
      counted: counted.length,
      countedLei: counted.reduce((sum, row) => sum + row.amount!, 0),
      frameworks: frameworks.length,
      ceilings: ceilings.length > 0 ? { from: Math.min(...ceilings), to: Math.max(...ceilings) } : null,
      firstDay: days[0] ?? null,
      lastDay: days[days.length - 1] ?? null,
    }
  })
}

/** „79400000-8 - Consultanta in afaceri (Rev.2)" → „Consultanta in afaceri": the category's words, without its code and edition. */
export function tidyPurchaseTitle(title: string): string {
  const bare = title
    .replace(/^\d{8}-\d\s*[-–]\s*/u, '')
    .replace(/\s*\(rev\.?\s*\d+\)\s*$/iu, '')
    .trim()
  return bare === '' ? title : bare
}
