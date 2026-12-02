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
 */
export type TransferExclusionKind = 'execution' | 'commitments'

interface TransferFilterShape {
  readonly account_category?: string
  readonly exclude?: {
    readonly economic_prefixes?: readonly string[]
    readonly functional_prefixes?: readonly string[]
    readonly [key: string]: unknown
  }
  readonly exclude_transfers?: boolean
  readonly [key: string]: unknown
}

const prefixSlot = (filter: TransferFilterShape) =>
  (filter.account_category ?? 'ch') === 'vn'
    ? ({ key: 'functional_prefixes', prefixes: DEFAULT_INCOME_EXCLUDE_FUNCTIONAL_PREFIXES } as const)
    : ({ key: 'economic_prefixes', prefixes: DEFAULT_EXPENSE_EXCLUDE_ECONOMIC_PREFIXES } as const)

export function isTransferExclusionOn(filter: TransferFilterShape, kind: TransferExclusionKind): boolean {
  if (kind === 'commitments') return filter.exclude_transfers === true
  const { key, prefixes } = prefixSlot(filter)
  const selected = new Set(filter.exclude?.[key] ?? [])
  return prefixes.every((prefix) => selected.has(prefix))
}

export function withTransferExclusion<T extends TransferFilterShape>(
  filter: T,
  kind: TransferExclusionKind,
  on: boolean,
): T {
  if (kind === 'commitments') {
    const { exclude_transfers: _previous, ...rest } = filter
    return (on ? { ...rest, exclude_transfers: true } : rest) as T
  }
  const { key, prefixes } = prefixSlot(filter)
  const current = (filter.exclude?.[key] ?? []) as readonly string[]
  const transfer = new Set<string>(prefixes)
  const next = on
    ? Array.from(new Set([...current, ...prefixes]))
    : current.filter((prefix) => !transfer.has(prefix))
  const exclude: Record<string, unknown> = { ...(filter.exclude ?? {}) }
  if (next.length > 0) exclude[key] = next
  else delete exclude[key]
  const hasValues = Object.values(exclude).some((value) =>
    Array.isArray(value) ? value.length > 0 : value !== undefined,
  )
  const { exclude: _exclude, ...rest } = filter
  return (hasValues ? { ...rest, exclude } : rest) as T
}
