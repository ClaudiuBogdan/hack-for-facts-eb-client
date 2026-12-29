import type { CaWinnerRow } from './contract-award-model'

/** Whose page it is: an institution's, whose other side are firms, or a firm's, whose other side are institutions. */
export type ProfileSide = 'institution' | 'firm'

/** An award in a profile page's list, with the notice it came from; `buyer` is read for a firm's list alone. */
export interface NoticeRow extends CaWinnerRow {
  readonly noticeNo: string | null
}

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
  readonly rows: readonly NoticeRow[]
  /**
   * The contracts and orders that count, and their sum. On a firm's page a
   * joint win is not among them: SEAP publishes the whole contract's amount,
   * not the firm's part.
   */
  readonly counted: number
  readonly countedLei: number
  readonly frameworks: number
  /** The framework agreements' ceilings, lowest and highest: limits, never added. */
  readonly ceilings: { readonly from: number; readonly to: number } | null
  readonly firstDay: string | null
  readonly lastDay: string | null
}

/** An amount is one firm's own only when it won alone. */
export const isShared = (row: Pick<NoticeRow, 'winnerCount'>, side: ProfileSide): boolean => side === 'firm' && row.winnerCount > 1

export function groupByNotice(rows: readonly NoticeRow[], side: ProfileSide): readonly NoticeGroup[] {
  const groups = new Map<string, NoticeRow[]>()
  for (const row of rows) {
    // A record with no notice number is a group of its own.
    const key = row.noticeNo ?? row.recordId
    const own = groups.get(key)
    if (own) own.push(row)
    else groups.set(key, [row])
  }
  return [...groups].map(([key, own]) => {
    const amounts = own.flatMap((row) => (!row.ceiling && !row.underReview && row.amountLei !== null && !isShared(row, side) ? [row.amountLei] : []))
    const frameworks = own.filter((row) => row.ceiling)
    const ceilings = frameworks.flatMap((row) => (row.amountLei !== null && row.amountLei > 0 ? [row.amountLei] : []))
    const days = own.flatMap((row) => (row.awardDay ? [row.awardDay] : [])).sort()
    return {
      key,
      title: own.find((row) => row.title !== null)?.title ?? null,
      cpvCode: own[0]!.cpvCode,
      rows: own,
      counted: amounts.length,
      countedLei: amounts.reduce((sum, amount) => sum + amount, 0),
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
