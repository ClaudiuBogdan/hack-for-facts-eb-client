import { useLingui } from '@lingui/react'
import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import type { EntityPageLoaderPayload } from '@/features/entities/page-core'
import { searchEntitiesLive } from '@/features/entity-search/api/entity-search-api.live'
import type { EntityDetailsData } from '@/lib/api/entities'
import { useWebMcpTools } from '@/lib/webmcp/use-webmcp-tools'
import { buildEntityWebMcpTools, readObservedEntityDetails } from './entity-webmcp-tools'

type EntityPageAgentToolsProps = {
  readonly cui: string
  readonly loaderPayload: Pick<EntityPageLoaderPayload, 'entitySeoSnapshot' | 'requestSiteUrl'> | undefined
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
      // ClientOnly registers after hydration. The mounted page observes its current query,
      // including server-seeded data. Never fall back to an inactive query after filters clear.
      readDetails: () => readObservedEntityDetails({ queryClient, cui }),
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
