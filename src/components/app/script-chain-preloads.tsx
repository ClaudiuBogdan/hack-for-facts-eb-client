import { ScriptOnce, useRouter } from '@tanstack/react-router'
import scriptChain from 'virtual:script-chain'
import { browserLocaleFor, getCatalogNamesForPathname } from '@/lib/i18n'
import { scriptChainPreloads, scriptChainPreloadScript } from './script-chain'

/**
 * The script chain's preloads (`script-chain.ts`), for the end of the body: one inline script that the server
 * writes and that removes itself once it has run, so the browser's render has nothing to match in its place.
 * Its language and catalogues are those the browser activates for this address (`client.tsx`).
 */
export function ScriptChainPreloads() {
  const router = useRouter()
  if (!router.isServer) return null
  const { location, matches } = router.state
  const script = scriptChainPreloadScript({
    hrefs: scriptChainPreloads({
      chain: scriptChain,
      locale: browserLocaleFor(location),
      catalogNames: getCatalogNamesForPathname(location.pathname),
      routeIds: matches.map((match) => match.routeId),
    }),
  })
  return script ? <ScriptOnce>{script}</ScriptOnce> : null
}
