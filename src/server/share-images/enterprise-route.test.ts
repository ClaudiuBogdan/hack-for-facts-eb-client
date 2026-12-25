import { readFile } from 'node:fs/promises'
import { afterEach, expect, it, vi } from 'vitest'
import { SHARE_IMAGE_VERSIONS } from '@/lib/share-image-version'
import { handleEnterpriseShareImageRequest } from './enterprise-route'
import { ShareWorkerPool } from './pool'
import type { EnterpriseShareModel } from './templates/enterprise'

/** An invented enterprise. */
const data: EnterpriseShareModel = { source: 'ANAF', who: 'Întreprindere publică din Exemplu', name: 'Exemplu SA', figure: '1', unit: 'milion de lei', line: 'vânzări în 2025', second: 'pierdere netă: 5 lei', columns: [] }
const at = (cui: string, lang = '') => new Request(`https://example.test/public-enterprises/${cui}/share-image.png?${lang}iv=${SHARE_IMAGE_VERSIONS.enterprise}`)
const bytesOf = async (response: Response) => Buffer.from(await response.arrayBuffer())
const section = (locale: 'ro' | 'en' = 'ro') => readFile(`public/assets/images/share/public-enterprises-${locale}.png`)
afterEach(() => vi.restoreAllMocks())

it('serves the section\'s card for what is no CUI, before any read', async () => {
  const load = vi.fn(async () => data)
  for (const cui of ['no-code', '7', '012345678', 'RO12345678', '9'.repeat(11)]) expect((await bytesOf(await handleEnterpriseShareImageRequest(at(cui), cui, load))).equals(await section())).toBe(true)
  expect(load).not.toHaveBeenCalled()
})

it('reads and judges on every request, draws the same data once, and lets no other cache keep it', async () => {
  const draw = vi.spyOn(ShareWorkerPool.prototype, 'run')
  const answers: (EnterpriseShareModel | null | Error)[] = [data, data, null, new Error('unreadable'), { ...data, figure: '2' }]
  const load = vi.fn(async () => { const next = answers.shift()!; if (next instanceof Error) throw next; return next })
  const ask = () => handleEnterpriseShareImageRequest(at('30000001', 'lang=en&'), '30000001', load)
  const [drawn, kept, closed, unread, other] = [await ask(), await ask(), await ask(), await ask(), await ask()]
  for (const response of [drawn, kept, other]) expect(response.headers.get('cache-control')).toBe('no-store')
  const picture = await bytesOf(drawn)
  expect(picture.equals(await section('en'))).toBe(false)
  expect((await bytesOf(kept)).equals(picture)).toBe(true)
  expect((await bytesOf(closed)).equals(await section('en'))).toBe(true)
  expect(unread.status).toBe(503)
  expect((await bytesOf(unread)).equals(await section('en'))).toBe(true)
  expect((await bytesOf(other)).equals(picture)).toBe(false)
  expect(draw).toHaveBeenCalledTimes(2)
  expect(load).toHaveBeenCalledWith({ params: { cui: '30000001' }, locale: 'en', signal: expect.anything() })
})
