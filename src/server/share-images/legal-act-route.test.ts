import { readFile } from 'node:fs/promises'
import { expect, it, vi } from 'vitest'
import { SHARE_IMAGE_VERSIONS } from '@/lib/share-image-version'
import { shareImages } from './service'
import { handleLegalActShareImageRequest } from './legal-act-route'
import type { LegalActShareModel } from './templates/legal-act'

/** The card's own version: any other is answered with the static image. */
const IV = SHARE_IMAGE_VERSIONS['legal-act']

const data: LegalActShareModel = {
  section: 'Legislație', period: '2020', source: 'Portalul legislativ', kind: 'Lege · Parlamentul României',
  status: { word: 'În vigoare', shape: 'full', tone: 'live' }, citation: 'Legea nr. 2/2020', subject: null, summary: null, cited: null,
  facts: [{ label: 'Publicat în Monitorul Oficial nr. 5', value: '7 ianuarie 2020', wrap: true }],
}

it('serves the static image for anything that is no act id, before any read', async () => {
  const request = new Request('https://example.test/legislation/acts/1/share-image.png')
  const staticBytes = await readFile('public/assets/images/share/legislation-ro.png')
  const load = vi.fn(async () => data)
  const service = vi.spyOn(shareImages, 'serve')
  for (const raw of ['abc', '0', '007', '0103524', '-1', '10000000001', String(2n ** 63n), '1'.repeat(20)]) {
    const response = await handleLegalActShareImageRequest(request, raw, load)
    expect(Buffer.from(await response.arrayBuffer())).toEqual(staticBytes)
  }
  expect(service).not.toHaveBeenCalled()
  service.mockRestore()
  expect(load).not.toHaveBeenCalled()
})

it('draws the act in the URL\'s language, and keeps no copy at the edge: the signal is rechecked on every request', async () => {
  const request = new Request(`https://example.test/legislation/acts/103524/share-image.png?lang=en&iv=${IV}`)
  const staticBytes = await readFile('public/assets/images/share/legislation-en.png')
  const load = vi.fn(async () => data)
  const response = await handleLegalActShareImageRequest(request, '103524', load)
  const bytes = Buffer.from(await response.arrayBuffer())
  expect(bytes.subarray(0, 4)).toEqual(Buffer.from([137, 80, 78, 71]))
  expect(bytes.equals(staticBytes)).toBe(false)
  expect(response.headers.get('cache-control')).toBe('no-store')
  expect(load).toHaveBeenCalledWith({ params: { actId: '103524' }, locale: 'en', signal: expect.anything() })
})

it('serves the static image for an act the API does not have', async () => {
  const request = new Request('https://example.test/legislation/acts/999999999/share-image.png')
  const staticBytes = await readFile('public/assets/images/share/legislation-ro.png')
  const response = await handleLegalActShareImageRequest(request, '999999999', async () => null)
  expect(Buffer.from(await response.arrayBuffer())).toEqual(staticBytes)
  expect(response.headers.get('cache-control')).toBe('no-store')
})

it('reads a repeated lang as no language, as the page does: Romanian', async () => {
  const request = new Request(`https://example.test/legislation/acts/103524/share-image.png?lang=en&lang=ro&iv=${IV}`)
  const load = vi.fn(async () => data)
  await handleLegalActShareImageRequest(request, '103524', load)
  expect(load).toHaveBeenCalledWith({ params: { actId: '103524' }, locale: 'ro', signal: expect.anything() })
})

it('draws the static image as soon as an act it once drew is closed (review round 1)', async () => {
  const request = new Request(`https://example.test/legislation/acts/103524/share-image.png?iv=${IV}`)
  const staticBytes = await readFile('public/assets/images/share/legislation-ro.png')
  const answers = [data, null]
  const load = vi.fn(async () => answers.shift() ?? null)
  const open = await handleLegalActShareImageRequest(request, '103524', load)
  expect(Buffer.from(await open.arrayBuffer()).equals(staticBytes)).toBe(false)
  const closed = await handleLegalActShareImageRequest(request, '103524', load)
  expect(Buffer.from(await closed.arrayBuffer())).toEqual(staticBytes)
  expect(load).toHaveBeenCalledTimes(2)
})

