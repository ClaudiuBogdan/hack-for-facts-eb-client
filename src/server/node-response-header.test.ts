import { createServer, request as httpRequest, ServerResponse, type IncomingHttpHeaders } from 'node:http'
import type { AddressInfo } from 'node:net'
import { describe, expect, it } from 'vitest'
import { headerOnNodeResponses } from './node-response-header'

const serve = async (handle: (res: ServerResponse) => void) => {
  const server = createServer((_req, res) => handle(res))
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  return { server, port: (server.address() as AddressInfo).port }
}

const get = (port: number, headers: Record<string, string> = {}) =>
  new Promise<{ status: number; headers: IncomingHttpHeaders; raw: string[] }>((resolve, reject) => {
    const req = httpRequest({ host: '127.0.0.1', port, path: '/', headers }, (res) => {
      res.resume()
      res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, raw: res.rawHeaders }))
    })
    req.on('error', reject)
    req.end()
  })

const count = (raw: string[], name: string) => raw.filter((value, index) => index % 2 === 0 && value.toLowerCase() === name).length

describe('headerOnNodeResponses', () => {
  it('puts the header once on every response Node writes, its own and the adapter\'s', async () => {
    const uninstall = headerOnNodeResponses(ServerResponse.prototype as never, 'tdm-reservation', '1')
    try {
      const cases: ((res: ServerResponse) => void)[] = [
        (res) => { res.statusCode = 404; res.end() },
        (res) => { res.writeHead(200, 'OK', ['Content-Type', 'text/plain']); res.end('x') },
        (res) => { res.writeHead(200, [['Content-Type', 'text/plain']] as never); res.end('x') },
        (res) => { res.writeHead(301, { Location: '/elsewhere' }); res.end() },
        // Set already by the app: kept, not doubled.
        (res) => { res.writeHead(200, ['TDM-Reservation', '1']); res.end('x') },
        // Frozen headers, which the wrapper must not write into.
        (res) => { res.writeHead(200, Object.freeze({ 'Content-Type': 'text/plain' })); res.end('x') },
      ]
      for (const handle of cases) {
        const { server, port } = await serve(handle)
        const answer = await get(port)
        server.close()
        expect(answer.headers['tdm-reservation']).toBe('1')
        expect(count(answer.raw, 'tdm-reservation')).toBe(1)
      }
      // Node's own answer to an Expect it cannot meet.
      const { server, port } = await serve((res) => res.end('x'))
      const expectation = await get(port, { Expect: 'something-else' })
      server.close()
      expect(expectation.status).toBe(417)
      expect(expectation.headers['tdm-reservation']).toBe('1')
    } finally {
      uninstall()
    }
    const { server, port } = await serve((res) => res.end('x'))
    const after = await get(port)
    server.close()
    expect(after.headers['tdm-reservation']).toBeUndefined()
  })

  it('stacks: two headers installed one over the other both reach every response', async () => {
    const first = headerOnNodeResponses(ServerResponse.prototype as never, 'x-robots-tag', 'noindex, nofollow')
    const second = headerOnNodeResponses(ServerResponse.prototype as never, 'tdm-reservation', '1')
    try {
      const { server, port } = await serve((res) => { res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('x') })
      const answer = await get(port)
      server.close()
      expect(answer.headers['x-robots-tag']).toBe('noindex, nofollow')
      expect(answer.headers['tdm-reservation']).toBe('1')
    } finally {
      second()
      first()
    }
  })
})
