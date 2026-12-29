import { graphqlQuery } from '@/lib/graphql/graphql-client'
import type { AwardMarks } from '../lib/award-marks'
import { CA_NAMES_UNAVAILABLE, caBuyerShown, caRowOf, type CaSort } from '../lib/contract-award-model'
import type { NoticeRow, ProfileSide } from '../lib/notice-groups'
import type { ProfilePeriod } from '../lib/profile-period'
import { profileAwardsResponseSchema, procurementProfileAwardsQuery } from './graphql/procurement-profile-queries'
import { readConsistent } from './procurement-contract-award-api'

/** A list's first page: the most a reader who is not signed in is given. */
const PAGE = 50

/** The page's own scope in the analysis: an institution's purchases, or a firm's sales. */
export const ownScope = (side: ProfileSide, cui: string) => (side === 'institution' ? { authorityCui: cui } : { supplierCui: cui })

/** The analysis's words for a period: a whole year, or its months. */
export const scopeOfPeriod = (period: ProfilePeriod) => (period.through ? { from: period.from, to: period.through } : { year: period.year })

export interface ProfileAwards {
  /** The first day published (the floor). */
  readonly floor: string
  /** The names view was not readable for the read: no winner carries a code or a name. */
  readonly winnersUnnamed: boolean
  /** Every record of the period, framework agreements included; `rows` are the first 50 in the order asked. */
  readonly total: number
  readonly rows: readonly NoticeRow[]
  /** The period's largest contracts and orders, up to 50, with how many there are; null when the analysis abstains. */
  readonly marks: AwardMarks | null
}

export interface ProfileAwardsRequest {
  readonly side: ProfileSide
  readonly cui: string
  readonly period: ProfilePeriod
  /** The period's days, as the award lists take them (`caWindowOf`). */
  readonly window: { readonly from: string; readonly to: string }
  readonly sort: Extract<CaSort, 'awardDayDesc' | 'amountDesc'>
}

const amountOf = (text: string | null): number | null => (text === null || !Number.isFinite(Number(text)) ? null : Number(text))

/** The period's awards on a profile page: a page of them with their notices, and its largest contracts. */
export async function fetchProfileAwards({ side, cui, period, window, sort }: ProfileAwardsRequest, signal?: AbortSignal): Promise<ProfileAwards> {
  const variables = { cui, ...window, sort, size: PAGE, scope: { grain: 'contract', ...ownScope(side, cui), ...scopeOfPeriod(period) } }
  const { list, marks } = await readConsistent(
    () =>
      graphqlQuery<unknown>(procurementProfileAwardsQuery(side), variables, { operationName: 'ProcurementProfileAwards', signal }).then((data) =>
        profileAwardsResponseSchema.parse(data),
      ),
    // Two lists of different sources: nothing says they are of one snapshot, and neither is said beside the other as one count.
    () => true,
    signal,
  )
  return {
    floor: list.window.floor,
    winnersUnnamed: list.disclosureKey === CA_NAMES_UNAVAILABLE,
    total: list.total,
    rows: list.items.map((item) => ({ ...caRowOf(item), noticeNo: item.noticeNo?.trim() || null, buyer: item.buyer ? caBuyerShown(item.buyer) : null })),
    marks:
      marks.total === null
        ? null
        : { total: Number(marks.total), rows: marks.items.map((item) => ({ id: item.id, day: item.date, title: item.title, amount: amountOf(item.valueRon) })) },
  }
}
