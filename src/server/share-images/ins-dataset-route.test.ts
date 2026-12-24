import { readFile } from 'node:fs/promises'
import { afterEach, expect, it, vi } from 'vitest'
import type { InsShareView } from '@/features/statistics/lib/ins-share-view'
import { handleInsDatasetShareImageRequest } from './ins-dataset-route'
import { shareImages } from './service'
import type { InsDatasetShareData } from './templates/ins-dataset'

const VIEW: InsShareView = {
  code: 'POP107D',
  title: 'Populatia dupa domiciliu la 1 ianuarie',
  officialName: 'Populatia dupa domiciliu la 1 ianuarie pe grupe de varsta si varste, sexe, judete si localitati',
  place: 'Târgoviște, Dâmbovița',
  siruta: '65342',
  filters: [],
  selection: [{ label: 'Sexe', value: 'Total' }],
  unitName: 'Numar persoane',
  unitWord: 'persoane',
  cadence: 'ANNUAL',
  updated: '2026-04-02',
  state: {
    kind: 'series',
    points: [{ period: '2024', value: 87238 }, { period: '2025', value: 85807 }, { period: '2026', value: 85122 }],
    latest: { value: 85122, text: '85.122', period: '2026', periodText: '2026', status: null, absent: false },
    peak: { value: 87238, text: '87.238', period: '2024', periodText: '2024' },
    trough: { value: 85122, text: '85.122', period: '2026', periodText: '2026' },
    mean: 86055.67,
    meanText: '86.056',
    rows: [],
  },
}
const data = (current: boolean): InsDatasetShareData => ({ view: VIEW, current })
const url = (path: string) => new Request(`https://example.test/ins/seturi/${path}`)
/** The section's card: what the route shows when it has none of its own to give. */
const staticBytes = () => readFile('public/assets/images/share/ins-ro.png')
const isPng = (bytes: Buffer) => bytes.subarray(0, 4).equals(Buffer.from([137, 80, 78, 71]))

afterEach(() => vi.restoreAllMocks())

it('serves the static image before any read for a code or view the page could not read', async () => {
  const load = vi.fn(async () => data(true))
  const service = vi.spyOn(shareImages, 'serve')
  const cases: [string, string][] = [
    ['pop107d!', ''],
    ['A'.repeat(65), ''],
    ['POP107D', '?teritoriu=siruta%3A12a&iv=1'],
    ['POP107D', '?clasificari=%22D0%3A1%22&iv=1'],
    ['POP107D', '?clasificari=%5B%22D9%3A1%22%5D&iv=1'],
    ['POP107D', '?v=2026-4-2&iv=1'],
    // Review findings 1, 3, 4: a long digit run in the code; a seven-digit SIRUTA; a cod no level reads; a unit as a
    // list; one axis pinned twice.
    ['POP' + '1234567' + '8901', ''],
    ['POP107D', '?teritoriu=siruta%3A1234567&iv=1'],
    ['POP107D', '?teritoriu=cod%3ARO5&iv=1'],
    ['POP107D', '?unitate=%5B9685%5D&iv=1'],
    ['POP107D', '?clasificari=%5B%22D0%3A1%22%2C%22D0%3A2%22%5D&iv=1'],
  ]
  for (const [code, search] of cases) {
    const response = await handleInsDatasetShareImageRequest(url(`${code}/share-image.png${search}`), code, load)
    expect(Buffer.from(await response.arrayBuffer()).equals(await staticBytes()), `${code}${search}`).toBe(true)
    expect(response.headers.get('cache-control')).toBe('no-store')
  }
  expect(service).not.toHaveBeenCalled()
  expect(load).not.toHaveBeenCalled()
})

it('admits the territories the page reads: a county in either case, a SIRUTA written as a cod', async () => {
  for (const pin of ['cod%3Acj', 'cod%3ACJ', 'cod%3A54975', 'cod%3ARO31']) {
    const load = vi.fn(async () => data(true))
    await handleInsDatasetShareImageRequest(url(`POP107D/share-image.png?teritoriu=${pin}&iv=1`), 'POP107D', load)
    expect(load, pin).toHaveBeenCalledTimes(1)
  }
})

it('reads one cache key per view, whatever the order of its keys or the keys it does not read', async () => {
  const load = vi.fn(async () => data(true))
  const first = await handleInsDatasetShareImageRequest(url('POP107D/share-image.png?teritoriu=siruta%3A65342&iv=1&utm_source=x&v=2026-04-02'), 'POP107D', load)
  expect(isPng(Buffer.from(await first.arrayBuffer()))).toBe(true)
  const second = await handleInsDatasetShareImageRequest(url('POP107D/share-image.png?v=2026-04-02&teritoriu=siruta%3A65342&iv=1'), 'POP107D', load)
  expect(isPng(Buffer.from(await second.arrayBuffer()))).toBe(true)
  expect(load).toHaveBeenCalledTimes(1)
  expect(load).toHaveBeenCalledWith({ params: { code: 'POP107D', search: { teritoriu: 'siruta:65342' }, v: '2026-04-02' }, locale: 'ro', signal: expect.anything() })
})

it('keeps a current image for a day, and an image of an older address for no one', async () => {
  const current = await handleInsDatasetShareImageRequest(url('POP107D/share-image.png?din=2001&v=2026-04-02&iv=1'), 'POP107D', vi.fn(async () => data(true)))
  expect(current.headers.get('content-type')).toBe('image/png')
  expect(current.headers.get('cache-control')).toContain('public, max-age=86400')
  const stale = await handleInsDatasetShareImageRequest(url('POP107D/share-image.png?din=2002&v=2026-01-01&iv=1'), 'POP107D', vi.fn(async () => data(false)))
  expect(isPng(Buffer.from(await stale.arrayBuffer()))).toBe(true)
  expect(stale.headers.get('cache-control')).toBe('no-store')
})

it('serves the static image, uncached, where the page refuses the view or the read fails', async () => {
  const response = await handleInsDatasetShareImageRequest(url('POP107D/share-image.png?din=2003&iv=1'), 'POP107D', vi.fn(async () => null))
  expect(Buffer.from(await response.arrayBuffer()).equals(await staticBytes())).toBe(true)
  expect(response.headers.get('cache-control')).toBe('no-store')
})

it('passes the year window and cadence, and English only for one lang=en', async () => {
  const load = vi.fn(async () => data(true))
  await handleInsDatasetShareImageRequest(url('POP107D/share-image.png?pana=2010&din=2000&frecventa=%22ANNUAL%22&lang=en&iv=1'), 'POP107D', load)
  expect(load).toHaveBeenCalledWith({ params: { code: 'POP107D', search: { frecventa: 'ANNUAL', din: 2000, pana: 2010 }, v: null }, locale: 'en', signal: expect.anything() })
})

it('serves the static image for a stale image version', async () => {
  const load = vi.fn(async () => data(true))
  const response = await handleInsDatasetShareImageRequest(url('POP107D/share-image.png?iv=999'), 'POP107D', load)
  expect(Buffer.from(await response.arrayBuffer()).equals(await staticBytes())).toBe(true)
  expect(load).not.toHaveBeenCalled()
})
