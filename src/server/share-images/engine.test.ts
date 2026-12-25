import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createElement, Fragment } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { isValidCnp } from '@/lib/privacy/cnp'
import { templates } from './registry'
import { ImageCache } from './cache'
import { ShareWorkerPool, type Drawing } from './pool'
import { TALK } from './pool.fixture'
import * as renderer from './render'
import { renderEntityShare, type EntityShareModel } from './templates/entity'
import type { NationalBudgetShareData } from './templates/national-budget'
import { readPlaces } from './templates/kit/places'
import { ShareImageService } from './service'
import type { RenderMessage } from './worker'

const request = new Request('https://example.test/national-budget/share-image.png')
const data: NationalBudgetShareData = { complete: true, source: 'Test', who: 'Exemplu', name: 'Bugetul național', figure: '12', unit: 'lei', line: 'cheltuiți în 2025', hundred: null }
const template = { id: 'national-budget' as const, version: 1, render: templates['national-budget'].render, load: async () => data }
const base = { request, params: {}, locale: 'ro' as const, seconds: 60, template }
const message = { id: template.id, data, locale: base.locale }
const office: EntityShareModel = { complete: true, source: 'Test', name: 'Instituția Exemplu', figure: '1', unit: 'mil. lei', line: 'cheltuiți în 2025', bar: null, columns: [] }
const png = Uint8Array.of(1, 2, 3)
/** The first four bytes of a picture, those of every PNG; the answer itself when it is none. */
const signature = (drawing: Drawing) => (drawing === null || drawing === 'busy' ? drawing : Array.from(drawing.slice(0, 4)))
const withheld = '1'.repeat(12) + '0' // expected check digit is 8
const fallback = () => readFile('public/assets/images/share-image.png')

describe('privacy before rasterisation', () => {
  it('checks component output, numeric children, fragments, inline siblings and zero-width spacing', () => {
    expect(isValidCnp(withheld)).toBe(false)
    const nested = () => createElement(Fragment, null, createElement('span', null, 123456), '78901')
    for (const tree of [createElement(nested), createElement('div', null, withheld.split('').join('\u200b'))]) {
      expect(() => renderer.checkedTree(tree)).toThrow('withheld')
    }
    expect(() => renderer.checkedTree(createElement('span', null, '1234567890'))).not.toThrow()
  })

  it('refuses long rendered numbers for every registered family in a real drawing process', async () => {
    const models: Record<keyof typeof templates, RenderMessage['data']> = {
      'national-budget': { ...data, line: withheld },
      entity: { ...office, name: withheld },
      pnrr: { source: 'Test', name: 'PNRR', figure: '1', unit: 'euro', line: withheld, received: null, missing: null },
      company: { source: 'ANAF', name: withheld, figure: '1', unit: 'lei', line: 'Test', columns: [] },
      'legal-act': { section: 'Legislație', period: '2020', source: 'Test', kind: 'Lege', status: null, citation: 'Legea nr. 2/2020', subject: withheld, summary: null, cited: null, facts: [] },
      map: { title: withheld, image: null },
      'ins-dataset': { current: true, card: { source: 'Test', who: 'Test', title: withheld, figure: '1', unit: '', when: 'Test', against: null, notes: [], columns: [], first: null } },
      'ins-place': { complete: true, card: { who: 'Test', name: withheld, siruta: '1', people: { figure: '1', unit: 'Test', when: 'Test', note: 'Test' }, others: [{ figure: '1', unit: 'Test', when: 'Test' }, { figure: '2', unit: 'Test', when: 'Test 2' }] } },
      vote: { source: 'Test', who: 'Test', shortWho: 'Test', subjects: [withheld], outcome: null, parts: [{ id: 'for', count: 2, label: 'pentru' }, { id: 'against', count: 1, label: 'împotrivă' }] },
      bill: { source: 'Test', who: 'Test', subjects: [withheld], status: 'Test', line: null, path: [{ name: 'Senat', state: 'here', words: null }] },
      enterprise: { source: 'Test', name: withheld, figure: '1', unit: 'lei', line: 'Test', second: 'Test', columns: [] },
    }
    const pool = new ShareWorkerPool()
    for (const id of Object.keys(templates) as (keyof typeof templates)[]) {
      expect(await pool.run({ id, locale: 'ro', data: models[id] }, AbortSignal.timeout(2000))).toBeNull()
    }
    // The same INS card with a plain title draws in the worker: the null above is the guard, not a missing template.
    const insCard = { ...models['ins-dataset'], card: { ...(models['ins-dataset'] as { card: object }).card, title: 'Test' } }
    expect(signature(await pool.run({ id: 'ins-dataset', locale: 'ro', data: insCard as RenderMessage['data'] }, AbortSignal.timeout(2000)))).toEqual([137, 80, 78, 71])
    expect(signature(await pool.run(message, AbortSignal.timeout(2000)))).toEqual([137, 80, 78, 71])
  })
})

describe('admission, failure and cache semantics', () => {
  it('shares reads and renders including HEAD, isolates locale and version, and keeps static bytes uncached', async () => {
    const pool = new ShareWorkerPool()
    const draw = vi.spyOn(pool, 'run').mockResolvedValue(png)
    const load = vi.fn(template.load)
    const engine = new ShareImageService(pool)
    const input = { ...base, template: { ...template, load } }
    const get = () => engine.serve(input)
    const [a, b, head] = await Promise.all([get(), get(), engine.serve({ ...input, request: new Request(request, { method: 'HEAD' }) })])
    expect(a.headers.get('cloudflare-cdn-cache-control')).toContain('max-age=60')
    expect(new Uint8Array(await b.arrayBuffer())).toEqual(png)
    expect(await head.text()).toBe('')
    await get()
    await engine.serve({ ...input, request: new Request(request.url + '?unrelated=example') })
    expect(load).toHaveBeenCalledTimes(1)
    expect(draw).toHaveBeenCalledTimes(1)
    await engine.serve({ ...input, locale: 'en' })
    expect(draw).toHaveBeenCalledTimes(2)
    const wrong = await engine.serve({ ...input, request: new Request(request.url + '?iv=2') })
    expect(wrong.headers.get('cache-control')).toBe('no-store')
    expect(Buffer.from(await wrong.arrayBuffer())).toEqual(await fallback())
  })

  it('drops overload before reading, aborts slow reads and bounds outstanding loaders that ignore abort', async () => {
    const pool = new ShareWorkerPool()
    const draw = vi.spyOn(pool, 'run').mockResolvedValue(png)
    const engine = new ShareImageService(pool, 40, 1)
    let release!: () => void
    let received: AbortSignal | undefined
    const load = vi.fn(async ({ signal }: { signal: AbortSignal }) => {
      received = signal
      await new Promise<void>(resolve => { release = resolve })
      return data
    })
    const first = engine.serve({ ...base, template: { ...template, load } })
    const other = { ...base, params: { x: 2 } }
    expect((await engine.serve(other)).headers.get('cache-control')).toBe('no-store')
    expect((await first).headers.get('cache-control')).toBe('no-store')
    expect(received?.aborted).toBe(true)
    expect((await engine.serve(other)).headers.get('cache-control')).toBe('no-store')
    release()
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(draw).not.toHaveBeenCalled()
    expect((await engine.serve(other)).headers.get('cache-control')).toContain('public')
  })

  it('rechecks publication before a model cache hit and separates memory from edge eligibility', async () => {
    const pool = new ShareWorkerPool()
    const draw = vi.spyOn(pool, 'run').mockResolvedValue(png)
    const engine = new ShareImageService(pool)
    const load = vi.fn<() => Promise<typeof data | null>>().mockResolvedValue(data)
    const input = { ...base, validateBeforeHit: true, template: { ...template, load } }
    await engine.serve(input)
    await engine.serve(input)
    load.mockResolvedValueOnce(null)
    expect((await engine.serve(input)).headers.get('cache-control')).toBe('no-store')
    expect(load).toHaveBeenCalledTimes(3)
    expect(draw).toHaveBeenCalledTimes(1)
    const privateInput = { ...input, seconds: 0, memorySeconds: 300, locale: 'en' as const }
    const replies = await Promise.all([engine.serve(privateInput), engine.serve(privateInput)])
    for (const reply of replies) expect(reply.headers.get('cache-control')).toBe('no-store')
    expect(load).toHaveBeenCalledTimes(5)
    expect(draw).toHaveBeenCalledTimes(2)
    load.mockResolvedValueOnce(null)
    expect(Buffer.from(await (await engine.serve(privateInput)).arrayBuffer()).equals(await fallback())).toBe(true)
    expect(draw).toHaveBeenCalledTimes(2)
  })

  it('serves an image drawn from incomplete data uncached, with no memory copy, so the next request reads again (release pass, 3 Dec)', async () => {
    const pool = new ShareWorkerPool()
    const draw = vi.spyOn(pool, 'run').mockResolvedValue(png)
    const engine = new ShareImageService(pool)
    const load = vi.fn(template.load)
    const input = { ...base, params: { partial: 1 }, template: { ...template, load, complete: () => false } }
    const first = await engine.serve(input)
    expect(first.headers.get('cache-control')).toBe('no-store')
    expect(new Uint8Array(await first.arrayBuffer())).toEqual(png)
    await engine.serve(input)
    expect(load).toHaveBeenCalledTimes(2)
    expect(draw).toHaveBeenCalledTimes(2)
  })

  it('never keeps a partial render as the complete image of the same key (post-final review, #4)', async () => {
    const pool = new ShareWorkerPool()
    const draw = vi.spyOn(pool, 'run').mockImplementation(async (job) => {
      await new Promise((resolve) => setTimeout(resolve, 20))
      return (job.data as { complete: boolean }).complete ? Uint8Array.of(2) : Uint8Array.of(1)
    })
    const engine = new ShareImageService(pool)
    const load = vi.fn().mockResolvedValueOnce({ ...data, complete: false }).mockResolvedValue({ ...data, complete: true })
    const input = { ...base, params: { race: 1 }, seconds: 0, memorySeconds: 60, template: { ...template, load, complete: (value: { readonly complete: boolean }) => value.complete } }
    const [partial, complete] = await Promise.all([engine.serve(input), engine.serve(input)])
    expect(new Uint8Array(await partial.arrayBuffer())).toEqual(Uint8Array.of(1))
    expect(new Uint8Array(await complete.arrayBuffer())).toEqual(Uint8Array.of(2))
    expect(new Uint8Array(await (await engine.serve(input)).arrayBuffer())).toEqual(Uint8Array.of(2))
    expect(draw).toHaveBeenCalledTimes(2)
  })

  it('evicts the least recently used entry, caps bytes, and expires entries', () => {
    const cache = new ImageCache(6, 2)
    const body = new Blob([png])
    cache.put('a', body, 1000)
    cache.put('b', body, 1000)
    cache.get('a')
    cache.put('c', body, 1000)
    expect(cache.get('b')).toBeNull()
    expect(cache.get('a')).toBe(body)
    cache.put('c', new Blob([new Uint8Array(7)]), 1000)
    expect(cache.get('c')).toBeNull()
    cache.put('x', body, -1)
    expect(cache.get('x')).toBeNull()
  })
})

it('returns the exact prebuilt PNG on saturation without invoking either main-thread drawing stage', async () => {
  const draw = vi.spyOn(renderer, 'drawPng')
  const render = vi.fn(template.render)
  // A drawing process that never answers, and a service with one place: the next card is refused.
  const service = new ShareImageService(new ShareWorkerPool({ program: `${TALK} serve(() => {})` }), 60_000, 1)
  const caller = new AbortController()
  const held = service.serve({ ...base, request: new Request(request.url, { signal: caller.signal }) })
  try {
    const response = await service.serve({ ...base, params: { another: 1 }, template: { ...template, render } })
    expect(response.status).toBe(503)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(Buffer.from(await response.arrayBuffer()).equals(await fallback())).toBe(true)
    expect(render).not.toHaveBeenCalled()
    expect(draw).not.toHaveBeenCalled()
  } finally {
    caller.abort()
    await held
    draw.mockRestore()
  }
})

it('loads all faces, the logo and the country\'s shapes once, before it says it is ready, across two renders in the same process', async () => {
  const { default: source } = await import('virtual:share-image-worker')
  const folder = mkdtempSync(join(tmpdir(), 'share-engine-'))
  const notes = join(folder, 'reads')
  // Notes every successful file read and message of the real drawing process, across both asset roots.
  const instrument = `
    const fs = require('node:fs/promises')
    const note = word => require('node:fs').appendFileSync(${JSON.stringify(notes)}, word + '\\n')
    const read = fs.readFile.bind(fs)
    fs.readFile = async (...args) => {
      const bytes = await read(...args)
      note(require('node:path').basename(String(args[0])))
      return bytes
    }
    const { Socket } = require('node:net')
    const write = Socket.prototype.write
    Socket.prototype.write = function (bytes, ...rest) { note(bytes.readUInt32LE(0) === 0 ? 'ready' : 'png'); return write.call(this, bytes, ...rest) }
  `
  try {
    const pool = new ShareWorkerPool({ program: '{' + instrument + '}' + source })
    for (let i = 0; i < 2; i++) {
      expect(signature(await pool.run(message, AbortSignal.timeout(5000)))).toEqual([137, 80, 78, 71])
    }
    const noted = readFileSync(notes, 'utf8').trim().split('\n')
    const read = ['Inter_18pt-Bold.ttf', 'Inter_18pt-ExtraBold.ttf', 'Inter_18pt-Medium.ttf', 'Inter_18pt-Regular.ttf', 'Inter_18pt-SemiBold.ttf', 'Inter_28pt-Black.ttf', 'Inter_28pt-Bold.ttf', 'Inter_28pt-ExtraBold.ttf', 'Inter_28pt-SemiBold.ttf', 'logo.png', 'places.json']
    expect(noted.slice(0, read.length).sort()).toEqual(read)
    expect(noted.slice(read.length)).toEqual(['ready', 'png', 'png'])
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})

it('draws a card of the kit in the drawing process as the tests see it: in its own type, with its place on the map', async () => {
  const data: EntityShareModel = { ...office, who: 'Primăria comunei · județul Exemplu', place: { level: 'locality', code: '104270' } }
  const [logo, places] = await Promise.all([readFile('public/logo.png'), readFile('public/assets/share/places.json', 'utf8')])
  const assets = { logo: 'data:image/png;base64,' + logo.toString('base64'), places: readPlaces(JSON.parse(places)) }
  const drawing = await new ShareWorkerPool().run({ id: 'entity', data, locale: 'ro' }, AbortSignal.timeout(5000))
  expect(Buffer.from(drawing as Uint8Array).equals(Buffer.from(await renderer.drawPng(renderEntityShare({ data, locale: 'ro', assets }))))).toBe(true)
})

it('draws every card but a place\'s map when the country\'s shapes cannot be read', async () => {
  const { default: source } = await import('virtual:share-image-worker')
  const broken = `
    const fs = require('node:fs/promises')
    const read = fs.readFile.bind(fs)
    let left = LEFT
    fs.readFile = (...args) => String(args[0]).endsWith('places.json') && left-- > 0 ? Promise.reject(new Error('no such file')) : read(...args)
  `
  const place: EntityShareModel = { ...office, name: 'Exemplu', place: { level: 'locality', code: '104270' } }
  const whole = new ShareWorkerPool()
  const failing = (times: number) => new ShareWorkerPool({ program: '{' + broken.replace('LEFT', String(times)) + '}' + source })
  const pool = failing(1e9)
  const draw = async (from: ShareWorkerPool, job: RenderMessage) => Buffer.from((await from.run(job, AbortSignal.timeout(8000))) as Uint8Array)
  for (const job of [message, { id: 'entity', data: office, locale: 'ro' } as const]) expect((await draw(pool, job)).equals(await draw(whole, job))).toBe(true)
  const plain = await draw(pool, { id: 'entity', data: place, locale: 'ro' })
  expect(Array.from(plain.subarray(0, 4))).toEqual([137, 80, 78, 71])
  const mapped = await draw(whole, { id: 'entity', data: place, locale: 'ro' })
  expect(plain.equals(mapped)).toBe(false)
  // Unreadable once, at the start, in both folders it may lie in: the first card of a place tries again.
  expect((await draw(failing(2), { id: 'entity', data: place, locale: 'ro' })).equals(mapped)).toBe(true)
})

it('keeps every adapter (the API reads) out of the render worker', async () => {
  const { default: source } = await import('virtual:share-image-worker')
  // The worker only renders: no company profile read, no budget or PNRR read, no GraphQL client.
  for (const read of ['fetchPrivateCompanyProfile', 'readCompanyForShare', 'fetchExecutionGrid', 'readPnrrShareImageFacts', 'getEntityShareSnapshot', 'fetchSpendingByChapter', 'graphqlQuery']) {
    expect(source, read).not.toContain(read)
  }
})
