import { graphqlQuery } from '@/lib/graphql/graphql-client'
import type { AwardMarks } from '../lib/award-marks'
import { CA_NAMES_UNAVAILABLE, caBuyerShown, caRowOf, type CaSort } from '../lib/contract-award-model'
import type { NoticeRow, ProfileSide } from '../lib/notice-groups'
import type { ProfilePeriod } from '../lib/profile-period'
import { PROCUREMENT_PROFILE_MARKS_QUERY, profileAwardsResponseSchema, profileMarksResponseSchema, procurementProfileAwardsQuery } from './graphql/procurement-profile-queries'
import { readConsistent } from './procurement-contract-award-api'

/** A list's first page: the most a reader who is not signed in is given. */
export const PROFILE_AWARDS_READ = 50

/** The page's own scope in the analysis: an institution's purchases, or a firm's sales. */
export const ownScope = (side: ProfileSide, cui: string) => (side === 'institution' ? { authorityCui: cui } : { supplierCui: cui })

/** The analysis's words for a period: a whole year, or its months. */
export const scopeOfPeriod = (period: ProfilePeriod) => (period.through ? { from: period.from, to: period.through } : { year: period.year })

export interface ProfileAwards {
  /** The first day published (the floor). */
  readonly floor: string
  /** The answer carries no winner's code or name. */
  readonly winnersUnnamed: boolean
  /** Every record of the period, framework agreements included; `rows` are the first 50 in the order asked. */
  readonly total: number
  readonly rows: readonly NoticeRow[]
}

export interface ProfileAwardsRequest {
  readonly side: ProfileSide
  readonly cui: string
  /** The period's days, as the award lists take them (`caWindowOf`). */
  readonly window: { readonly from: string; readonly to: string }
  readonly sort: Extract<CaSort, 'awardDayDesc' | 'amountDesc'>
}

/** A page of the period's awards on a profile page, with their notices. */
export async function fetchProfileAwards({ side, cui, window, sort }: ProfileAwardsRequest, signal?: AbortSignal): Promise<ProfileAwards> {
  const variables = { cui, ...window, sort, size: PROFILE_AWARDS_READ }
  const { list } = await readConsistent(
    () =>
      graphqlQuery<unknown>(procurementProfileAwardsQuery(side), variables, { operationName: 'ProcurementProfileAwards', signal }).then((data) =>
        profileAwardsResponseSchema.parse(data),
      ),
    // One field: nothing it could disagree with.
    () => true,
    signal,
  )
  return {
    floor: list.window.floor,
    winnersUnnamed: list.disclosureKey === CA_NAMES_UNAVAILABLE,
    total: list.total,
    rows: list.items.map((item) => ({ ...caRowOf(item), noticeNo: item.noticeNo?.trim() || null, buyer: item.buyer ? caBuyerShown(item.buyer) : null })),
  }
}

export interface ProfileMarksRequest {
  readonly side: ProfileSide
  readonly cui: string
  readonly period: ProfilePeriod
}

const amountOf = (text: string | null): number | null => (text === null || !Number.isFinite(Number(text)) ? null : Number(text))

/** The period's largest contracts and orders, up to 50, with how many there are; null when the analysis abstains. They name no party. */
export async function fetchProfileMarks({ side, cui, period }: ProfileMarksRequest, signal?: AbortSignal): Promise<AwardMarks | null> {
  const variables = { size: PROFILE_AWARDS_READ, scope: { grain: 'contract', ...ownScope(side, cui), ...scopeOfPeriod(period) } }
  const { marks } = profileMarksResponseSchema.parse(await graphqlQuery<unknown>(PROCUREMENT_PROFILE_MARKS_QUERY, variables, { operationName: 'ProcurementProfileMarks', signal }))
  if (marks.total === null) return null
  return { total: Number(marks.total), rows: marks.items.map((item) => ({ id: item.id, day: item.date, title: item.title, amount: amountOf(item.valueRon) })) }
}
