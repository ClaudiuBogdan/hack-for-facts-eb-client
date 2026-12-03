import { useLingui } from '@lingui/react'
import { useWebMcpTools } from '@/lib/webmcp/use-webmcp-tools'
import { buildLegalActTools, type LegalActToolsContext } from './legislation-webmcp-tools'
import { readRenderedProvision } from './rendered-provision'

/**
 * The act page's WebMCP tools (`get_legal_act`, `get_act_provision`), registered while the reading layout is mounted
 * (browser only, where `document.modelContext` exists). The layout hands over what it shows; the provision's words are
 * read from the text it has rendered.
 */
export function useLegalActAgentTools(state: Omit<LegalActToolsContext, 'siteUrl' | 'locale' | 'readRendered'>): void {
  const { i18n } = useLingui()
  useWebMcpTools(
    buildLegalActTools({
      ...state,
      siteUrl: typeof window === 'undefined' ? '' : window.location.origin,
      locale: i18n.locale === 'en' ? 'en' : 'ro',
      readRendered: (path) => readRenderedProvision(path),
    }),
  )
}
