import { readFile } from 'node:fs/promises'
import { isValidCnp } from '@/lib/privacy/cnp'
import { ShareWorkerPool } from './pool'
import { shareImages } from './service'
import { expect, it, vi } from 'vitest'
import { handleCompanyShareImageRequest } from './company-route'
import type { ProfileShareModel } from './templates/profile'

const data: ProfileShareModel = {
  section: 'Firme', period: '2025', source: 'ANAF', title: 'Fabrica de Învățare SA', subtitle: 'Date de test',
  headline: { value: '1 mil. lei', label: 'cifra de afaceri în 2025' }, figures: [{ label: 'Salariați', value: '35' }],
}

it('serves static by default and rejects noncanonical identifiers before a fixture loader runs', async () => {
  const request = new Request('https://example.test/companies/12345678/share-image.png')
  const staticBytes = await readFile('public/assets/images/share-image.png')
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
  const staticBytes = await readFile('public/assets/images/share-image.png')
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
  expect(draw).toHaveBeenCalledTimes(2)
  for (let i = 0; i < 2; i++) {
    const closed = await handleCompanyShareImageRequest(request, '12345678', load)
    expect(Buffer.from(await closed.arrayBuffer()).equals(staticBytes)).toBe(true)
  }
  expect(draw).toHaveBeenCalledTimes(2)
  draw.mockRestore()
  expect(load).toHaveBeenCalledWith({ params: { cui: '12345678' }, locale: 'en', signal: expect.anything() })
  expect(load).toHaveBeenCalledTimes(4)
})
