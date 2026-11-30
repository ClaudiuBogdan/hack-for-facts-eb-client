import { hubNumberLocale } from '@/features/private-companies/lib/hub-format'

/**
 * A day with its year, as a page says the contract awards' floor: „1 ianuarie 2021" (the API's `window.floor` or
 * `meta.caAwardDayFrom`). On its own, with no other import: the analytics page's start-up graph reads it
 * (`src/routes/-route-tree-weight.test.ts`), and `contract-award-text.ts` reaches the direct-purchase model.
 */
export function floorDayText(day: string): string {
  return new Intl.DateTimeFormat(hubNumberLocale(), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${day.slice(0, 10)}T00:00:00Z`))
}
