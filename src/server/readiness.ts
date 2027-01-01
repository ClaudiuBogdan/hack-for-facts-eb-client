import { defineHandler } from 'nitro'
import { serverFetch } from 'nitro/app'

/**
 * `/readyz`: whether this server may take visitors. A server that has just started waits until the API is ready with all
 * it needs. From then on it asks only whether the API answers: a slow or missing database behind it is the same for every
 * server and says nothing about this one, but a server that cannot reach the API says that it is unavailable.
 * That later question must get its 200 before the first "ready" too, in the same check: where something refuses it, a new
 * server never takes visitors, instead of taking them and leaving them again.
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

async function askApi(internalApiUrl: string, question: 'ready' | 'live'): Promise<Response> {
  const url = new URL(internalApiUrl)
  url.pathname = `${url.pathname.replace(/\/+$/u, '')}/api/v1/${question}`
  return fetch(url, { signal: AbortSignal.timeout(4500), redirect: 'error' })
}

async function isApiReady(internalApiUrl: string): Promise<boolean> {
  const response = await askApi(internalApiUrl, 'ready')
  if (response.status !== 200) {
    await response.body?.cancel()
    return false
  }
  const report: unknown = await response.json()
  return typeof report === 'object' && report !== null && 'ready' in report && report.ready === true
}

async function isApiAlive(internalApiUrl: string): Promise<boolean> {
  const response = await askApi(internalApiUrl, 'live')
  await response.body?.cancel()
  return response.status === 200
}

async function apiAnswers(internalApiUrl: string): Promise<boolean> {
  try {
    const [ready, alive] = await Promise.all([apiWasReady || isApiReady(internalApiUrl), isApiAlive(internalApiUrl)])
    if (ready && alive) apiWasReady = true
    return ready && alive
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
