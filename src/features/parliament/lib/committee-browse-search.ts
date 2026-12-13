import type { MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import { LATEST_LEGISLATURE } from '../api/graphql/parliament-translate'
import { foldText } from './text-fold'

/**
 * URL state for the committee browse (`/parlament/comisii`).
 *
 * These filters used to be component `useState`, so a filtered list could not be
 * shared, bookmarked, or restored on back-navigation — and the page silently
 * reset to the default legislature on every mount. URL search params are this
 * app's shareable-state contract (AGENTS.md), so they live here.
 */
export type CommitteeChamberFilter = 'all' | 'camera_deputatilor' | 'senat'

/**
 * The institutional axis, and the one that actually separates these bodies:
 * a permanent committee sits for the legislature and screens bills in its
 * domain; a special one is convened for a single question; a joint one belongs
 * to both chambers. The browse had no way to ask for one.
 */
export type CommitteeTypeFilter = 'all' | 'permanent' | 'special' | 'joint'

export interface ParliamentCommitteeBrowseSearch {
  readonly chamber?: CommitteeChamberFilter
  /** A legislature start year, or `'all'` for every legislature. */
  readonly legislatura?: string
  readonly tip?: CommitteeTypeFilter
  /** Free-text over the committee NAME. Filtered client-side — see below. */
  readonly q?: string
}

const CHAMBER_VALUES: ReadonlySet<string> = new Set([
  'all',
  'camera_deputatilor',
  'senat',
])

/** Post-1990 legislature start years, plus the explicit "all" escape hatch. */
export const COMMITTEE_LEGISLATURE_YEARS: readonly string[] = [
  '2024',
  '2020',
  '2016',
  '2012',
  '2008',
  '2004',
  '2000',
  '1996',
  '1992',
  '1990',
]

const LEGISLATURE_VALUES: ReadonlySet<string> = new Set([
  'all',
  ...COMMITTEE_LEGISLATURE_YEARS,
])

/**
 * The browse default. The server orders committees by `committee_key` (text), so
 * with no legislature filter the first page is the 1990 committees — default to
 * the current legislature instead.
 */
export const DEFAULT_COMMITTEE_LEGISLATURE = LATEST_LEGISLATURE

const TYPE_VALUES: ReadonlySet<string> = new Set([
  'all',
  'permanent',
  'special',
  'joint',
])

/**
 * Tolerant parse: unknown values fall back to the defaults, never to an error. The list's route reads its address with
 * `parseCommitteesListSearch` (`committees-list-search.ts`), which also overrides the root's raw copy of a bad key;
 * this one stays for the design prototype (`src/development/prototypes/parliament/tab-comisii.*`).
 */
export function parseCommitteeBrowseSearch(
  search: Record<string, unknown>,
): ParliamentCommitteeBrowseSearch {
  const chamber = search['chamber']
  const legislatura = search['legislatura']
  const tip = search['tip']
  const q = search['q']
  return {
    ...(typeof chamber === 'string' && CHAMBER_VALUES.has(chamber)
      ? { chamber: chamber as CommitteeChamberFilter }
      : {}),
    ...(typeof legislatura === 'string' && LEGISLATURE_VALUES.has(legislatura)
      ? { legislatura }
      : {}),
    ...(typeof tip === 'string' && TYPE_VALUES.has(tip)
      ? { tip: tip as CommitteeTypeFilter }
      : {}),
    ...(typeof q === 'string' && q.trim() ? { q: q.trim() } : {}),
  }
}

export function matchesCommitteeQuery(name: string, q: string | undefined): boolean {
  if (!q) return true
  return foldText(name).includes(foldText(q))
}

/** A committee's type in one word (the committee's own page); an unknown type is shown as served. */
export const COMMITTEE_TYPE_BADGES: Readonly<Record<string, MessageDescriptor>> = {
  permanent: msg`Permanentă`,
  // „Comună" alone is the catalogue's municipality ("Commune").
  joint: msg({ message: 'Comună', context: 'committee type' }),
  special: msg`Specială`,
}
