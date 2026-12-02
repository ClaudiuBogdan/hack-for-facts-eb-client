import { webcrypto } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { canReadLaterPagesNow } from '@/components/auth/use-paging-gate'
import { graphqlRequest } from '@/lib/api/graphql'
import server from './server'

const config = vi.hoisted(() => ({
  api: 'https://api.example.test',
  clerk: 'clerk.example.test',
}))
vi.mock('@/config/env', () => ({
  env: { VITE_CLERK_PUBLISHABLE_KEY: 'pk_test_' + Buffer.from(config.clerk + '$').toString('base64') },
  getApiBaseUrl: () => config.api,
}))
vi.mock('@/lib/i18n-server-catalogs', () => ({ installServerCatalogs: () => undefined }))
vi.mock('@/lib/i18n-request-scope', () => ({
  installRequestScopedI18n: () => undefined,
  runWithRequestI18n: <T,>(read: () => T) => read(),
}))
// Exercise the real document entry, paging gate and GraphQL client. This loader's response
// exposes exactly what the document would receive from its API read.
vi.mock('@tanstack/react-start/server', () => ({
  createStartHandler: () => async (request: Request) => {
    const url = new URL(request.url)
    const page = canReadLaterPagesNow() ? Number(url.searchParams.get('page')) : 1
    const data = await graphqlRequest<{ list: { label: string } }>('query PublicList($page: Int!) { list(page: $page) { label } }', { page })
    return Response.json({ path: url.pathname + url.search, list: data.list })
  },
  defaultStreamHandler: vi.fn(),
}))

describe('public document rendering', () => {
  it('keeps the deep link and reads only public page one when the incoming request has credentials', async () => {
    vi.stubGlobal('window', undefined)
    vi.stubGlobal('crypto', webcrypto)
    const upstream = vi.fn(async (url: string | URL, init: RequestInit) => {
      if (String(url).endsWith('/auth/session')) return new Response(null, { status: 204 })
      const headers = new Headers(init.headers)
      const { variables } = JSON.parse(String(init.body))
      const label = headers.has('cookie') || headers.has('authorization') ? 'private' : 'public'
      return Response.json({ data: { list: { label: label + ' page ' + variables.page } } })
    })
    vi.stubGlobal('fetch', upstream)

    const now = Math.floor(Date.now() / 1000)
    const claims = { iss: 'https://' + config.clerk, sub: 'user_alice', sid: 'sess_alice', iat: now - 5, exp: now + 300 }
    const session = 'header.' + Buffer.from(JSON.stringify(claims)).toString('base64url') + '.signature'
    const path = '/entity-analytics?page=4&filter=one%2Btwo'
    const request = new Request('https://web.example.test' + path, {
      headers: { cookie: '__session=' + session, authorization: 'Bearer alice' },
    })
    const response = await server.fetch(request)
    expect(await response.json()).toEqual({ path, list: { label: 'public page 1' } })
    expect(response.headers.has('location')).toBe(false)
    expect(upstream.mock.calls.map(([url]) => String(url))).toEqual([config.api + '/graphql'])
  })
})
