import { readFile } from 'node:fs/promises'
import { Worker } from 'node:worker_threads'
import { createElement, Fragment } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { isValidCnp } from '@/lib/privacy/cnp'
import { templates } from './registry'
import { ImageCache } from './cache'
import { ShareWorkerPool } from './pool'
import * as renderer from './render'
import { ShareImageService } from './service'
import type { RenderMessage } from './worker'

const request = new Request('https://example.test/national-budget/share-image.png')
const data = { complete: true, period: '2025', spending: '12 lei', spendingNote: 'pe locuitor', revenue: null, balance: null, interest: null, uses: [] }
const template = { id: 'national-budget' as const, version: 1, render: templates['national-budget'].render, load: async () => data }
const base = { request, params: {}, locale: 'ro' as const, seconds: 60, template }
const message = { id: template.id, data, locale: base.locale }
const png = Uint8Array.of(1, 2, 3)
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

  it('refuses long rendered numbers for every registered family in a real worker', async () => {
    const models: Record<keyof typeof templates, RenderMessage['data']> = {
      'national-budget': { ...data, spendingNote: withheld },
      entity: { section: 'Test', period: '2025', source: 'Test', title: withheld, headline: { value: '1 lei', label: 'Test' }, figures: [] },
      pnrr: { section: 'PNRR', period: '2026', source: 'Test', title: 'Test', subtitle: withheld, headline: { value: '1 EUR', label: 'Test' }, figures: [] },
      company: { section: 'Firme', period: '2025', source: 'ANAF', title: withheld, headline: { value: '1 leu', label: 'Test' }, figures: [] },
      'legal-act': { section: 'Legislație', period: '2020', source: 'Test', kind: 'Lege', status: null, citation: 'Legea nr. 2/2020', subject: withheld, summary: null, cited: null, facts: [] },
      map: { title: withheld, image: null },
      'ins-dataset': { current: true, view: { code: 'POP107D', title: withheld, officialName: 'Test', place: 'România', siruta: null, filters: [], selection: [], unitName: null, unitWord: '', cadence: 'ANNUAL', updated: '2026-04-02', state: { kind: 'card', reason: 'Test' } } },
    }
    const pool = new ShareWorkerPool()
    for (const id of Object.keys(templates) as (keyof typeof templates)[]) {
      expect(await pool.run({ id, locale: 'ro', data: models[id] }, AbortSignal.timeout(2000))).toBeNull()
    }
    // The same INS card with a plain title draws in the worker: the null above is the guard, not a missing template.
    const insCard = { ...models['ins-dataset'], view: { ...(models['ins-dataset'] as { view: object }).view, title: 'Test' } }
    expect(Array.from((await pool.run({ id: 'ins-dataset', locale: 'ro', data: insCard as RenderMessage['data'] }, AbortSignal.timeout(2000)))?.slice(0, 4) ?? [])).toEqual([137, 80, 78, 71])
    expect(Array.from((await pool.run(message, AbortSignal.timeout(2000)))?.slice(0, 4) ?? [])).toEqual([137, 80, 78, 71])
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

describe('worker replacement', () => {
  it('limits the queue, cancels waiting and active jobs, and recovers after exit', async () => {
    let count = 0
    const spawn = () => {
      count++
      const source = count === 1 ? 'setInterval(() => {}, 1000)' :
        "require('node:worker_threads').parentPort.on('message', () => require('node:worker_threads').parentPort.postMessage(Uint8Array.of(1)))"
      return new Worker(source, { eval: true, execArgv: [] })
    }
    const pool = new ShareWorkerPool(1, 1, spawn)
    const running = new AbortController()
    const waiting = new AbortController()
    const a = pool.run(message, running.signal)
    const b = pool.run(message, waiting.signal)
    expect(await pool.run(message, waiting.signal)).toBeNull()
    waiting.abort()
    expect(await b).toBeNull()
    const c = pool.run(message, AbortSignal.timeout(1000))
    running.abort()
    expect(await a).toBeNull()
    expect(Array.from(await c ?? [])).toEqual([1])
    expect(count).toBe(2)
  })
})

it('returns the exact prebuilt PNG on saturation without invoking either main-thread drawing stage', async () => {
  const draw = vi.spyOn(renderer, 'drawPng')
  const render = vi.fn(template.render)
  const pool = new ShareWorkerPool(1, 1, () => new Worker('setInterval(() => {}, 1000)', { eval: true, execArgv: [] }))
  const controller = new AbortController()
  const held = [pool.run(message, controller.signal), pool.run(message, controller.signal)]
  try {
    const service = new ShareImageService(pool)
    const response = await service.serve({ ...base, template: { ...template, render } })
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(Buffer.from(await response.arrayBuffer()).equals(await fallback())).toBe(true)
    expect(render).not.toHaveBeenCalled()
    expect(draw).not.toHaveBeenCalled()
  } finally {
    controller.abort()
    await Promise.all(held)
    draw.mockRestore()
  }
})

it('loads the five Inter faces and the local logo once across two renders in the same worker', async () => {
  const { default: source } = await import('virtual:share-image-worker')
  const counts = new Int32Array(new SharedArrayBuffer(6 * Int32Array.BYTES_PER_ELEMENT))
  // Count successful filesystem reads inside the real renderer worker, across both asset roots.
  const instrument = `
    const fs = require('node:fs/promises')
    const counts = require('node:worker_threads').workerData
    const read = fs.readFile.bind(fs)
    const assets = ['Inter_18pt-Regular.ttf','Inter_18pt-Medium.ttf','Inter_18pt-SemiBold.ttf','Inter_18pt-Bold.ttf','Inter_18pt-ExtraBold.ttf','logo.png']
    fs.readFile = async (...args) => {
      const bytes = await read(...args)
      const idx = assets.indexOf(require('node:path').basename(String(args[0])))
      if (idx >= 0) Atomics.add(counts, idx, 1)
      return bytes
    }
  `
  const pool = new ShareWorkerPool(1, 0, () => new Worker('{' + instrument + '}' + source, { eval: true, workerData: counts, execArgv: [] }))
  for (let i = 0; i < 2; i++) {
    const bytes = await pool.run(message, AbortSignal.timeout(2500))
    expect(Array.from(bytes?.slice(0, 4) ?? [])).toEqual([137, 80, 78, 71])
  }
  expect(Array.from(counts)).toEqual([1, 1, 1, 1, 1, 1])
})

it('keeps every adapter (the API reads) out of the render worker', async () => {
  const { default: source } = await import('virtual:share-image-worker')
  // The worker only renders: no company profile read, no budget or PNRR read, no GraphQL client.
  for (const read of ['fetchPrivateCompanyProfile', 'readCompanyForShare', 'fetchExecutionGrid', 'readPnrrShareImageFacts', 'getEntityShareSnapshot', 'graphqlQuery']) {
    expect(source, read).not.toContain(read)
  }
})
