import { useRouter } from '@tanstack/react-router'
import { useWebMcpTools } from '@/lib/webmcp/use-webmcp-tools'
import type { PublicInstitutionsState } from '../hooks/use-public-institutions-page'
import { buildPublicInstitutionsWebMcpTools } from './public-institutions-webmcp-tools'

/**
 * `/public-institutions`' WebMCP tools, registered while the page is mounted
 * (`useWebMcpTools`: browser only, after hydration, and only where
 * `document.modelContext` exists). They read the page's own state, so they
 * answer from the rows on screen (bounded: see the tools) and never read
 * anything again. Renders nothing.
 */
export function PublicInstitutionsAgentTools({ page }: { readonly page: PublicInstitutionsState }) {
  const router = useRouter()
  useWebMcpTools(
    buildPublicInstitutionsWebMcpTools({
      locale: page.locale === 'en' ? 'en' : 'ro',
      siteUrl: typeof window === 'undefined' ? '' : window.location.origin,
      readPage: () => page,
      readHref: () => router.state.location.href,
      // As the route's own `change` writes the address (replace, no scroll), awaited for the address it committed.
      navigate: async (update) => {
        await router.navigate({ to: '/public-institutions', search: ((previous: Record<string, unknown>) => update(previous)) as never, replace: true, resetScroll: false })
        return router.state.location.href
      },
    }),
  )
  return null
}
