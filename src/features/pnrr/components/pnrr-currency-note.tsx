import { Trans } from '@lingui/react/macro'
import { formatNumber } from '@/lib/utils'
import { PNRR_ESTIMATED_RON_PER_UNIT } from '../lib/formatting'
import { usePnrrCurrency } from '../lib/usePnrrCurrency'

export function PnrrCurrencyNote() {
  const currency = usePnrrCurrency()
  const euro = formatNumber(PNRR_ESTIMATED_RON_PER_UNIT.EUR)
  const dollar = formatNumber(PNRR_ESTIMATED_RON_PER_UNIT.USD)

  if (currency === 'EUR') {
    return <Trans>MIPE reports national totals in EUR. Project amounts are converted at an estimated rate of {euro} RON per EUR.</Trans>
  }
  if (currency === 'RON') {
    return <Trans>MIPE reports project amounts in RON. National totals are converted at an estimated rate of {euro} RON per EUR.</Trans>
  }
  return <Trans>USD amounts are estimates using fixed rates of {euro} RON per EUR and {dollar} RON per USD.</Trans>
}
