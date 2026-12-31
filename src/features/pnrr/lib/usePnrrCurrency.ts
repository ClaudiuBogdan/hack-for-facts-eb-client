import { useContext } from 'react'
import { PnrrCurrencyContext } from './pnrr-currency-context'
import type { PnrrCurrencyChoice } from './formatting'

export function usePnrrCurrency(): PnrrCurrencyChoice {
  return useContext(PnrrCurrencyContext)
}
