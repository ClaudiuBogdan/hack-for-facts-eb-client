import { afterEach, describe, expect, it, vi } from 'vitest'
import { knownSitemapTypes, releasedTypes, respondChildSitemap, respondSitemapIndex, sharedTtl, sitemapPathOf } from './child-sitemaps'

vi.mock('@/config/env', () => ({ getApiBaseUrl: () => 'http://api.test' }))

const ON = { SITEMAP_DETAIL_TYPES: 'courts,entities,elections,public-enterprise-authorities' }

function api(status: number, body: unknown, headers: Record<string, string> = {}) {
  return vi.fn(
    async (_path: string) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } }),
  )
}

const locsOf = (xml: string) => [...xml.matchAll(/<loc>([^<]*)<\/loc>/gu)].map(([, loc]) => loc)

afterEach(() => {
  vi.restoreAllMocks()
})

describe('knownSitemapTypes', () => {
  it('is the nine step-1 types and companies: a new type needs a new privacy review (G6) and a change here', () => {
    expect([...knownSitemapTypes()]).toEqual([
      'entities',
      'procurement-institutions',
      'public-enterprises',
      'public-enterprise-authorities',
      'courts',
      'ins-datasets',
      'ins-territories',
      'elections',
      'election-places',
      // The owner, 3 Dec 2026: "I want private companies in sitemap and seo optimized"; personal-data's GO.
      'companies',
    ])
  })
})

describe('releasedTypes', () => {
  it('releases the known types SITEMAP_DETAIL_TYPES names, one by one, and none under the crawl guard', () => {
    expect([...releasedTypes({})]).toEqual([])
    expect([...releasedTypes({ SITEMAP_DETAIL_TYPES: 'true' })]).toEqual([])
    expect([...releasedTypes({ SITEMAP_DETAIL_TYPES: ' courts, entities ,' })]).toEqual(['entities', 'courts'])
    expect([...releasedTypes({ SITEMAP_DETAIL_TYPES: 'companies,contests,courts' })]).toEqual(['courts', 'companies'])
    expect([...releasedTypes({ ...ON, ROBOTS_DISALLOW_ALL: 'true' })]).toEqual([])
  })
})

describe('sitemapPathOf', () => {
  it.each([
    ['entities', '4267117', '/entities/4267117'],
    ['procurement-institutions', '4204003', '/procurement/institutions/4204003'],
    ['public-enterprises', '13267213', '/public-enterprises/13267213'],
    ['public-enterprise-authorities', '43507695', '/public-enterprises/authorities/43507695'],
    ['courts', 'JudecatoriaSECTORUL1BUCURESTI', '/justice/courts/JudecatoriaSECTORUL1BUCURESTI'],
    ['ins-datasets', 'POP105A', '/ins/seturi/POP105A'],
    ['ins-territories', '179132', '/ins/teritorii/179132'],
    ['elections', 'ro:referendum:2026:2026-06-14', '/alegeri/ro%3Areferendum%3A2026%3A2026-06-14'],
    ['election-places', '179132', '/alegeri/loc/179132'],
    ['companies', '1590082', '/companies/1590082'],
  ])('%s %s is %s, the page address its own canonical names', (type, key, path) => {
    expect(sitemapPathOf(type, key)).toBe(path)
  })

  it.each([
    ['entities', '04267117'],
    ['entities', '12345678901'],
    ['public-enterprises', '7'],
    ['courts', 'Ju'],
    ['courts', 'Judecatoria12345678901'],
    ['ins-datasets', 'pop105a'],
    ['ins-territories', '1234567'],
    ['elections', 'ro:local:2025:2025-12-07:general_mayor'],
    ['election-places', '0179132'],
    ['contests', 'ro:local:2025'],
  ])('drops %s %s: off its pattern, an 11-digit run, or a type it does not know', (type, key) => {
    expect(sitemapPathOf(type, key)).toBeNull()
  })

  it('drops a key whose address would pass the protocol limit of 2,048 characters', () => {
    expect(sitemapPathOf('elections', `ro:${'a'.repeat(2100)}:2025`)).toBeNull()
  })

  it('lists an authority only when its page renders: a CUI in the portfolio snapshot (PORTFOLIO_AUTHORITY_CUIS)', () => {
    expect(sitemapPathOf('public-enterprise-authorities', '43507695')).toBe('/public-enterprises/authorities/43507695')
    expect(sitemapPathOf('public-enterprise-authorities', '99999999')).toBeNull()
  })
})

describe('sharedTtl', () => {
  it.each([
    ['public, max-age=3600', null, 3600],
    ['public, max-age=120', null, 120],
    ['public, max-age=86400', null, 3600],
    ['public, max-age=60', '55', 5],
    ['public, max-age=60', '90', 0],
    ['public, max-age=0', null, 0],
    ['no-store', null, 0],
    ['private, max-age=600', null, 0],
    [null, null, 0],
  ])('%s at Age %s keeps %i seconds: never longer than the API answer has left, nor than an hour', (cacheControl, age, ttl) => {
    expect(sharedTtl(cacheControl, age)).toBe(ttl)
  })
})

describe('respondSitemapIndex', () => {
  const localSitemaps = ['https://transparenta.eu/sitemap-sections.xml', 'https://transparenta.eu/sitemap-learning-1.xml', 'https://transparenta.eu/sitemap-studii-1.xml']

  it('lists sections, learning and published studies when no API type is released, without asking the API', async () => {
    const fetchApi = api(200, { types: [] })
    const response = await respondSitemapIndex({ env: {}, fetchApi })
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('application/xml; charset=utf-8')
    const xml = await response.text()
    expect(xml).toContain('<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">')
    expect(locsOf(xml)).toEqual(localSitemaps)
    expect(fetchApi).not.toHaveBeenCalled()
  })

  it("lists every part of the API's released, non-empty types, and keeps the API's freshness", async () => {
    const fetchApi = api(
      200,
      {
        types: [
          { type: 'courts', parts: 1, total: 243 },
          { type: 'entities', parts: 2, total: 60000 },
          { type: 'not-a-client-type', parts: 1, total: 3 },
          { type: 'ins-datasets', parts: 1, total: 1927 },
          { type: 'elections', parts: 1, total: 0 },
        ],
      },
      { 'cache-control': 'public, max-age=1800' },
    )
    const response = await respondSitemapIndex({ env: ON, fetchApi })
    expect(fetchApi).toHaveBeenCalledWith('/api/v1/sitemap')
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('public, max-age=1800, must-revalidate')
    expect(locsOf(await response.text())).toEqual([
      ...localSitemaps,
      'https://transparenta.eu/sitemap-courts-1.xml',
      'https://transparenta.eu/sitemap-entities-1.xml',
      'https://transparenta.eu/sitemap-entities-2.xml',
    ])
  })

  it('lists sections, learning and published studies while the API has no sitemap endpoint (404)', async () => {
    const response = await respondSitemapIndex({ env: ON, fetchApi: api(404, { error: 'not found' }) })
    expect(response.status).toBe(200)
    expect(locsOf(await response.text())).toEqual(localSitemaps)
  })

  it.each([
    ['an API 503', () => api(503, { error: 'building' }, { 'retry-after': '120' }), '120'],
    ['an unreachable API', () => vi.fn(async () => Promise.reject(new Error('ECONNREFUSED'))), '300'],
    ['an answer of the wrong shape', () => api(200, { types: [{ type: 'courts', parts: 0, total: 1 }] }), '300'],
    ['parts that cannot hold the total', () => api(200, { types: [{ type: 'courts', parts: 1, total: 50001 }] }), '300'],
    ['a redirect', () => api(302, {}, { location: '/elsewhere' }), '300'],
  ])('answers 503 with Retry-After and no-store on %s, never a partial index', async (_name, makeFetch, retryAfter) => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const response = await respondSitemapIndex({ env: ON, fetchApi: makeFetch() })
    expect(response.status).toBe(503)
    expect(response.headers.get('retry-after')).toBe(retryAfter)
    expect(response.headers.get('cache-control')).toBe('no-store')
  })
})

describe('the API read', () => {
  it('never follows a redirect, and logs a failure by its name only, never its message', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => Promise.reject(new TypeError('fetch failed for http://user:secret@api.test/sitemap')))
    vi.stubGlobal('fetch', fetchMock)
    const response = await respondChildSitemap('courts-1.xml', { env: ON })
    vi.unstubAllGlobals()
    expect(response.status).toBe(503)
    expect(fetchMock).toHaveBeenCalledWith('http://api.test/api/v1/sitemap/courts?part=1', expect.objectContaining({ redirect: 'manual' }))
    expect(error).toHaveBeenCalledWith('[sitemap] list read failed', { type: 'courts', part: 1, error: 'TypeError' })
    expect(JSON.stringify(error.mock.calls)).not.toContain('secret')
  })
})

describe('respondChildSitemap', () => {
  it.each(['entities-0.xml', 'entities-1.txt', 'Entities-1.xml', 'contests-1.xml', 'sections.xml', 'entities-1.xml.gz', '..%2Fentities-1.xml'])(
    '%s is no child sitemap: 404 without asking the API',
    async (file) => {
      const fetchApi = api(200, {})
      const response = await respondChildSitemap(file, { env: ON, fetchApi })
      expect(response.status).toBe(404)
      expect(response.headers.get('cache-control')).toBe('no-store')
      expect(fetchApi).not.toHaveBeenCalled()
    },
  )

  it.each([
    ['no type is released', {}],
    ['another type is released', { SITEMAP_DETAIL_TYPES: 'courts' }],
  ])('answers 404 when %s', async (_name, env) => {
    const fetchApi = api(200, {})
    const response = await respondChildSitemap('entities-1.xml', { env, fetchApi })
    expect(response.status).toBe(404)
    expect(fetchApi).not.toHaveBeenCalled()
  })

  it("writes the part's pages, drops keys that fail their guard, and keeps the API's freshness", async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const fetchApi = api(
      200,
      { type: 'courts', part: 1, parts: 1, total: 3, keys: ['TribunalulTIMIS', 'Judecatoria12345678901', 'JudecatoriaTIMISOARA'] },
      { 'cache-control': 'public, max-age=600' },
    )
    const response = await respondChildSitemap('courts-1.xml', { env: ON, fetchApi })
    expect(fetchApi).toHaveBeenCalledWith('/api/v1/sitemap/courts?part=1')
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('public, max-age=600, must-revalidate')
    const xml = await response.text()
    expect(xml).toMatch(/^<\?xml version="1\.0" encoding="UTF-8"\?>\n<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/u)
    expect(locsOf(xml)).toEqual(['https://transparenta.eu/justice/courts/TribunalulTIMIS', 'https://transparenta.eu/justice/courts/JudecatoriaTIMISOARA'])
    expect(xml).not.toContain('lastmod')
    expect(warn).toHaveBeenCalledWith('[sitemap] keys dropped by the guard', { type: 'courts', part: 1, dropped: 1 })
    expect(JSON.stringify(warn.mock.calls)).not.toContain('Judecatoria12345678901')
  })

  it('leaves out an authority whose page would not render, without counting it as a guard drop', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const fetchApi = api(200, { type: 'public-enterprise-authorities', part: 1, parts: 1, total: 2, keys: ['43507695', '99999999'] })
    const response = await respondChildSitemap('public-enterprise-authorities-1.xml', { env: ON, fetchApi })
    expect(locsOf(await response.text())).toEqual(['https://transparenta.eu/public-enterprises/authorities/43507695'])
    expect(warn).not.toHaveBeenCalled()
  })

  it('encodes election keys once, as the pages name themselves', async () => {
    const fetchApi = api(200, { type: 'elections', part: 1, parts: 1, total: 1, keys: ['ro:local:2025:2025-12-07'] }, { 'cache-control': 'public, max-age=3600' })
    const response = await respondChildSitemap('elections-1.xml', { env: ON, fetchApi })
    expect(locsOf(await response.text())).toEqual(['https://transparenta.eu/alegeri/ro%3Alocal%3A2025%3A2025-12-07'])
  })

  it('serves a verified empty list as an empty urlset', async () => {
    const response = await respondChildSitemap('elections-1.xml', { env: ON, fetchApi: api(200, { type: 'elections', part: 1, parts: 1, total: 0, keys: [] }) })
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(locsOf(await response.text())).toEqual([])
  })

  it('passes on the API 404 of a part out of range', async () => {
    const response = await respondChildSitemap('entities-9.xml', { env: ON, fetchApi: api(404, { error: 'not found' }) })
    expect(response.status).toBe(404)
    expect(response.headers.get('cache-control')).toBe('no-store')
  })

  it.each([
    ['an API 503', () => api(503, { error: 'building' }, { 'retry-after': '90' }), '90'],
    ['an unreachable API', () => vi.fn(async () => Promise.reject(new Error('ECONNREFUSED'))), '300'],
    ['another type in the answer', () => api(200, { type: 'entities', part: 1, parts: 1, total: 1, keys: ['1'] }), '300'],
    ['another part in the answer', () => api(200, { type: 'courts', part: 2, parts: 2, total: 1, keys: ['TribunalulTIMIS'] }), '300'],
    ['more than 50,000 keys', () => api(200, { type: 'courts', part: 1, parts: 1, total: 50001, keys: Array.from({ length: 50001 }, () => 'TribunalulTIMIS') }), '300'],
    ['keys that are not strings', () => api(200, { type: 'courts', part: 1, parts: 1, total: 1, keys: [42] }), '300'],
    ['fewer keys than the total', () => api(200, { type: 'courts', part: 1, parts: 1, total: 2, keys: ['TribunalulTIMIS'] }), '300'],
    ['no keys for a non-empty list', () => api(200, { type: 'courts', part: 1, parts: 1, total: 1, keys: [] }), '300'],
    ['a short part that is not the last', () => api(200, { type: 'courts', part: 1, parts: 2, total: 50001, keys: ['TribunalulTIMIS'] }), '300'],
    ['a redirect', () => api(302, {}, { location: '/elsewhere' }), '300'],
  ])('answers 503 with Retry-After and no-store on %s, never a partial list', async (_name, makeFetch, retryAfter) => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const response = await respondChildSitemap('courts-1.xml', { env: ON, fetchApi: makeFetch() })
    expect(response.status).toBe(503)
    expect(response.headers.get('retry-after')).toBe(retryAfter)
    expect(response.headers.get('cache-control')).toBe('no-store')
  })
})

describe('companies (owner, 3 Dec 2026)', () => {
  it('lists a company by its CUI only, never a longer code or one off the pattern', () => {
    expect(sitemapPathOf('companies', '14399840')).toBe('/companies/14399840')
    for (const key of ['01590082', '12345678901', 'RO1590082', '']) expect(sitemapPathOf('companies', key), key).toBeNull()
  })

  it('lists the ready types while the API still builds the companies list, without failing the index', async () => {
    const answer = { types: [{ type: 'courts', total: 2, parts: 1 }], snapshot: 's', builtAt: '2026-12-03T00:00:00Z' }
    const response = await respondSitemapIndex({ env: { SITEMAP_DETAIL_TYPES: 'courts,companies' }, fetchApi: api(200, answer, { 'cache-control': 'public, max-age=300' }) })
    expect(response.status).toBe(200)
    const locs = locsOf(await response.text())
    expect(locs.some((loc) => loc.endsWith('/sitemap-courts-1.xml'))).toBe(true)
    expect(locs.some((loc) => loc.includes('sitemap-companies'))).toBe(false)
  })
})
