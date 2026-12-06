import { AsyncLocalStorage } from 'node:async_hooks'
import { isIP } from 'node:net'
import { installSsrVisitor } from '@/lib/api/ssr-visitor'

const apiOrigin = 'http://hack-for-facts-eb-server.transparenta-eu-prod.svc.cluster.local'
const visitor = new AsyncLocalStorage<string | null>()

// Only the private production API may receive a visitor address. A public
// fallback, another host or a redirect must never receive it.
installSsrVisitor((url) => {
  if (!url.startsWith(apiOrigin + '/') || new URL(url).origin !== apiOrigin) return undefined
  return visitor.getStore() ?? null
})

export function withVisitorScope<T>(request: Request, render: () => T): T {
  const address = request.headers.get('cf-connecting-ip')
  const valid = address && !address.includes('%') && isIP(address) !== 0
  return visitor.run(valid ? address : null, render)
}
