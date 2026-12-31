import { useMemo, type ReactNode } from 'react'
import { PnrrCurrencyContext } from './pnrr-currency-context'
import type { Currency } from '@/schemas/charts'
import type { PnrrExchangeRates } from '@/schemas/pnrr-live'

export function PnrrCurrencyProvider({
  children,
  currency = 'EUR',
  rates,
}: {
  readonly children: ReactNode
  readonly currency?: Currency
  readonly rates: PnrrExchangeRates | null
}) {
  const choice = useMemo(() => ({ currency, rates }), [currency, rates])
  return <PnrrCurrencyContext value={choice}>{children}</PnrrCurrencyContext>
}
