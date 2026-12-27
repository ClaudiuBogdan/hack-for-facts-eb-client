import { createFileRoute, notFound } from '@tanstack/react-router'
import { createPublicPageCacheHeaders } from '@/lib/http-cache'
import {
  CampaignRouteSearchSchema,
  resolveCampaignLocale,
} from '@/features/campaigns/buget/schemas/campaign-route-search-schema'
import { buildCampaignRouteHead } from '@/features/campaigns/buget/seo/campaign-seo'
import type { CampaignRouteSearch } from '@/features/campaigns/buget/types'

export const Route = createFileRoute(
  '/primarie/$cui/buget/provocari/$moduleSlug/',
)({
  ssr: true,
  validateSearch: CampaignRouteSearchSchema,
  // The module definitions (every module's JSON, parsed) load with the
  // loader, not in every page's code.
  loader: async ({ params }) => {
    const { getChallengeModuleBySlug } = await import('@/features/challenges/utils/modules')
    const module = getChallengeModuleBySlug(params.moduleSlug)
    if (!module) {
      throw notFound()
    }
    // For the head alone: the module's own words.
    return { lesson: { title: module.title, description: module.description } }
  },
  headers: () =>
    createPublicPageCacheHeaders({
      browserMaxAgeSeconds: 0,
      sharedMaxAgeSeconds: 600,
      staleWhileRevalidateSeconds: 3600,
    }),
  head: ({ match, loaderData }) => {
    const locale = resolveCampaignLocale(match.search as CampaignRouteSearch)
    return buildCampaignRouteHead({
      pageKind: 'challenges',
      siteUrl: match.context.siteUrl,
      locale,
      entityCui: match.params.cui,
      moduleSlug: match.params.moduleSlug,
      lesson: loaderData?.lesson,
    })
  },
})
