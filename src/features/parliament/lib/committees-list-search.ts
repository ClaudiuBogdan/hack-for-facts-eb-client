import {
  COMMITTEE_LEGISLATURE_YEARS,
  DEFAULT_COMMITTEE_LEGISLATURE,
  type CommitteeChamberFilter,
  type CommitteeTypeFilter,
} from './committee-browse-search'

/**
 * The address of the Comisii list (`/parlament/comisii`, design A of 9 Dec 2026): today's four keys and all their
 * values, `chamber`, `legislatura`, `tip`, `q`.
 *
 * Read by the route's `validateSearch`, so it stays light: no data schema, no API code (`-route-tree-weight.test.ts`).
 *
 * Two traps decide its shape:
 * - The root's search schema keeps every raw key (`.passthrough()`) and a child's search is merged over it, so a key
 *   this parser simply left out would survive as typed (`?chamber=camera` reached the Camera read as "camera" and the
 *   page showed the Senate alone). A key the address carries but this list cannot read comes back as `undefined`.
 * - The router reads `legislatura=2020` and `q=1989` as numbers. They are kept as the address gave them (a number
 *   turned into text here would answer the reader with a redirect to `%222020%22`); `resolveCommitteesListSearch`
 *   reads them as text.
 */
export interface CommitteesListSearch {
  readonly chamber?: CommitteeChamberFilter
  /** A legislature's first year (as a number when the address says `legislatura=2020`), or `'all'`. */
  readonly legislatura?: string | number
  readonly tip?: CommitteeTypeFilter
  /** Words of a committee's name; a number when the address says `q=1989`. */
  readonly q?: string | number
}

export const COMMITTEES_ALL_LEGISLATURES = 'all'

/** The legislature the list opens on: the current one. */
export const COMMITTEES_DEFAULT_LEGISLATURE = DEFAULT_COMMITTEE_LEGISLATURE

const CHAMBERS: ReadonlySet<string> = new Set(['all', 'camera_deputatilor', 'senat'])
const LEGISLATURES: ReadonlySet<string> = new Set([COMMITTEES_ALL_LEGISLATURES, ...COMMITTEE_LEGISLATURE_YEARS])
const TYPES: ReadonlySet<string> = new Set(['all', 'permanent', 'special', 'joint'])

export const COMMITTEES_LIST_KEYS = ['chamber', 'legislatura', 'tip', 'q'] as const

function readKey(key: (typeof COMMITTEES_LIST_KEYS)[number], value: unknown): string | number | undefined {
  switch (key) {
    case 'chamber':
      return typeof value === 'string' && CHAMBERS.has(value) ? value : undefined
    case 'tip':
      return typeof value === 'string' && TYPES.has(value) ? value : undefined
    case 'legislatura':
      if (typeof value === 'string') return LEGISLATURES.has(value) ? value : undefined
      return typeof value === 'number' && Number.isSafeInteger(value) && LEGISLATURES.has(String(value)) ? value : undefined
    case 'q':
      if (typeof value === 'string') return value.trim() || undefined
      return typeof value === 'number' && Number.isSafeInteger(value) ? value : undefined
  }
}

/** Tolerant: a value the list cannot read is dropped (`undefined`), never an error (an error is a 500 on the server). */
export function parseCommitteesListSearch(search: Readonly<Record<string, unknown>>): CommitteesListSearch {
  const out: Record<string, string | number | undefined> = {}
  for (const key of COMMITTEES_LIST_KEYS) {
    if (key in search) out[key] = readKey(key, search[key])
  }
  return out as CommitteesListSearch
}

export type ResolvedCommitteesListSearch = {
  readonly chamber: CommitteeChamberFilter
  /** A year as text, or `'all'`. */
  readonly legislatura: string
  readonly tip: CommitteeTypeFilter
  readonly q: string | undefined
}

/** The list's filters with their defaults: both chambers, the current legislature, every type, no search. */
export function resolveCommitteesListSearch(search: CommitteesListSearch): ResolvedCommitteesListSearch {
  const legislatura = search.legislatura === undefined ? undefined : String(search.legislatura)
  const q = search.q === undefined ? undefined : String(search.q).trim()
  return {
    chamber: search.chamber ?? 'all',
    legislatura: legislatura !== undefined && LEGISLATURES.has(legislatura) ? legislatura : COMMITTEES_DEFAULT_LEGISLATURE,
    tip: search.tip ?? 'all',
    q: q || undefined,
  }
}

/** Keys the list writes as numbers, so a picked legislature reads `legislatura=2020` in the address. */
export const COMMITTEES_NUMBER_KEYS: readonly string[] = ['legislatura']

/**
 * A change of the list's keys as the address should hold it: a default is left out, so the default view keeps a bare
 * address (page one is indexed only bare).
 */
export function committeesAddressPatch(patch: Partial<ResolvedCommitteesListSearch>): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {}
  if ('chamber' in patch) out.chamber = patch.chamber === 'all' ? undefined : patch.chamber
  if ('legislatura' in patch) out.legislatura = patch.legislatura === COMMITTEES_DEFAULT_LEGISLATURE ? undefined : patch.legislatura
  if ('tip' in patch) out.tip = patch.tip === 'all' ? undefined : patch.tip
  if ('q' in patch) out.q = patch.q?.trim() ? patch.q.trim() : undefined
  return out
}
