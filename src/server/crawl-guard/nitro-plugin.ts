import { ServerResponse } from 'node:http'
import { definePlugin } from 'nitro'
import { currentCrawlGuard, guardedFetch, isGuardOn, noindexNodeResponses, rejectionLineOf } from './crawl-guard'

/**
 * Puts the crawl guard in front of the app's fetch handler. The Nitro node
 * server reads `nitroApp.fetch` after plugins have run, so the wrapper sees
 * every request, `public/` files included. With both switches unset nothing
 * is replaced; production sets the UA log alone. See `crawl-guard.ts`.
 */
export default definePlugin((nitroApp) => {
  const guard = currentCrawlGuard()
  if (!isGuardOn(guard)) return
  if (guard.disallowAll) noindexNodeResponses(ServerResponse.prototype as never)
  nitroApp.fetch = guardedFetch(
    guard,
    nitroApp.fetch,
    (line) => {
      process.stdout.write(line + '\n')
    },
    undefined,
    (error, request) => {
      // This build has no Nitro error hook: the error's type and the redacted path go to stderr, never its message or stack.
      process.stderr.write(rejectionLineOf(error, request.url) + '\n')
      nitroApp.captureError?.(error as Error, { tags: ['crawl-guard'] })
    },
  )
})
