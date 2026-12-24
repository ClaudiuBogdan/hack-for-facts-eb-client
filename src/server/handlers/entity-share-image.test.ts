import { readFile } from 'node:fs/promises'
import { isValidCnp } from '@/lib/privacy/cnp'
import * as entityApi from '@/lib/api/entities'
import { shareImages } from '../share-images/service'
import { describe, expect, it, vi } from 'vitest'
import { buildShareImageResponseHeaders, handleEntityShareImageRequest, parseEntityShareFilterContext } from './entity-share-image'

// The image's model (entityShareModel) is tested in src/server/share-images/templates/entity.test.tsx.
describe('entity-share-image', () => {
  it('uses no-store headers for non-cacheable image responses', () => {
    const noStoreHeaders = buildShareImageResponseHeaders({
      cacheable: false,
    })
    expect(noStoreHeaders['cache-control']).toBe('no-store')
    expect(noStoreHeaders['cdn-cache-control']).toBeUndefined()

    const cacheableHeaders = buildShareImageResponseHeaders({
      cacheable: true,
    })
    expect(cacheableHeaders['cache-control']).toContain('max-age=86400')
    expect(cacheableHeaders['cdn-cache-control']).toContain('max-age=86400')
  })
})

describe('parseEntityShareFilterContext', () => {
  // The card labels and formats with this context. A cached or hand-edited
  // share URL asking for inflation-adjusted USD must resolve to what the
  // native budget API applies, never render RON amounts stamped
  // "inflation adjusted" in dollars.
  it('preserves inflation-adjusted USD for the native entity fetch', () => {
    const context = parseEntityShareFilterContext(
      new URLSearchParams({
        year: '2025',
        period: 'YEAR',
        normalization: 'total',
        currency: 'USD',
        inflation_adjusted: 'true',
      }),
    )

    expect(context.currency).toBe('USD')
    expect(context.inflationAdjusted).toBe(true)
    expect(context.normalization).toBe('total')
  })

  it('keeps supported settings and the euro composites as they were', () => {
    const eur = parseEntityShareFilterContext(
      new URLSearchParams({ year: '2025', period: 'YEAR', normalization: 'total', currency: 'EUR' }),
    )
    expect(eur.currency).toBe('EUR')
    expect(eur.inflationAdjusted).toBe(false)

    const composite = parseEntityShareFilterContext(
      new URLSearchParams({ year: '2025', period: 'YEAR', normalization: 'total_euro', currency: 'USD' }),
    )
    expect(composite.currency).toBe('EUR')
  })
})

it('serves static before lookup or admission for an invalid entity or primărie id', async () => {
  const invalid = '1'.repeat(12) + '0' // expected check digit is 8
  expect(isValidCnp(invalid)).toBe(false)
  const api = vi.spyOn(entityApi, 'getEntityShareSnapshot').mockResolvedValue(null)
  const admission = vi.spyOn(shareImages, 'serve')
  const staticBytes = await readFile('public/assets/images/share/institutions-ro.png')
  try {
    for (const routeId of ['entities', 'primarie'] as const) {
      for (const cui of [invalid, '00', '0', '01234', 'RO1234', 'x']) {
        const request = new Request(`https://example.test/${routeId}/${cui}/share-image.png`)
        const response = await handleEntityShareImageRequest({ request, cui, routeId })
        expect(response.headers.get('cache-control')).toBe('no-store')
        expect(Buffer.from(await response.arrayBuffer()).equals(staticBytes)).toBe(true)
      }
    }
    expect(api).not.toHaveBeenCalled()
    expect(admission).not.toHaveBeenCalled()
  } finally {
    vi.restoreAllMocks()
  }
})

it('serves a cold custom entity card and shares the Romanian cache entry regardless of the cookie', async () => {
  const cui = '12345678'
  const api = vi.spyOn(entityApi, 'getEntityShareSnapshot').mockResolvedValue({
    cui, name: 'Direcția de Învățământ și Cercetări', default_report_type: 'DETAILED', totalExpenses: 42000000, totalIncome: 48000000, budgetBalance: 6000000,
  })
  const url = `https://example.test/entities/${cui}/share-image.png?year=2025`
  try {
    const first = await handleEntityShareImageRequest({ request: new Request(url, { headers: { Cookie: 'user-locale=en' } }), cui })
    expect(first.headers.get('cdn-cache-control')).toContain('max-age=86400')
    const bytes = Buffer.from(await first.arrayBuffer())
    const romanian = await handleEntityShareImageRequest({ request: new Request(url + '&lang=ro'), cui })
    expect(Buffer.from(await romanian.arrayBuffer()).equals(bytes)).toBe(true)
    expect(api).toHaveBeenCalledTimes(1)
    const english = await handleEntityShareImageRequest({ request: new Request(url + '&lang=en'), cui })
    expect(english.headers.get('cdn-cache-control')).toContain('max-age=86400')
    expect(Buffer.from(await english.arrayBuffer()).equals(bytes)).toBe(false)
    expect(api).toHaveBeenCalledTimes(2)
  } finally {
    api.mockRestore()
  }
})
