// Many different cards at once: a few are at work, the rest wait their turn, and what cannot be drawn in time is
// answered as „too busy", which no crawler should keep as the page's picture.
import { readFile } from 'node:fs/promises'
import { setTimeout as sleep } from 'node:timers/promises'
import { describe, expect, it, vi } from 'vitest'
import { ShareWorkerPool, type Drawing } from './pool'
import { ShareImageService } from './service'
import type { MapShareData } from './templates/map'
import { templates } from './registry'

const GENERAL = 'the general picture'
/** What a response shows: the title of the card it carries, or the general picture. */
async function shown(response: Response): Promise<string> {
  const bytes = Buffer.from(await response.arrayBuffer())
  return bytes.equals(await readFile('public/assets/images/share-image.png')) ? GENERAL : bytes.toString('utf8', 0, 40)
}
const address = 'https://example.test/maps/public/x/share-image'

/** A pool whose drawings take `ms` and carry the title they were asked for. */
function pool({ ms = 5, answer = (title: string): Drawing => new TextEncoder().encode(title) } = {}) {
  const fake = new ShareWorkerPool()
  const draw = vi.spyOn(fake, 'run').mockImplementation(async ({ data }) => {
    await sleep(ms)
    return answer((data as MapShareData).title)
  })
  return { fake, draw }
}

/** One card: `title` is its data and, unless told otherwise, its address. */
const card = (title: string, { load, signal, method = 'GET', key = title }: { readonly load?: () => Promise<MapShareData | null>; readonly signal?: AbortSignal; readonly method?: string; readonly key?: string } = {}) => ({
  request: new Request(address, { signal, method }), params: { key }, locale: 'ro' as const, seconds: 0, memorySeconds: 60, validateBeforeHit: true,
  template: { ...templates.map, load: load ?? (async () => ({ title, image: null })) },
})

describe('more cards than can be made at once', () => {
  it('wait their turn, a few at work at a time, and are all drawn', async () => {
    const engine = new ShareImageService(pool().fake, 5000, 12, 3)
    let atWork = 0
    let most = 0
    const load = (title: string) => async () => {
      most = Math.max(most, ++atWork)
      await sleep(10)
      atWork -= 1
      return { title, image: null }
    }
    const titles = Array.from({ length: 12 }, (_, n) => `card ${n}`)
    const answers = await Promise.all(titles.map((title) => engine.serve(card(title, { load: load(title) }))))
    expect(answers.map(({ status }) => status)).toEqual(titles.map(() => 200))
    expect(await Promise.all(answers.map(shown))).toEqual(titles)
    expect(most).toBe(3)
  })

  it('are refused before any read when too many wait: 503, to be asked again, kept by no cache, with the general picture', async () => {
    const engine = new ShareImageService(pool({ ms: 100 }).fake, 5000, 2, 1)
    const load = vi.fn(async () => ({ title: 'late', image: null }))
    const admitted = [engine.serve(card('a')), engine.serve(card('b'))]
    const refused = await engine.serve(card('late', { load }))
    expect(refused.status).toBe(503)
    expect(refused.headers.get('retry-after')).toMatch(/^[1-9]\d*$/u)
    expect(refused.headers.get('cache-control')).toBe('no-store')
    expect(refused.headers.get('content-type')).toBe('image/png')
    expect(await shown(refused)).toBe(GENERAL)
    expect(load).not.toHaveBeenCalled()
    const head = await engine.serve(card('late', { load, method: 'HEAD' }))
    expect([head.status, await shown(head)]).toEqual([503, ''])
    expect((await Promise.all(admitted)).map(({ status }) => status)).toEqual([200, 200])
  })

  it('are answered as too busy when their time is over, and their place in the queue is free again', async () => {
    const engine = new ShareImageService(pool({ ms: 120 }).fake, 60, 2, 1)
    const late = await Promise.all([engine.serve(card('slow')), engine.serve(card('waiting'))])
    expect(late.map(({ status }) => status)).toEqual([503, 503])
    await sleep(300)
    // The drawing under way was finished all the same, and answers the next request for the same data.
    const again = await engine.serve(card('slow'))
    expect([again.status, await shown(again)]).toEqual([200, 'slow'])
  })

  it('are answered as too busy when nothing can be drawn now, and with a plain 200 when only this card gives no picture', async () => {
    const { fake } = pool({ answer: (title) => (title === 'refused' ? null : 'busy') })
    const engine = new ShareImageService(fake)
    expect((await engine.serve(card('a'))).status).toBe(503)
    const refused = await engine.serve(card('refused'))
    expect([refused.status, refused.headers.get('retry-after')]).toEqual([200, null])
    expect(await shown(refused)).toBe(GENERAL)
  })

  it('leave the queue when their caller does, before any read', async () => {
    const engine = new ShareImageService(pool({ ms: 50 }).fake, 5000, 3, 1)
    const load = vi.fn(async () => ({ title: 'left', image: null }))
    const caller = new AbortController()
    const [first, left, last] = [engine.serve(card('a')), engine.serve(card('left', { load, signal: caller.signal })), engine.serve(card('b'))]
    await sleep(10)
    caller.abort()
    await left
    expect([(await first).status, (await last).status]).toEqual([200, 200])
    expect(load).not.toHaveBeenCalled()
  })
})

it('gives the picture to the second of two callers of the same data when the first one leaves', async () => {
  const waiting = new ShareWorkerPool({ program: `
    process.on('message', ({ data: { title } }) => setTimeout(() => process.send(new TextEncoder().encode(title)), 150))
    process.on('disconnect', () => process.exit()); process.send('ready')` })
  const engine = new ShareImageService(waiting)
  const caller = new AbortController()
  const others = engine.serve(card('something before'))
  const first = engine.serve(card('same', { signal: caller.signal, key: 'one' }))
  const second = engine.serve(card('same', { key: 'two' }))
  await sleep(30)
  caller.abort()
  await first
  await others
  expect(await shown(await second)).toBe('same')
})

it('answers every request when the drawing process dies in the middle of a burst', async () => {
  const lines = vi.spyOn(process.stderr, 'write').mockReturnValue(true)
  const mortal = new ShareWorkerPool({ program: `
    process.on('message', ({ data: { title } }) => title.startsWith('die') ? process.kill(process.pid, 'SIGKILL') : process.send(new TextEncoder().encode(title)))
    process.on('disconnect', () => process.exit()); process.send('ready')` })
  const engine = new ShareImageService(mortal, 10_000, 40, 6)
  // The same deadly data at two addresses, and another one, among thirty good cards.
  const titles = Array.from({ length: 33 }, (_, n) => (n === 5 || n === 20 ? 'die' : n === 12 ? 'die too' : `card ${n}`))
  const answers = await Promise.all(titles.map((title, n) => engine.serve(card(title, { key: String(n) }))))
  expect(answers.map(({ status }) => status)).toEqual(titles.map(() => 200))
  expect(await Promise.all(answers.map(shown))).toEqual(titles.map((title) => (title.startsWith('die') ? GENERAL : title)))
  expect(lines).toHaveBeenCalledTimes(2)
  lines.mockRestore()
})
