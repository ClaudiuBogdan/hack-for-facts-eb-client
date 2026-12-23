import { ROMANIA_COUNTIES } from '@/lib/territory-counties'
import type { ParliamentMember } from '@/schemas/parliament'
import { foldSlug } from './text-fold'

/**
 * The elections whose results the site has for every county, both chambers and the diaspora (checked on 22 December
 * 2026), with their day. For the other years only the page of the whole election is complete.
 */
const COUNTY_RESULTS: Readonly<Record<number, string>> = { 2012: '2012-12-09', 2020: '2020-12-06', 2024: '2024-12-01' }

/**
 * Members of the 2012 legislature who came in through the partial election of 25 May 2014. The API gives no start
 * date; their numbers follow the end of the alphabetical list, and their first activity is from June 2014 on.
 */
const ELECTED_IN_2014: ReadonlySet<string> = new Set([
  '1:2012:177',
  '1:2012:178',
  '1:2012:179',
  '2:2012:413',
  '2:2012:414',
  '2:2012:415',
  '2:2012:416',
  '2:2012:417',
])

/** The election a mandate comes from, and the page of this site that shows the most precise result there is for it. */
export type MemberElection =
  | { readonly kind: 'county'; readonly contestKey: string; readonly day: string; readonly county: string }
  | { readonly kind: 'bucharest' | 'diaspora' | 'minorities'; readonly contestKey: string; readonly day: string }
  | { readonly kind: 'election' | 'partial-election'; readonly eventKey: string; readonly year: number }

type Mandate = Pick<ParliamentMember, 'memberId' | 'chamber' | 'judetSlug'>

/**
 * One of the national minorities' seats: a deputy with no constituency, because the seat is given nationally.
 * True for all 172 such deputies since 1990 (dev data, 23 December 2026). No senator lacks one: keep it to the Chamber.
 */
export function holdsMinoritySeat({ chamber, judetSlug }: Pick<Mandate, 'chamber' | 'judetSlug'>): boolean {
  return chamber === 'camera' && judetSlug === ''
}

/**
 * A result is the parties' and the independents', never this member's own. `undefined` when the mandate key names no
 * year.
 */
export function memberElection(member: Mandate): MemberElection | undefined {
  const { memberId, chamber, judetSlug } = member
  if (ELECTED_IN_2014.has(memberId)) return { kind: 'partial-election', eventKey: 'ro:parliamentary:2014', year: 2014 }
  // The mandate key: chamber, the legislature's first year, number (`1:2024:79`).
  const year = Number(/^\d+:(\d{4}):/.exec(memberId)?.[1])
  if (!year) return undefined
  const day = COUNTY_RESULTS[year]
  if (day) {
    const contest = (place: string) => `ro:parliamentary:${String(year)}:${day}:${chamber === 'senat' ? 'senate' : 'chamber'}:${place}`
    if (holdsMinoritySeat(member)) return { kind: 'minorities', contestKey: contest('national'), day }
    if (judetSlug === 'diaspora') return { kind: 'diaspora', contestKey: contest('diaspora'), day }
    const county = ROMANIA_COUNTIES.find(({ nameRo }) => foldSlug(nameRo) === judetSlug)
    if (county?.code === 'B') return { kind: 'bucharest', contestKey: contest('county:B'), day }
    if (county) return { kind: 'county', contestKey: contest(`county:${county.code}`), day, county: county.nameRo }
  }
  return { kind: 'election', eventKey: `ro:parliamentary:${String(year)}`, year }
}
