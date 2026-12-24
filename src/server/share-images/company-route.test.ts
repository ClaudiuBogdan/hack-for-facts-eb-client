import { readFile } from 'node:fs/promises'
import { isValidCnp } from '@/lib/privacy/cnp'
import { ShareWorkerPool } from './pool'
import { shareImages } from './service'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { handleCompanyShareImageRequest } from './company-route'
import type { ProfileShareModel } from './templates/profile'

const data: ProfileShareModel = {
  section: 'Firme', period: '2025', source: 'ANAF', title: 'Fabrica de Învățare SA', subtitle: 'Date de test',
  headline: { value: '1 mil. lei', label: 'cifra de afaceri în 2025' }, figures: [{ label: 'Salariați', value: '35' }],
}

it('serves static by default and rejects noncanonical identifiers before a fixture loader runs', async () => {
  const request = new Request('https://example.test/companies/12345678/share-image.png')
  const staticBytes = await readFile('public/assets/images/share/companies-ro.png')
  const load = vi.fn(async () => data)
  const service = vi.spyOn(shareImages, 'serve')
  const invalid = '1'.repeat(12) + '0' // expected check digit is 8
  expect(isValidCnp(invalid)).toBe(false)
  for (const raw of [invalid, '0', '9'.repeat(11), 'RO12345678', '012345678']) {
    const response = await handleCompanyShareImageRequest(request, raw, load)
    expect(Buffer.from(await response.arrayBuffer())).toEqual(staticBytes)
  }
  expect(service).not.toHaveBeenCalled()
  service.mockRestore()
  expect(load).not.toHaveBeenCalled()
  const missing = await handleCompanyShareImageRequest(request, '12345678')
  expect(Buffer.from(await missing.arrayBuffer())).toEqual(staticBytes)
})

it('passes locale and signal to a fixture loader, and rechecks even a previously open CUI', async () => {
  const request = new Request('https://example.test/companies/12345678/share-image.png?lang=en&iv=2')
  const staticBytes = await readFile('public/assets/images/share/companies-en.png')
  const eligibility = ['eligible', 'eligible', 'excluded', 'unresolved']
  const load = vi.fn(async () => eligibility.shift() === 'eligible' ? data : null)
  const draw = vi.spyOn(ShareWorkerPool.prototype, 'run')
  const first = await handleCompanyShareImageRequest(request, '12345678', load)
  expect(first.headers.get('cache-control')).toBe('no-store')
  const bytes = Buffer.from(await first.arrayBuffer())
  expect(bytes.subarray(0, 4)).toEqual(Buffer.from([137, 80, 78, 71]))
  expect(bytes.equals(staticBytes)).toBe(false)
  const second = await handleCompanyShareImageRequest(request, '12345678', load)
  expect(Buffer.from(await second.arrayBuffer()).equals(bytes)).toBe(true)
  // Drawn once: the second request passed the gate again and got the kept picture (personal-data, 23 Dec 2026).
  expect(draw).toHaveBeenCalledTimes(1)
  for (let i = 0; i < 2; i++) {
    const closed = await handleCompanyShareImageRequest(request, '12345678', load)
    expect(Buffer.from(await closed.arrayBuffer()).equals(staticBytes)).toBe(true)
  }
  expect(draw).toHaveBeenCalledTimes(1)
  draw.mockRestore()
  expect(load).toHaveBeenCalledWith({ params: { cui: '12345678' }, locale: 'en', signal: expect.anything() })
  expect(load).toHaveBeenCalledTimes(4)
})

describe('a kept picture is only ever reused after the gate of the same request (personal-data, 23 Dec 2026)', () => {
  const request = (cui: string) => new Request(`https://example.test/companies/${cui}/share-image.png`)
  const bytesOf = async (response: Response) => Buffer.from(await response.arrayBuffer())
  const sectionCard = () => readFile('public/assets/images/share/companies-ro.png')
  /** One company's answers in turn: a model, null for a closed profile, an error for a read that fails. */
  const answers = (list: (ProfileShareModel | null | Error)[]) => vi.fn(async () => {
    const next = list.shift()
    if (next instanceof Error) throw next
    return next ?? null
  })
  const draws = () => vi.spyOn(ShareWorkerPool.prototype, 'run')
  afterEach(() => vi.restoreAllMocks())

  it('draws an open company once, reads it every time and lets no other cache keep it', async () => {
    const draw = draws()
    const load = answers([{ ...data, title: 'Prima Fabrică SA' }, { ...data, title: 'Prima Fabrică SA' }])
    const drawn = await handleCompanyShareImageRequest(request('20000001'), '20000001', load)
    const kept = await handleCompanyShareImageRequest(request('20000001'), '20000001', load)
    for (const response of [drawn, kept]) {
      expect(response.headers.get('cache-control')).toBe('no-store')
      expect(response.headers.get('cdn-cache-control')).toBeNull()
    }
    expect((await bytesOf(kept)).equals(await bytesOf(drawn))).toBe(true)
    expect(load).toHaveBeenCalledTimes(2)
    expect(draw).toHaveBeenCalledTimes(1)
  })

  it('answers a company closed since its picture was kept with the section card', async () => {
    const load = answers([{ ...data, title: 'A Doua Fabrică SA' }, null])
    expect((await bytesOf(await handleCompanyShareImageRequest(request('20000002'), '20000002', load))).equals(await sectionCard())).toBe(false)
    expect((await bytesOf(await handleCompanyShareImageRequest(request('20000002'), '20000002', load))).equals(await sectionCard())).toBe(true)
  })

  it('answers a read that fails with the section card and asks to come again, though a picture is kept', async () => {
    const load = answers([{ ...data, title: 'A Treia Fabrică SA' }, new Error('unreadable')])
    expect((await bytesOf(await handleCompanyShareImageRequest(request('20000003'), '20000003', load))).equals(await sectionCard())).toBe(false)
    const unread = await handleCompanyShareImageRequest(request('20000003'), '20000003', load)
    expect([unread.status, unread.headers.get('cache-control')]).toEqual([503, 'no-store'])
    expect((await bytesOf(unread)).equals(await sectionCard())).toBe(true)
  })

  it('is never given out after 24 hours, though the same data are read again', async () => {
    const draw = draws()
    const load = vi.fn(async () => ({ ...data, title: 'A Cincea Fabrică SA' }))
    const ask = () => handleCompanyShareImageRequest(request('20000005'), '20000005', load)
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      const drawnAt = Date.now()
      await ask()
      vi.setSystemTime(drawnAt + 24 * 3_600_000 - 60_000)
      await ask()
      expect(draw).toHaveBeenCalledTimes(1)
      vi.setSystemTime(drawnAt + 24 * 3_600_000 + 60_000)
      await ask()
      expect(draw).toHaveBeenCalledTimes(2)
    } finally {
      vi.useRealTimers()
    }
  })

  it('draws a new picture for a company open again with other figures', async () => {
    const draw = draws()
    const before = { ...data, title: 'A Patra Fabrică SA' }
    const load = answers([before, null, { ...before, headline: { ...before.headline, value: '2 mil. lei' } }])
    const first = await bytesOf(await handleCompanyShareImageRequest(request('20000004'), '20000004', load))
    await handleCompanyShareImageRequest(request('20000004'), '20000004', load)
    const again = await bytesOf(await handleCompanyShareImageRequest(request('20000004'), '20000004', load))
    expect(again.equals(first)).toBe(false)
    expect(again.equals(await sectionCard())).toBe(false)
    expect(draw).toHaveBeenCalledTimes(2)
  })
})
