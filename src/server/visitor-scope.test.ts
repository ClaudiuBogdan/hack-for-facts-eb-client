import { afterEach, describe, expect, it, vi } from 'vitest'
import { prepareApiRequest } from '@/lib/api/request-credentials'
import { fetchPublicApi, withSsrVisitor } from '@/lib/api/ssr-visitor'
import { withVisitorScope } from './visitor-scope'

const origin = 'http://hack-for-facts-eb-server.transparenta-eu-prod.svc.cluster.local'
const url = origin + '/api/v1/graphql'
const request = (address?: string) => new Request('https://transparenta.eu/', {
  headers: {
    ...(address && { 'cf-connecting-ip': address }),
    'x-forwarded-for': '192.0.2.55',
    'x-real-ip': '192.0.2.54',
    cookie: 'session=fixture',
  },
})

afterEach(() => vi.unstubAllGlobals())

describe('server request attribution', () => {
  it('isolates concurrent renders, removes cookies and forbids following redirects', async () => {
    vi.stubGlobal('window', undefined)
    const addresses = ['192.0.2.1', '2001:db8::1']
    await Promise.all(addresses.map((address) => withVisitorScope(request(address), async () => {
      await Promise.resolve()
      const { init } = prepareApiRequest(url, { headers: { cookie: 'test', 'cf-connecting-ip': '192.0.2.99' } })
      expect(init.redirect).toBe('error')
      expect([...new Headers(init.headers)]).toEqual([['cf-connecting-ip', address]])
    })))
    expect(new Headers(withSsrVisitor(url, {}).headers).has('cf-connecting-ip')).toBe(false)
  })

  it.each([undefined, 'junk', '192.0.2.4, 192.0.2.5', 'fe80::1%eth0'])('rejects ambiguous addresses (%s)', (address) => {
    withVisitorScope(request(address), () => {
      const init = withSsrVisitor(url, { headers: { 'cf-connecting-ip': '192.0.2.7', 'x-forwarded-for': '192.0.2.7' } })
      expect([...new Headers(init.headers)]).toEqual([])
    })
  })

  it('limits forwarding to the fixed private origin, including public REST calls', async () => {
    const calls: RequestInit[] = []
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) => {
      calls.push(init)
      return Promise.resolve(new Response('ok'))
    })
    await withVisitorScope(request('192.0.2.1'), async () => {
      await fetchPublicApi(origin + '/api/v1/sitemap', { redirect: 'manual' })
      await fetchPublicApi('https://api.transparenta.eu/api/v1/graphql', {})
      await fetchPublicApi(origin + '.example.com/api/v1/graphql', {})
      await fetchPublicApi(origin + '@example.com/api/v1/graphql', {})
    })
    expect(calls[0]?.redirect).toBe('manual')
    expect(calls.map((init) => new Headers(init.headers).get('cf-connecting-ip'))).toEqual(['192.0.2.1', null, null, null])
  })
})
