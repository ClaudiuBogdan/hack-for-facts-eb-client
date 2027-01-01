import { t } from '@lingui/core/macro'
import { formatCurrency } from '@/lib/utils'

/** Parse a RON decimal string ('1171228.00') to a number, or null. */
export function parseRon(valueRon: string | null | undefined): number | null {
  if (valueRon === null || valueRon === undefined) return null
  const n = Number(valueRon)
  return Number.isFinite(n) ? n : null
}

/** Format a RON decimal string. Returns `indisponibil` when null/unparseable. */
export function formatRon(
  valueRon: string | null | undefined,
  notation: 'standard' | 'compact' = 'standard',
): string {
  const n = parseRon(valueRon)
  if (n === null) return t`indisponibil`
  return formatCurrency(n, notation, 'RON')
}
