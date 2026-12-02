/**
 * The text-and-data-mining reservation on the production build (owner, 1 Dec 2026,
 * docs/seo-agent-readiness/tdm-reservation.md): `tdm-reservation: 1` on every response the server writes, `public/`
 * files included (they never reach server.ts), and the site-wide /.well-known/tdmrep.json, served as JSON.
 * Every address here answers without an API read.
 */
import { test, expect } from '../utils/ssr-api/test'

test.describe('TDM reservation (TDMRep)', () => {
  const responses = [
    { name: 'a public text file', path: '/robots.txt', status: 200 },
    { name: 'the agent guide', path: '/llms.txt', status: 200 },
    { name: 'the sitemap', path: '/sitemap.xml', status: 200 },
    { name: 'the reservation file itself', path: '/.well-known/tdmrep.json', status: 200 },
    { name: 'a server-rendered 404', path: '/companies/1234567890123', status: 404 },
    { name: 'a redirect', path: '/companies/RO160796', status: 301 },
  ]

  for (const { name, path, status } of responses) {
    test(`${name} (${path}) carries tdm-reservation: 1`, async ({ request }) => {
      const response = await request.get(path, { maxRedirects: 0 })
      expect(response.status()).toBe(status)
      expect(response.headers()['tdm-reservation']).toBe('1')
    })
  }

  test('/.well-known/tdmrep.json reserves the whole site', async ({ request }) => {
    const response = await request.get('/.well-known/tdmrep.json')
    expect(response.headers()['content-type']).toMatch(/^application\/json/u)
    expect(await response.json()).toEqual([{ location: '/*', 'tdm-reservation': 1 }])
  })
})
