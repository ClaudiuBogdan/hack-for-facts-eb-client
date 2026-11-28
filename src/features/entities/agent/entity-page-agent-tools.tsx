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
      readDetails: () =>
        loaderPayload?.ssrEntityDetailsParams
          ? queryClient.getQueryData<EntityDetailsData | null>(entityDetailsQueryOptions(loaderPayload.ssrEntityDetailsParams).queryKey)
          : undefined,
      search,
      // Every key returned: the route's search replaces, it does not merge (router-search-merge trap).
      navigate: async (target) => {
        await router.navigate({ to: '/entities/$cui', params: { cui: target.cui }, search: () => ({ ...target.search }) as never })
      },
      searchEntities: (input, signal) => searchEntitiesLive({ q: input.q, limit: input.limit }, signal),
    }),
  )
  return null
}
