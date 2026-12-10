import { useNavigate } from '@tanstack/react-router'
import { LATEST_LEGISLATURE } from '@/features/parliament/api/graphql/parliament-translate'
import { useParliamentCommitteesBrowse } from '@/features/parliament/hooks/use-parliament-data'
import {
  COMMITTEE_LEGISLATURE_YEARS,
  matchesCommitteeQuery,
  parseCommitteeBrowseSearch,
  type CommitteeChamberFilter,
  type CommitteeTypeFilter,
} from '@/features/parliament/lib/committee-browse-search'
import type { ParliamentCommittee } from '@/schemas/parliament'
import { useTabSearch } from './tabs.shared'

/**
 * The Comisii tab's model: today's four address keys (`chamber`, `legislatura`, `tip`, `q`, parsed by today's own
 * `parseCommitteeBrowseSearch`), today's hook (`useParliamentCommitteesBrowse`), one read per chamber.
 *
 * One thing is read differently from today's page, on purpose. Today the Senate is asked without a legislature
 * (the page was written when its rows carried none). On the dev API every Senate row now carries one (probe of
 * 9 December 2026: `chamber: senat, legislature: 2024` answers 33 rows), so today's default view lists 234 Senate
 * committees of ten legislatures under „Legislatura 2024". Here both chambers are asked for the legislature
 * chosen. Each read is then one page (the largest is 60 rows), so nothing walks a list: only
 * `legislatura=all` still reads the whole directory, as today.
 */

export type ChamberId = 'camera_deputatilor' | 'senat'

export const CHAMBERS: readonly { readonly id: ChamberId; readonly label: string; readonly short: string }[] = [
  { id: 'camera_deputatilor', label: 'Camera Deputaților', short: 'Camera' },
  { id: 'senat', label: 'Senat', short: 'Senat' },
]

export const chamberLabel = (chamber: string): string => CHAMBERS.find((entry) => entry.id === chamber)?.label ?? chamber

export const CHAMBER_OPTIONS: readonly { readonly value: CommitteeChamberFilter; readonly label: string; readonly short: string }[] = [
  { value: 'all', label: 'Toate', short: 'Toate' },
  ...CHAMBERS.map((chamber) => ({ value: chamber.id, label: chamber.label, short: chamber.short })),
]

/** Today's words for the type filter. */
export const TYPE_OPTIONS: readonly { readonly value: CommitteeTypeFilter; readonly label: string }[] = [
  { value: 'all', label: 'Toate tipurile' },
  { value: 'permanent', label: 'Permanente' },
  { value: 'special', label: 'Speciale' },
  { value: 'joint', label: 'Comune' },
]

export const ALL_LEGISLATURES = 'all'
export const LEGISLATURE_YEARS = COMMITTEE_LEGISLATURE_YEARS
export const legislatureLabel = (value: string): string => (value === ALL_LEGISLATURES ? 'Toate legislaturile' : `Legislatura ${value}`)

/** A row with no type in the served data: a named bucket, never folded into „permanente". */
export const NO_TYPE = 'fara-tip'
const TYPE_ORDER: readonly string[] = ['permanent', 'joint', 'special', NO_TYPE]
const TYPE_PLURAL: Readonly<Record<string, string>> = { permanent: 'Permanente', joint: 'Comune', special: 'Speciale', [NO_TYPE]: 'Tip nepublicat' }
const TYPE_SINGULAR: Readonly<Record<string, string>> = { permanent: 'Permanentă', joint: 'Comună', special: 'Specială', [NO_TYPE]: 'Tip nepublicat' }
const TYPE_HEADING: Readonly<Record<string, string>> = {
  permanent: 'Comisii permanente',
  joint: 'Comisii comune',
  special: 'Comisii speciale',
  [NO_TYPE]: 'Comisii fără tip publicat',
}

export const typeOf = (committee: ParliamentCommittee): string => committee.committeeType ?? NO_TYPE
/** A type the app has no word for is printed as served. */
export const typePlural = (type: string): string => TYPE_PLURAL[type] ?? type
export const typeSingular = (type: string): string => TYPE_SINGULAR[type] ?? type
export const typeHeading = (type: string): string => TYPE_HEADING[type] ?? type

export type CommitteesSearch = {
  readonly chamber: CommitteeChamberFilter
  readonly legislatura: string
  readonly tip: CommitteeTypeFilter
  readonly q: string | undefined
  /** Prototype only, to look at a state: `incarcare`, `eroare` (both reads fail) or `eroare-senat`. */
  readonly demo: string | undefined
}

export function useCommitteesSearch(): CommitteesSearch {
  const raw = useTabSearch()
  const parsed = parseCommitteeBrowseSearch(raw)
  return {
    chamber: parsed.chamber ?? 'all',
    legislatura: parsed.legislatura ?? LATEST_LEGISLATURE,
    tip: parsed.tip ?? 'all',
    q: parsed.q,
    demo: raw.demo,
  }
}

type SearchPatch = { readonly chamber?: CommitteeChamberFilter; readonly legislatura?: string; readonly tip?: CommitteeTypeFilter; readonly q?: string }

/** A change of the tab's keys as it is written in the address: a default is left out. */
export function addressPatch(patch: SearchPatch): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {}
  if ('chamber' in patch) out.chamber = patch.chamber === 'all' ? undefined : patch.chamber
  if ('legislatura' in patch) out.legislatura = patch.legislatura === LATEST_LEGISLATURE ? undefined : patch.legislatura
  if ('tip' in patch) out.tip = patch.tip === 'all' ? undefined : patch.tip
  if ('q' in patch) out.q = patch.q?.trim() ? patch.q.trim() : undefined
  return out
}

/** Every filter back to its default; the legislature is kept unless `legislature` is set too. */
export const CLEAR_FILTERS: SearchPatch = { chamber: 'all', tip: 'all', q: undefined }

/** Writes a change of the tab's keys to the address in place (a typed search, a picked legislature). */
export function useApplySearch(): (patch: SearchPatch) => void {
  const navigate = useNavigate()
  return (patch) => {
    void navigate({
      to: '.',
      search: ((previous: Record<string, unknown>) => ({ ...previous, ...addressPatch(patch) })) as never,
      replace: true,
      resetScroll: false,
    })
  }
}

export type ChamberRead = {
  readonly chamber: ChamberId
  /** Asked at all: under „Toate legislaturile" a chamber the filter leaves out is not read (as today). */
  readonly wanted: boolean
  readonly rows: readonly ParliamentCommittee[] | undefined
  readonly isLoading: boolean
  readonly isError: boolean
  readonly retry: () => void
  /** Only when the fetcher's twelve-page cap was reached: more rows remain. */
  readonly hasMore: boolean
  readonly loadMore: () => void
  readonly isLoadingMore: boolean
}

function useChamberRead(chamber: ChamberId, search: CommitteesSearch): ChamberRead {
  const single = search.legislatura !== ALL_LEGISLATURES
  // One legislature: both chambers are read (two pages of at most 60 rows), so switching the chamber reads nothing.
  const wanted = single || search.chamber === 'all' || search.chamber === chamber
  const read = useParliamentCommitteesBrowse({ chamber, ...(single ? { legislature: search.legislatura } : {}) }, { enabled: wanted })
  const failing = search.demo === 'eroare' || (search.demo === 'eroare-senat' && chamber === 'senat')
  const pending = search.demo === 'incarcare'
  return {
    chamber,
    wanted,
    rows: failing || pending ? undefined : read.data?.pages.flatMap((page) => page.committees),
    isLoading: pending || (!failing && wanted && read.isLoading),
    isError: failing || read.isError,
    retry: () => void read.refetch(),
    hasMore: read.hasNextPage,
    loadMore: () => void read.fetchNextPage(),
    isLoadingMore: read.isFetchingNextPage,
  }
}

const byName = (left: ParliamentCommittee, right: ParliamentCommittee) => left.name.localeCompare(right.name, 'ro') || left.committeeKey.localeCompare(right.committeeKey)

/** What a variant draws: the rows that pass the filters, A to Z, whole and per chamber. */
export type CommitteesView = {
  readonly chambers: readonly ChamberId[]
  readonly byChamber: Readonly<Record<ChamberId, readonly ParliamentCommittee[]>>
  readonly rows: readonly ParliamentCommittee[]
}

function viewOf(rows: readonly ParliamentCommittee[], chambers: readonly ChamberId[]): CommitteesView {
  const sorted = [...rows].sort(byName)
  return {
    chambers,
    rows: sorted,
    byChamber: {
      camera_deputatilor: sorted.filter((row) => row.chamber === 'camera_deputatilor'),
      senat: sorted.filter((row) => row.chamber === 'senat'),
    },
  }
}

export type TypeGroup = { readonly type: string; readonly rows: readonly ParliamentCommittee[] }

/** Rows by type, the standing committees first; the rows keep their order. */
export function groupByType(rows: readonly ParliamentCommittee[]): readonly TypeGroup[] {
  const groups = new Map<string, ParliamentCommittee[]>()
  for (const row of rows) groups.set(typeOf(row), [...(groups.get(typeOf(row)) ?? []), row])
  const rank = (type: string) => (TYPE_ORDER.includes(type) ? TYPE_ORDER.indexOf(type) : TYPE_ORDER.length)
  return [...groups.entries()].sort((left, right) => rank(left[0]) - rank(right[0])).map(([type, list]) => ({ type, rows: list }))
}

export type CommitteesModel = {
  readonly search: CommitteesSearch
  readonly apply: (patch: SearchPatch) => void
  readonly reads: readonly ChamberRead[]
  /** A wanted read has not answered yet. */
  readonly isLoading: boolean
  /** The chambers whose read failed, among those the filter shows. */
  readonly failed: readonly ChamberRead[]
  /** One legislature: the rows that pass the filters. */
  readonly view: CommitteesView
  /** „Toate legislaturile": the same, one view per legislature, the latest first. */
  readonly legislatures: readonly { readonly legislature: string; readonly view: CommitteesView }[]
  readonly total: number
  /** Rows left out by the type filter because the served data gives them no type. */
  readonly untypedHidden: number
  /** How many committees a filter choice would give, counted from the legislature's rows; none under „Toate legislaturile". */
  readonly countWhere: (test: { readonly chamber?: CommitteeChamberFilter; readonly tip?: CommitteeTypeFilter }) => number | undefined
  readonly hasMore: boolean
  readonly loadMore: () => void
  readonly isLoadingMore: boolean
}

export function useCommitteesModel(): CommitteesModel {
  const search = useCommitteesSearch()
  const apply = useApplySearch()
  const camera = useChamberRead('camera_deputatilor', search)
  const senate = useChamberRead('senat', search)
  const reads = [camera, senate]

  const shown = reads.filter((read) => search.chamber === 'all' || search.chamber === read.chamber)
  const loaded = shown.filter((read) => read.rows !== undefined)
  const inChambers = loaded.flatMap((read) => read.rows ?? [])
  const named = inChambers.filter((row) => matchesCommitteeQuery(row.name, search.q))
  const passing = named.filter((row) => search.tip === 'all' || row.committeeType === search.tip)
  const chambers = loaded.map((read) => read.chamber)

  const years = [...new Set(passing.map((row) => row.legislature ?? ''))].sort((left, right) => right.localeCompare(left))
  const everyRead = reads.every((read) => read.rows !== undefined)
  const everyRow = reads.flatMap((read) => read.rows ?? [])

  return {
    search,
    apply,
    reads,
    isLoading: shown.some((read) => read.isLoading),
    failed: shown.filter((read) => read.isError && read.rows === undefined),
    view: viewOf(passing, chambers),
    legislatures: years.map((legislature) => ({
      legislature,
      view: viewOf(
        passing.filter((row) => (row.legislature ?? '') === legislature),
        chambers,
      ),
    })),
    total: passing.length,
    untypedHidden: search.tip === 'all' ? 0 : named.filter((row) => row.committeeType === undefined).length,
    // One legislature only: its rows are one page per chamber, both in hand. Under „Toate legislaturile" a count would
    // be a figure taken from walking the whole directory, so a choice there carries none.
    countWhere: ({ chamber = search.chamber, tip = search.tip }) =>
      everyRead && search.legislatura !== ALL_LEGISLATURES
        ? everyRow.filter((row) => (chamber === 'all' || row.chamber === chamber) && (tip === 'all' || row.committeeType === tip) && matchesCommitteeQuery(row.name, search.q)).length
        : undefined,
    hasMore: shown.some((read) => read.hasMore),
    loadMore: () => {
      for (const read of shown) if (read.hasMore) read.loadMore()
    },
    isLoadingMore: shown.some((read) => read.isLoadingMore),
  }
}
