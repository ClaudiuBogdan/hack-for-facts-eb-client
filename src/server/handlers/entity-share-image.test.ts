import { readFile } from 'node:fs/promises'
import { isValidCnp } from '@/lib/privacy/cnp'
import * as entityApi from '@/lib/api/entities'
import * as redesignApi from '@/lib/api/entities-redesign'
import { shareImages } from '../share-images/service'
import { describe, expect, it, vi } from 'vitest'
import { buildShareImageResponseHeaders, handleEntityShareImageRequest, parseEntityShareFilterContext } from './entity-share-image'

// The image's model (entityShareModel) is tested in src/server/share-images/adapters/entity.test.ts, its picture in templates/entity.test.tsx.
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
        const response = await handleEntityShareImageRequest({ request, cui })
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

it('rejects unsupported or ambiguous budget views before rendering or cache admission', async () => {
  const api = vi.spyOn(entityApi, 'getEntityShareSnapshot').mockResolvedValue(null)
  const admission = vi.spyOn(shareImages, 'serve')
  try {
    for (const query of [
      'transferFilter=no-transfers', 'transferFilter=all&transferFilter=no-transfers',
      'report_type=EXECUTION_DETAILED', 'report_type=COMMITMENT_DETAILED', 'report_type=',
      'report_type=DETAILED&report_type=PRINCIPAL_AGGREGATED',
      'main_creditor_cui=010', 'main_creditor_cui=', 'main_creditor_cui=10&main_creditor_cui=11',
      'report_type=%20DETAILED', 'main_creditor_cui=%2099', 'main_creditor_cui=RO99',
      'period=MONTH', 'period=QUARTER',
      'period=MONTH&month=03&month=01', 'period=MONTH&month=13', 'period=QUARTER&quarter=Q5',
      'year=9999', 'period=WEEK', 'fundingSourceCodes=A', 'countyCodes=CJ',
    ]) {
      const request = new Request(`https://example.test/entities/12345/share-image.png?lang=en&${query}`)
      const response = await handleEntityShareImageRequest({ request, cui: '12345' })
      expect(response.headers.get('cache-control'), query).toBe('no-store')
      expect(Buffer.from(await response.arrayBuffer())).toEqual(await readFile('public/assets/images/share/institutions-en.png'))
    }
    expect(admission).not.toHaveBeenCalled()
    expect(api).not.toHaveBeenCalled()
  } finally {
    vi.restoreAllMocks()
  }
})


it('serves the alias only when both the detailed report and the creditor are fixed', async () => {
  const cui = '8234567'
  const snapshot = vi.spyOn(entityApi, 'getEntityShareSnapshot').mockResolvedValue({
    cui, name: 'Instituția Exemplu', default_report_type: 'DETAILED', totalExpenses: 0,
  })
  const ask = (query: string) => handleEntityShareImageRequest({
    request: new Request(`https://example.test/primarie/${cui}/share-image.png?year=2025&${query}`), cui,
  })
  try {
    for (const query of ['report_type=DETAILED', 'main_creditor_cui=99', 'report_type=PRINCIPAL_AGGREGATED&main_creditor_cui=99']) {
      expect((await ask(query)).headers.get('cache-control')).toBe('no-store')
    }
    expect(snapshot).not.toHaveBeenCalled()
    const exact = await ask('report_type=DETAILED&main_creditor_cui=99')
    expect(exact.headers.get('cdn-cache-control')).toContain('max-age=86400')
    expect(snapshot.mock.calls[0]?.[0]).toMatchObject({ reportType: 'DETAILED', mainCreditorCui: '99' })
  } finally {
    snapshot.mockRestore()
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

it('answers 503 with the ready-made card when the base year of its prices was not read, and draws the next answer', async () => {
  const cui = '12345679'
  const entity = { cui, name: 'Direcția de Statistică Exemplu', default_report_type: 'DETAILED' as const, totalExpenses: null, totalIncome: null, budgetBalance: null, expenseTrend: { data: [{ x: '2024', y: 9 }, { x: '2025', y: 0 }] } } as unknown as entityApi.EntityShareSnapshotData
  const api = vi.spyOn(entityApi, 'getEntityShareSnapshot').mockResolvedValueOnce(entity).mockResolvedValue({ ...entity, totalExpenses: 42000000, cpiBaseYear: 2025 })
  const ask = () => handleEntityShareImageRequest({ request: new Request(`https://example.test/entities/${cui}/share-image.png?year=2025&inflation_adjusted=true&latest=1`), cui })
  try {
    const failed = await ask()
    expect([failed.status, failed.headers.get('cache-control')]).toEqual([503, 'no-store'])
    expect(Buffer.from(await failed.arrayBuffer()).equals(await readFile('public/assets/images/share/institutions-ro.png'))).toBe(true)
    const read = await ask()
    expect([read.status, read.headers.get('cache-control')]).toEqual([200, expect.stringContaining('max-age=86400')])
  } finally {
    api.mockRestore()
  }
})

it('serves a place whose chapters could not be read without its bar, and lets nobody keep it', async () => {
  const cui = '87654321'
  const api = vi.spyOn(entityApi, 'getEntityShareSnapshot').mockResolvedValue({
    cui, name: 'COMUNA EXEMPLU', default_report_type: 'DETAILED', is_territorial_executive: true, totalExpenses: 42000000,
    uat: { level: 'uat', kind: 'commune', name: 'EXEMPLU', siruta_code: 1, county_code: 'EX', county_name: 'EXEMPLU' },
  })
  const chapters = vi.spyOn(redesignApi, 'fetchSpendingByChapter').mockRejectedValueOnce(new Error('no answer')).mockResolvedValue({ chapters: [{ chapter: '84', amount: 30000000 }, { chapter: '65', amount: 12000000 }], months: [] })
  const get = () => handleEntityShareImageRequest({ request: new Request(`https://example.test/entities/${cui}/share-image.png?year=2025`), cui })
  try {
    const plain = await get()
    expect([plain.status, plain.headers.get('cache-control')]).toEqual([200, 'no-store'])
    const whole = await get()
    expect(whole.headers.get('cdn-cache-control')).toContain('max-age=86400')
    expect(Buffer.from(await whole.arrayBuffer()).equals(Buffer.from(await plain.arrayBuffer()))).toBe(false)
    expect(chapters).toHaveBeenCalledTimes(2)
  } finally {
    api.mockRestore()
    chapters.mockRestore()
  }
})
