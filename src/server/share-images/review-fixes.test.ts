// Fixes from the Astra-high engine review (3 Dec 2026), each pinned before its fix.
import { Blob } from 'node:buffer'
import { describe, expect, it, vi } from 'vitest'
import { handlePnrrShareImageRequest } from '../handlers/pnrr-share-image'
import { templates } from './registry'
import { ShareWorkerPool } from './pool'
import { ShareImageService, staticImage } from './service'

const data = { complete: true, period: '2025', spending: '12 lei', spendingNote: 'pe locuitor', revenue: null, balance: null, interest: null, uses: [] }
const template = { id: 'national-budget' as const, version: 1, render: templates['national-budget'].render, load: async () => data }
const png = new Uint8Array(169_000).fill(7)

/** Captures what each Response is built from, without changing what it does. */
function spyOnResponseBodies(): { readonly bodies: unknown[]; readonly restore: () => void } {
  const Original = globalThis.Response
  const bodies: unknown[] = []
  const Spy = function (this: unknown, body?: BodyInit | null, init?: ResponseInit) {
    bodies.push(body)
    return new Original(body, init)
  } as unknown as typeof Response
  Object.setPrototypeOf(Spy, Original)
  globalThis.Response = Spy
  return { bodies, restore: () => { globalThis.Response = Original } }
}

describe('review #2: PNRR release ids are checked before admission', () => {
  it('serves the static image for a malformed release without reading', async () => {
    const readFacts = vi.fn(async () => null)
    const response = await handlePnrrShareImageRequest(new Request('https://example.test/pnrr/share-image.png?release=bad%2Fid'), { readFacts })
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(readFacts).not.toHaveBeenCalled()
  })
})

describe('review #4: responses stream one shared Blob instead of copying bytes per caller', () => {
  it('builds custom and static responses from Blobs', async () => {
    const pool = new ShareWorkerPool()
    vi.spyOn(pool, 'run').mockResolvedValue(png)
    const engine = new ShareImageService(pool)
    const spy = spyOnResponseBodies()
    try {
      const request = new Request('https://example.test/national-budget/share-image.png')
      await Promise.all(Array.from({ length: 4 }, () => engine.serve({ request, template, params: {}, locale: 'ro', seconds: 60 })))
      await staticImage(request)
      expect(spy.bodies.length).toBe(5)
      for (const body of spy.bodies) expect(body).toBeInstanceOf(Blob)
    } finally {
      spy.restore()
    }
  })
})

describe('review #6: a flight whose callers all disconnected frees its admission slot', () => {
  it('aborts the work when every waiting request aborts', async () => {
    let seen: AbortSignal | undefined
    const slow = { ...template, load: (input: { readonly signal: AbortSignal }) => { seen = input.signal; return new Promise<null>(() => {}) } }
    const engine = new ShareImageService(new ShareWorkerPool(), 60_000, 3)
    const client = new AbortController()
    const request = new Request('https://example.test/national-budget/share-image.png?an=2024', { signal: client.signal })
    const pending = engine.serve({ request, template: slow, params: { year: 2024 }, locale: 'ro', seconds: 60 })
    await vi.waitFor(() => expect(seen).toBeDefined())
    client.abort()
    await vi.waitFor(() => expect(seen?.aborted).toBe(true))
    const response = await pending
    expect(response.headers.get('cache-control')).toBe('no-store')
  })
})
