import { defineHandler } from 'nitro'

export default defineHandler(async () => {
  const internalApiUrl = process.env.INTERNAL_API_URL?.trim()
  let ready = false

  if (internalApiUrl) {
    try {
      const url = new URL(internalApiUrl)
      url.pathname = `${url.pathname.replace(/\/+$/u, '')}/api/v1/ready`
      const response = await fetch(url, {
        signal: AbortSignal.timeout(4500),
        redirect: 'error',
      })
      if (response.status === 200) {
        const report: unknown = await response.json()
        ready = typeof report === 'object' && report !== null &&
          'ready' in report && report.ready === true
      } else {
        await response.body?.cancel()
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
