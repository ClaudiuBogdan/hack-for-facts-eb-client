import { z } from 'zod'
import { lazySchema } from '@/lib/route-contract'
import type { CampaignLocale, CampaignRouteSearch } from '../types'

/**
 * The campaign routes' search params, built the first time a campaign route is matched (docs/route-contracts.md).
 * A value the page can't read is dropped, never thrown (`.catch`): a failed search fails the whole page with a 500,
 * and `?section=` or `?lang=de` is easy to type.
 */
export const CampaignRouteSearchSchema = lazySchema(() =>
  z.object({
    lang: z.enum(['ro', 'en']).optional().catch(undefined),
    redirectUri: z.string().trim().min(1).optional().catch(undefined),
    section: z.string().trim().min(1).optional().catch(undefined),
    view: z.enum(['section', 'article']).optional().catch(undefined),
  }),
)

export function resolveCampaignLocale(search: CampaignRouteSearch | undefined): CampaignLocale {
  return search?.lang === 'en' ? 'en' : 'ro'
}
