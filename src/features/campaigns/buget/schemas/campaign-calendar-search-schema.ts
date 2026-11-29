import { z } from 'zod'
import type { CampaignCalendarRouteSearch } from '../types'
import type { CampaignLocale } from '../types'

/** An unknown `lang` is dropped, never thrown: a failed search fails the whole page with a 500. */
export const CampaignCalendarRouteSearchSchema = z.object({
  lang: z.enum(['ro', 'en']).optional().catch(undefined),
})

export function resolveCampaignCalendarLocale(
  search: CampaignCalendarRouteSearch | undefined,
): CampaignLocale {
  return search?.lang === 'en' ? 'en' : 'ro'
}
