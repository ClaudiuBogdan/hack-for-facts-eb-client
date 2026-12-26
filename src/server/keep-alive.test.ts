import { once } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { expect, it } from 'vitest'
import plugin from './keep-alive'

it('keeps an unused connection longer than the hour of the proxies in front, from the first request on (ERR-004)', async () => {
  await plugin({} as Parameters<typeof plugin>[0])
  const server = createServer((_request, response) => response.end('ok'))
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    // The limit an answered request's connection gets is read when its response ends: the first request's too.
    await (await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`)).text()
    expect(server.keepAliveTimeout).toBeGreaterThan(60 * 60 * 1000)
  } finally {
    server.closeAllConnections()
    server.close()
  }
})
