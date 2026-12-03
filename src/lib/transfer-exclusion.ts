import {
  DEFAULT_EXPENSE_EXCLUDE_ECONOMIC_PREFIXES,
  DEFAULT_INCOME_EXCLUDE_FUNCTIONAL_PREFIXES,
} from './analytics-defaults'

/**
 * Transfers between budgets are included by default (BUD-1WE7; owner, 2 Dec 2026).
 * Maps and charts offer an explicit option to exclude them: a boolean
 * `exclude_transfers` on the series filter. The option never writes the user's
 * exclusion lists; it is applied when a request is built
 * (`effectiveTransferExclusion`). A saved filter that lists 51.01/51.02 itself
 * keeps them as a visible manual exclusion.
 */
export type TransferExclusionKind = 'execution' | 'commitments'

interface TransferFilterShape {
  readonly account_category?: string
  readonly exclude?: object
  readonly exclude_transfers?: boolean
}

export const isTransferExclusionOn = (filter: TransferFilterShape): boolean => filter.exclude_transfers === true

/** The filter with the option set; off removes the flag. */
export function withTransferExclusion<T extends TransferFilterShape>(filter: T, on: boolean): T {
  const { exclude_transfers: _previous, ...rest } = filter
  return (on ? { ...rest, exclude_transfers: true } : rest) as T
}

/** The transfer prefixes for an execution filter's category (expenses: economic, income: functional). */
export function transferPrefixes(accountCategory: string | undefined) {
  return (accountCategory ?? 'ch') === 'vn'
    ? ({ key: 'functional_prefixes', prefixes: DEFAULT_INCOME_EXCLUDE_FUNCTIONAL_PREFIXES } as const)
    : ({ key: 'economic_prefixes', prefixes: DEFAULT_EXPENSE_EXCLUDE_ECONOMIC_PREFIXES } as const)
}

/**
 * The filter a server request carries. Execution: the user's exclusions plus,
 * when the option is on, the category's transfer prefixes, without the flag.
 * Commitments: the API takes `exclude_transfers` itself, sent only when on.
 */
export function effectiveTransferExclusion<T extends TransferFilterShape>(filter: T, kind: TransferExclusionKind): T {
  const on = isTransferExclusionOn(filter)
  const { exclude_transfers: _flag, ...rest } = filter
  if (kind === 'commitments') return (on ? { ...rest, exclude_transfers: true } : rest) as T
  if (!on) return rest as T
  const { key, prefixes } = transferPrefixes(filter.account_category)
  const exclude = { ...((filter.exclude ?? {}) as Record<string, unknown>) }
  const current = Array.isArray(exclude[key]) ? (exclude[key] as string[]) : []
  exclude[key] = Array.from(new Set([...current, ...prefixes]))
  return { ...rest, exclude } as T
}
