// Both the router and the lazy analysis page read the same defaults. The router
// needs only the key names, never the monthly series and formatting code.
import type { AdvancedState } from './analytics-state'

export const DEFAULTS: AdvancedState = {
  tip: 'cheltuieli',
  dupa: 'categorii',
  perioada: null,
  cumulat: true,
  pas: 'an',
  rand: null,
  buget: null,
  an: null,
  fond: 'stat',
  linie: 'cheltuieli',
  credite: 'bugetare',
  clasificare: 'capitole',
}

/** The address's keys the page reads; any other (`lang`) is the site's. */
export const SEARCH_KEYS = Object.keys(DEFAULTS) as readonly (keyof AdvancedState)[]
