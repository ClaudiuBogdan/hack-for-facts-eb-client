import { AsyncLocalStorage } from 'node:async_hooks'
import { renderRequestId } from './ssr-request-id'
import { isIP } from 'node:net'
import { installSsrVisitor } from '@/lib/api/ssr-visitor'

const apiOrigin = 'http://hack-for-facts-eb-server.transparenta-eu-prod.svc.cluster.local'
const visitor = new AsyncLocalStorage<{ address: string | null; id: string | undefined }>()

/**
 * Runs what outlives the request that starts it, such as a timer, as if it were started when this module was read:
 * before any request entered a scope of the site, so without a visitor's address or anything else such a scope holds.
 */
export const outsideRequests = AsyncLocalStorage.snapshot()

// Only the private production API may receive a visitor address. A public
// fallback, another host or a redirect must never receive it.
installSsrVisitor((url) => {
  if (!url.startsWith(apiOrigin + '/') || new URL(url).origin !== apiOrigin) return undefined
  const scope = visitor.getStore()
  return { address: scope?.address ?? null, id: url === apiOrigin + '/api/v1/graphql' ? scope?.id : undefined }
})

export function withVisitorScope<T>(request: Request, render: () => T): T {
  const address = request.headers.get('cf-connecting-ip')
  const valid = address && !address.includes('%') && isIP(address) !== 0
  const id = process.env.TRANSPARENTA_API_ACCESS_LOG === 'production' ? renderRequestId(request) : undefined
  return visitor.run({ address: valid ? address : null, id }, render)
}
