import {
  DEFAULT_EXPENSE_EXCLUDE_ECONOMIC_PREFIXES,
  DEFAULT_INCOME_EXCLUDE_FUNCTIONAL_PREFIXES,
} from './analytics-defaults'

/**
 * Transfers between budgets are included by default (BUD-1WE7; owner, 2 Dec 2026).
 * Maps and charts offer an explicit option to exclude them, which sends the
 * exclusion the API already supports: the transfer prefixes for execution
 * (economic 51.01/51.02 on expenses, the four functional codes on income) and
 * `exclude_transfers: true` for commitments.
 *
 * The prefixes the option adds are recorded on the series
 * (`transferExclusionAdded`), apart from the filter the API receives, so turning
 * the option off removes only what it added and keeps a user's own prefixes.
 * Older saved series that carry the full transfer prefix set without that record
 * read as excluded and lose the set when the user chooses to include transfers.
 */
export type TransferExclusionKind = 'execution' | 'commitments'

type PrefixKey = 'economic_prefixes' | 'functional_prefixes'

interface TransferFilterShape {
  readonly account_category?: string
  readonly exclude?: { readonly [key: string]: unknown }
  readonly exclude_transfers?: boolean
  readonly [key: string]: unknown
}

export interface TransferSeriesShape {
  readonly filter: TransferFilterShape
  readonly transferExclusionAdded?: readonly string[]
  readonly [key: string]: unknown
}

const LEGACY_COMMITMENT_PAIR = DEFAULT_EXPENSE_EXCLUDE_ECONOMIC_PREFIXES

const executionSlot = (accountCategory: string | undefined): { key: PrefixKey; prefixes: readonly string[] } =>
  (accountCategory ?? 'ch') === 'vn'
    ? { key: 'functional_prefixes', prefixes: DEFAULT_INCOME_EXCLUDE_FUNCTIONAL_PREFIXES }
    : { key: 'economic_prefixes', prefixes: DEFAULT_EXPENSE_EXCLUDE_ECONOMIC_PREFIXES }

const prefixesOf = (filter: TransferFilterShape, key: PrefixKey): readonly string[] => {
  const value = filter.exclude?.[key]
  return Array.isArray(value) ? (value as string[]) : []
}

const hasAll = (selected: readonly string[], required: readonly string[]) => {
  const set = new Set(selected)
  return required.every((prefix) => set.has(prefix))
}

function withPrefixes<T extends TransferFilterShape>(filter: T, key: PrefixKey, next: readonly string[]): T {
  const exclude: Record<string, unknown> = { ...(filter.exclude ?? {}) }
  if (next.length > 0) exclude[key] = [...next]
  else delete exclude[key]
  const hasValues = Object.values(exclude).some((value) =>
    Array.isArray(value) ? value.length > 0 : value !== undefined,
  )
  const { exclude: _previous, ...rest } = filter
  return (hasValues ? { ...rest, exclude } : rest) as T
}

export function isTransferExclusionOn(filter: TransferFilterShape, kind: TransferExclusionKind): boolean {
  if (kind === 'commitments') {
    return filter.exclude_transfers === true || hasAll(prefixesOf(filter, 'economic_prefixes'), LEGACY_COMMITMENT_PAIR)
  }
  const { key, prefixes } = executionSlot(filter.account_category)
  return hasAll(prefixesOf(filter, key), prefixes)
}

/** Turn the exclusion on or off for one series, keeping the user's own prefixes. */
export function withTransferExclusion<T extends TransferSeriesShape>(
  series: T,
  kind: TransferExclusionKind,
  on: boolean,
): T {
  const { transferExclusionAdded: added = [], ...base } = series
  const filter = series.filter
  if (kind === 'commitments') {
    const { exclude_transfers: _flag, ...rest } = filter
    if (on) return { ...base, filter: { ...rest, exclude_transfers: true } } as unknown as T
    // Including transfers also clears an older saved series' 51.01/51.02 pair.
    const legacy = new Set<string>(LEGACY_COMMITMENT_PAIR)
    const economic = prefixesOf(filter, 'economic_prefixes')
    const next = hasAll(economic, LEGACY_COMMITMENT_PAIR) ? economic.filter((p) => !legacy.has(p)) : economic
    return { ...base, filter: withPrefixes(rest, 'economic_prefixes', next) } as unknown as T
  }
  const { key, prefixes } = executionSlot(filter.account_category)
  const current = prefixesOf(filter, key)
  if (on) {
    const missing = prefixes.filter((prefix) => !current.includes(prefix))
    const record = Array.from(new Set([...added, ...missing]))
    return {
      ...base,
      filter: withPrefixes(filter, key, [...current, ...missing]),
      ...(record.length > 0 ? { transferExclusionAdded: record } : {}),
    } as unknown as T
  }
  // Remove what the option added; an older series without the record loses the full set.
  const remove = new Set<string>(added.length > 0 ? added : prefixes)
  return { ...base, filter: withPrefixes(filter, key, current.filter((prefix) => !remove.has(prefix))) } as unknown as T
}

/** Change an execution series' revenues/expenses category, moving an active exclusion with it. */
export function withAccountCategory<T extends TransferSeriesShape>(series: T, accountCategory: string | undefined): T {
  const active = isTransferExclusionOn(series.filter, 'execution')
  const cleared = active ? withTransferExclusion(series, 'execution', false) : series
  const switched = { ...cleared, filter: { ...cleared.filter, account_category: accountCategory } } as T
  return active ? withTransferExclusion(switched, 'execution', true) : switched
}
