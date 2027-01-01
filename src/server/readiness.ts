import { defineHandler } from 'nitro'

/**
 * `/readyz`: whether this server may take visitors. A server that has just started waits until the API is ready with all
 * it needs. From then on it asks only whether the API answers: a slow or missing database behind it is the same for every
 * server and says nothing about this one, but a server that cannot reach the API says that it is unavailable.
 */
let apiWasReady = false

export default defineHandler(async () => {
  const internalApiUrl = process.env.INTERNAL_API_URL?.trim()
  let ready = false

  if (internalApiUrl) {
    try {
      const url = new URL(internalApiUrl)
      const starting = !apiWasReady
      url.pathname = `${url.pathname.replace(/\/+$/u, '')}/api/v1/${starting ? 'ready' : 'live'}`
      const response = await fetch(url, {
        signal: AbortSignal.timeout(4500),
        redirect: 'error',
      })
      if (response.status === 200 && starting) {
        const report: unknown = await response.json()
        ready = typeof report === 'object' && report !== null &&
          'ready' in report && report.ready === true
        if (ready) apiWasReady = true
      } else {
        await response.body?.cancel()
        ready = response.status === 200
      }
    } catch {
      // Return a generic status when the internal path fails.
    }
  }

  return new Response(ready ? 'ok\n' : 'unavailable\n', {
    status: ready ? 200 : 503,
    headers: { 'cache-control': 'no-store', 'content-type': 'text/plain; charset=utf-8' },
  })
})
