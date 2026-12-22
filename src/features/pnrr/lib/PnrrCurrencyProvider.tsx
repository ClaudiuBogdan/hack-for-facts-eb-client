import type { ReactNode } from 'react'
import { PnrrCurrencyContext } from './pnrr-currency-context'
import type { Currency } from '@/schemas/charts'

export function PnrrCurrencyProvider({
  children,
  currency = 'EUR',
}: {
  readonly children: ReactNode
  readonly currency?: Currency
}) {
  return <PnrrCurrencyContext value={currency}>{children}</PnrrCurrencyContext>
}
