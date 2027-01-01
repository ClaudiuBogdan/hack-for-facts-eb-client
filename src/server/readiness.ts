import { defineHandler } from 'nitro'
import { serverFetch } from 'nitro/app'

/**
 * `/readyz`: whether this server may take visitors. A server that has just started waits until the API is ready with all
 * it needs. From then on it asks only whether the API answers: a slow or missing database behind it is the same for every
 * server and says nothing about this one, but a server that cannot reach the API says that it is unavailable.
 *
 * A server that has just started also loads the figures of `/pnrr` first, so that nobody meets that page's 503 while
 * servers are replaced one by one.
 * It waits for them 30 seconds at most, and no longer than their read: a failed one ends the wait at once (when all
 * starts together, the API may be away as well). Each check is answered at once, never held open; once the wait has
 * ended, a server never waits again. New figures that become active later are the page's own matter.
 */
const FIGURES_WAIT_MS = 30_000

/**
 * The site's own request for the figures, made inside this process: they are kept in the memory of the site's bundle,
 * which this handler is not part of (a second copy imported here would load 28 MB for nobody).
 */
const FIGURES_REQUEST = 'http://localhost/api/pnrr/overview'

let figures: { settled: boolean } | null = null
let apiWasReady = false

function figuresSettled(): boolean {
  if (figures) return figures.settled
  const state = { settled: false }
  figures = state
  const startedAt = Date.now()
  const settle = (outcome: 'loaded' | 'failed' | 'time_over') => {
    if (state.settled) return
    state.settled = true
    clearTimeout(limit)
    process.stderr.write(`{"event":"transparenta.start.figures","outcome":"${outcome}","seconds":${((Date.now() - startedAt) / 1000).toFixed(1)}}\n`)
  }
  const limit = setTimeout(() => settle('time_over'), FIGURES_WAIT_MS)
  void (async () => {
    try {
      const response = await serverFetch(FIGURES_REQUEST)
      await response.body?.cancel()
      settle(response.status === 200 ? 'loaded' : 'failed')
    } catch {
      settle('failed')
    }
  })()
  return state.settled
}

async function apiAnswers(internalApiUrl: string): Promise<boolean> {
  try {
    const url = new URL(internalApiUrl)
    const starting = !apiWasReady
    url.pathname = `${url.pathname.replace(/\/+$/u, '')}/api/v1/${starting ? 'ready' : 'live'}`
    const response = await fetch(url, {
      signal: AbortSignal.timeout(4500),
      redirect: 'error',
    })
    if (response.status !== 200 || !starting) {
      await response.body?.cancel()
      return response.status === 200
    }
    const report: unknown = await response.json()
    if (typeof report !== 'object' || report === null || !('ready' in report) || report.ready !== true) return false
    apiWasReady = true
    return true
  } catch {
    // Return a generic status when the internal path fails.
    return false
  }
}

export default defineHandler(async () => {
  const internalApiUrl = process.env.INTERNAL_API_URL?.trim()
  const ready = Boolean(internalApiUrl) && figuresSettled() && (await apiAnswers(internalApiUrl!))

  return new Response(ready ? 'ok\n' : 'unavailable\n', {
    status: ready ? 200 : 503,
    headers: { 'cache-control': 'no-store', 'content-type': 'text/plain; charset=utf-8' },
  })
})
