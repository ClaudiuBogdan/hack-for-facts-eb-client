import { z } from 'zod'
import { CA_ROW_FIELDS, caBuyerSchema, caRowSchema } from '@/features/procurement/api/graphql/procurement-contract-award-queries'
import { caBuyerShown, caWinnerShown, type CaPartyShown, type CaWinner, type ContractAward } from '@/features/procurement/lib/contract-award-model'
import { tidyName, tidyTitle } from '@/features/procurement/lib/home-model'

/**
 * An award as the procurement prototypes list it: the page's own row
 * (`caRowSchema`) with the notice it came from.
 */

export const AWARD_ROW_FIELDS = `${CA_ROW_FIELDS} noticeNo`
/** A firm's list names the institution on each row; an institution's own list does not. */
export const AWARD_BUYER_FIELDS = 'buyer { fiscalCode displayKind name nameSource }'
export const awardRowSchema = caRowSchema.extend({ noticeNo: z.string().nullable(), buyer: caBuyerSchema.nullish() })

export interface AwardRow {
  readonly id: string
  readonly day: string | null
  readonly amount: number | null
  /** `ordinary` | `call_off` | `framework_agreement` | null. */
  readonly kind: string | null
  readonly title: string | null
  readonly cpvCode: string | null
  readonly noticeNo: string | null
  readonly winners: readonly CaWinner[]
  /** Read only for a firm's list (`AWARD_BUYER_FIELDS`). */
  readonly buyer: ContractAward['buyer']
  /** In the totals: an awarded contract or order, neither its identity nor its amount under review. Never a framework's ceiling. */
  readonly counted: boolean
}

/** A record of a chart or a ranking, which name no winner. */
export type AwardMark = Pick<AwardRow, 'id' | 'day' | 'amount' | 'kind' | 'title'>

/** An amount as served; none is null, never zero. */
export const amountOf = (text: string | null): number | null => (text === null || !Number.isFinite(Number(text)) ? null : Number(text))

export function awardRowOf(raw: z.infer<typeof awardRowSchema>): AwardRow {
  return {
    id: raw.recordId,
    day: raw.awardDay,
    amount: amountOf(raw.amountLei),
    kind: raw.contractKind,
    title: raw.title?.trim() || null,
    cpvCode: raw.cpvCode,
    noticeNo: raw.noticeNo,
    winners: raw.winners.map((winner) => ({ order: winner.order, shown: caWinnerShown(winner), disclosed: winner.disclosed })),
    buyer: raw.buyer ? caBuyerShown(raw.buyer) : null,
    counted: raw.valueKind === 'awarded' && raw.status === 'awarded' && raw.additive,
  }
}

/** A page of the analysis's records, by value: its total and the marks it holds. */
export const MARK_FIELDS = 'total items { id date title valueRon contractKind }'
export const marksSchema = z.object({
  total: z.string().nullable(),
  items: z.array(z.object({ id: z.string(), date: z.string().nullable(), title: z.string().nullable(), valueRon: z.string().nullable(), contractKind: z.string().nullable() })),
})

export interface Marks {
  readonly total: number
  readonly rows: readonly AwardMark[]
}

/** Null when the analysis abstains (no total): the records are then unknown, not none. */
export function marksOf(raw: z.infer<typeof marksSchema>): Marks | null {
  if (raw.total === null) return null
  return { total: Number(raw.total), rows: raw.items.map((item) => ({ id: item.id, day: item.date, title: item.title, kind: item.contractKind, amount: amountOf(item.valueRon) })) }
}

/** The marks a chart can place: a day and an amount in lei. A joint win has none for one firm. */
export const drawable = (marks: readonly AwardMark[]) => marks.filter((mark): mark is AwardMark & { readonly day: string; readonly amount: number } => mark.day !== null && mark.amount !== null && mark.amount > 0)

export const isCeiling = (kind: string | null) => kind === 'framework_agreement'

/** A company's name as a reader writes it; anything else as served. */
export const readerShown = <T extends CaPartyShown>(shown: T): T => (shown.kind === 'company' && shown.name ? { ...shown, name: tidyName(shown.name) } : shown)

export const markTitle = (mark: Pick<AwardMark, 'title'>): string | null => tidyTitle(mark.title)
