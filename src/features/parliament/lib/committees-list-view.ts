import type { ParliamentCommittee } from '@/schemas/parliament'
import type { CommitteeChamberFilter, CommitteeTypeFilter } from './committee-browse-search'

/**
 * How the Comisii list lays out the rows it read (design A, chamber by chamber): a column per chamber, the type a
 * caption over its rows inside it, A to Z inside a type. Under "Toate legislaturile" the same, once per legislature,
 * the latest first. Pure, so the page and its tests share it.
 */

export type CommitteeChamberId = 'camera_deputatilor' | 'senat'

export const COMMITTEE_CHAMBERS: readonly CommitteeChamberId[] = ['camera_deputatilor', 'senat']

/** A committee the served data gives no type (every Senate committee before 2024): a named group, never "permanent". */
export const UNTYPED_COMMITTEE = 'fara-tip'

/** The standing committees first, then the joint, the special, and those with no type. */
const TYPE_ORDER: readonly string[] = ['permanent', 'joint', 'special', UNTYPED_COMMITTEE]

export const committeeTypeOf = (committee: ParliamentCommittee): string => committee.committeeType ?? UNTYPED_COMMITTEE

const byName = (left: ParliamentCommittee, right: ParliamentCommittee): number =>
  left.name.localeCompare(right.name, 'ro') || left.committeeKey.localeCompare(right.committeeKey)

export type CommitteeTypeGroup = { readonly type: string; readonly rows: readonly ParliamentCommittee[] }

/** Rows by type in the order above (a type the app does not know goes last); A to Z inside each. */
export function groupCommitteesByType(rows: readonly ParliamentCommittee[]): readonly CommitteeTypeGroup[] {
  const groups = new Map<string, ParliamentCommittee[]>()
  for (const row of rows) {
    const type = committeeTypeOf(row)
    groups.set(type, [...(groups.get(type) ?? []), row])
  }
  const rank = (type: string) => (TYPE_ORDER.includes(type) ? TYPE_ORDER.indexOf(type) : TYPE_ORDER.length)
  return [...groups.entries()]
    .sort((left, right) => rank(left[0]) - rank(right[0]) || left[0].localeCompare(right[0]))
    .map(([type, list]) => ({ type, rows: [...list].sort(byName) }))
}

export type CommitteeChamberColumn = {
  readonly chamber: CommitteeChamberId
  readonly total: number
  readonly groups: readonly CommitteeTypeGroup[]
}

export type CommitteesChambersView = {
  readonly columns: readonly CommitteeChamberColumn[]
  readonly total: number
}

/** One column per chamber shown, in the chambers' order, even an empty one (it says so). */
export function committeesChambersView(rows: readonly ParliamentCommittee[], chambers: readonly CommitteeChamberId[]): CommitteesChambersView {
  const columns = chambers.map((chamber) => {
    const own = rows.filter((row) => row.chamber === chamber)
    return { chamber, total: own.length, groups: groupCommitteesByType(own) }
  })
  return { columns, total: columns.reduce((sum, column) => sum + column.total, 0) }
}

export type CommitteesLegislatureSection = {
  /** A legislature's first year; `''` for rows the data gives none. */
  readonly legislature: string
  readonly view: CommitteesChambersView
}

/** "Toate legislaturile": one section per legislature with rows, the latest first; rows with none at the end. */
export function committeesLegislatureSections(
  rows: readonly ParliamentCommittee[],
  chambers: readonly CommitteeChamberId[],
): readonly CommitteesLegislatureSection[] {
  const years = [...new Set(rows.map((row) => row.legislature ?? ''))].sort((left, right) => {
    if (left === '' || right === '') return left === '' ? 1 : -1
    return right.localeCompare(left)
  })
  return years.map((legislature) => ({
    legislature,
    view: committeesChambersView(
      rows.filter((row) => (row.legislature ?? '') === legislature),
      chambers,
    ),
  }))
}

/** The chambers a chamber filter shows. */
export function committeeChambersShown(chamber: CommitteeChamberFilter): readonly CommitteeChamberId[] {
  return chamber === 'all' ? COMMITTEE_CHAMBERS : [chamber]
}

/**
 * The rows the chamber and type filters let through (the name search is the server's), and how many the type filter
 * left out only because the data gives them no type: the list says so, with a way to show every type.
 */
export function filterCommittees(
  rows: readonly ParliamentCommittee[],
  filters: { readonly chamber: CommitteeChamberFilter; readonly tip: CommitteeTypeFilter },
): { readonly rows: readonly ParliamentCommittee[]; readonly untypedHidden: number } {
  const inChambers = rows.filter((row) => filters.chamber === 'all' || row.chamber === filters.chamber)
  if (filters.tip === 'all') return { rows: inChambers, untypedHidden: 0 }
  return {
    rows: inChambers.filter((row) => row.committeeType === filters.tip),
    untypedHidden: inChambers.filter((row) => row.committeeType === undefined).length,
  }
}

/** The opening most names share ("Comisia", "Comisia pentru"), set quieter so the eye lands on what tells them apart. */
const NAME_LEAD = /^Comisia (?:pentru )?/u

export function splitCommitteeName(name: string): { readonly lead: string; readonly rest: string } {
  const lead = NAME_LEAD.exec(name)?.[0] ?? ''
  return { lead, rest: name.slice(lead.length) }
}
