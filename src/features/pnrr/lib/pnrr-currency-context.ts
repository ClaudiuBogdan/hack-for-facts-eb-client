import { createContext } from 'react'
import type { PnrrCurrencyChoice } from './formatting'

export const PnrrCurrencyContext = createContext<PnrrCurrencyChoice>({ currency: 'EUR', rates: null })
