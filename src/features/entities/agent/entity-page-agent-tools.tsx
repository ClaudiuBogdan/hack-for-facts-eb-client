import { useLingui } from '@lingui/react'
import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import type { EntityPageLoaderPayload } from '@/features/entities/page-core'
import { searchEntitiesLive } from '@/features/entity-search/api/entity-search-api.live'
import type { EntityDetailsData } from '@/lib/api/entities'
import { entityDetailsQueryOptions } from '@/lib/hooks/useEntityDetails'
import { useWebMcpTools } from '@/lib/webmcp/use-webmcp-tools'
import { buildEntityWebMcpTools } from './entity-webmcp-tools'

type EntityPageAgentToolsProps = {
  readonly cui: string
  readonly loaderPayload: Pick<EntityPageLoaderPayload, 'entitySeoSnapshot' | 'ssrEntityDetailsParams' | 'requestSiteUrl'> | undefined
  /** The page's search state, as the route validated it. */
  readonly search: Readonly<Record<string, unknown>>
}

/**
 * The entity page's WebMCP tools, registered while the page is mounted
 * (`useWebMcpTools`: browser only, and only where `document.modelContext`
 * exists). Renders nothing.
 */
export function EntityPageAgentTools({ cui, loaderPayload, search }: EntityPageAgentToolsProps) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const { i18n } = useLingui()
  const siteUrl = loaderPayload?.requestSiteUrl ?? (typeof window === 'undefined' ? '' : window.location.origin)

  useWebMcpTools(
    buildEntityWebMcpTools({
      cui,
      locale: i18n.locale === 'en' ? 'en' : 'ro',
      siteUrl,
      snapshot: loaderPayload?.entitySeoSnapshot ?? null,
      // The details the page shows: the most recent observed entity-details query for this CUI (it follows a
      // currency or year change the loader did not re-run for), the loader's own read as fallback.
      readDetails: () => {
        const shown = queryClient
          .getQueryCache()
          .findAll({ queryKey: ['entityDetails'], type: 'active' })
          .filter((query) => (query.state.data as EntityDetailsData | null | undefined)?.cui === cui)
          .sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt)[0]
        if (shown) return shown.state.data as EntityDetailsData
        // The loader's own read, only while the view is still the one it read for (no loader re-run on a search-only
        // change): after a year or currency change, undefined ("loading"), never the previous view's figures.
        const view = loaderPayload?.entitySeoSnapshot?.filterContext
        const same = (key: string, value: unknown) => search[key] === undefined || String(search[key]) === String(value)
        const loaderView = view && same('year', view.year) && same('period', view.period) && same('normalization', view.normalization) && same('currency', view.currency)
        return loaderView && loaderPayload?.ssrEntityDetailsParams
          ? queryClient.getQueryData<EntityDetailsData | null>(entityDetailsQueryOptions(loaderPayload.ssrEntityDetailsParams).queryKey)
          : undefined
      },
      // The identity the header shows on other tabs (the INS view's population): the newest active read for this CUI.
      readIdentity: () =>
        queryClient
          .getQueryCache()
          .findAll({ queryKey: ['entityIdentity', cui], type: 'active' })
          .filter((query) => query.state.data !== undefined && query.state.data !== null)
          .sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt)[0]?.state.data as Pick<EntityDetailsData, 'uat' | 'annualPopulation'> | undefined,
      search,
      // Every key returned: the route's search replaces, it does not merge (router-search-merge trap).
      navigate: async (target) => {
        await router.navigate({ to: '/entities/$cui', params: { cui: target.cui }, search: () => ({ ...target.search }) as never })
        return router.state.location.href
      },
      searchEntities: (input, signal) => searchEntitiesLive({ q: input.q, limit: input.limit }, signal),
    }),
  )
  return null
}
