import { readFile } from 'node:fs/promises'
import { expect, it, vi } from 'vitest'
import { SHARE_IMAGE_VERSIONS } from '@/lib/share-image-version'
import { handleInsPlaceShareImageRequest } from './ins-place-route'
import type { InsPlaceShareData } from './templates/ins-place'

const count = { figure: '1', unit: 'exemplu', when: 'în 2025' }
/** An invented place. */
const data = (complete = true): InsPlaceShareData => ({ complete, card: { who: 'Comună · județul Exemplu', name: 'Exemplu', siruta: '1', people: { ...count, note: 'o notă' }, others: [count, { ...count, when: 'în 2024' }] } })
const at = (siruta: string, query = '') => new Request(`https://example.test/ins/teritorii/${siruta}/share-image.png?iv=${SHARE_IMAGE_VERSIONS['ins-place']}${query}`)
const bytesOf = async (response: Response) => Buffer.from(await response.arrayBuffer())
const section = (locale: 'ro' | 'en' = 'ro') => readFile(`public/assets/images/share/ins-${locale}.png`)

it('serves the static image for anything that is no SIRUTA code, before any read', async () => {
  const load = vi.fn(async () => data())
  for (const siruta of ['abc', '0', '054975', '1234567', '-1', 'CJ']) expect((await bytesOf(await handleInsPlaceShareImageRequest(at(siruta), siruta, load))).equals(await section())).toBe(true)
  expect(load).not.toHaveBeenCalled()
})

it('draws the place in the address\'s language and keeps it for a day', async () => {
  const load = vi.fn(async () => data())
  const response = await handleInsPlaceShareImageRequest(at('101', '&lang=en'), '101', load)
  expect((await bytesOf(response)).equals(await section('en'))).toBe(false)
  expect(response.headers.get('cache-control')).toContain('public, max-age=86400')
  expect(load).toHaveBeenCalledWith({ params: { siruta: '101' }, locale: 'en', signal: expect.anything() })
})

it('keeps no card drawn without its shape, and gives the section\'s where there is none', async () => {
  const plain = await handleInsPlaceShareImageRequest(at('102'), '102', async () => data(false))
  expect((await bytesOf(plain)).equals(await section())).toBe(false)
  expect(plain.headers.get('cache-control')).toBe('no-store')
  expect((await bytesOf(await handleInsPlaceShareImageRequest(at('103'), '103', async () => null))).equals(await section())).toBe(true)
})
