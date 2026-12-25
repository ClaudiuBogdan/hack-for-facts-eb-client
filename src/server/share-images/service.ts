import { Blob as NodeBlob } from 'node:buffer'
import { createHash } from 'node:crypto'
import { readPublicAsset } from './assets'
import { ImageCache, type PngBody } from './cache'
import type { CardData, CardId } from './registry'
import { imageLocale } from './locale'
import { ShareWorkerPool } from './pool'
import type { ShareImageFallback, ShareImageLocale, ShareTemplate } from './types'

const GENERAL_PICTURE = 'assets/images/share-image.png'
const RETRY_AFTER_SECONDS = 10
/** A crawler waits "a few seconds" at most (Facebook); the gateway in front of the site sets no shorter limit. */
const DEADLINE_MS = 3500
const pictures = new Map<string, Promise<PngBody>>()

// Node's own Blob, which `Response` streams. At runtime in Node it is the global Blob; TypeScript's DOM and Node
// typings differ only in stream reader generics, hence the one cast. (Under jsdom the global Blob is jsdom's, which
// `Response` would stringify, so the Node class is named explicitly.)
const asBody = (bytes: Uint8Array<ArrayBufferLike>): PngBody => new NodeBlob([bytes as Uint8Array<ArrayBuffer>], { type: 'image/png' }) as unknown as PngBody

/** `stale`: how long an old picture may still be served while a new one is made. */
export function imageHeaders(seconds = 0, stale = 86400): Record<string, string> {
  if (!seconds) return { 'content-type': 'image/png', 'cache-control': 'no-store' }
  const edge = `max-age=${seconds}, stale-while-revalidate=${stale}`
  return {
    'content-type': 'image/png',
    'cache-control': `public, max-age=${seconds}, s-maxage=${seconds}, stale-while-revalidate=${stale}`,
    'cdn-cache-control': edge,
    'cloudflare-cdn-cache-control': edge,
  }
}

/** A ready-made picture, read once. A read that fails is tried again by the next request. */
function picture(asset: string): Promise<PngBody> {
  const kept = pictures.get(asset)
  if (kept) return kept
  const read = readPublicAsset(asset).then(asBody)
  pictures.set(asset, read)
  read.catch(() => pictures.delete(asset))
  return read
}

/**
 * The kind's fallback picture in the language of the address, or the general one: kept by no cache. `busy`: the card could
 * not be read or made in time, and the same request may get it later. It is answered as 503, so that nobody keeps the fallback as
 * this page's picture: Facebook, for one, keeps an image by its address until the address changes.
 */
export async function staticImage(request: Request, kind?: { readonly id: string; readonly fallback?: ShareImageFallback }, { busy = false } = {}) {
  const headers = { ...imageHeaders(), ...(busy ? { 'retry-after': String(RETRY_AFTER_SECONDS) } : {}) }
  try {
    const own = kind?.fallback?.[imageLocale(new URL(request.url).searchParams)]
    const body = await (own ? picture(own).catch(() => picture(GENERAL_PICTURE)) : picture(GENERAL_PICTURE))
    return new Response(request.method === 'HEAD' ? null : body, { status: busy ? 503 : 200, headers })
  } catch {
    // No picture at all: a fault of this server, never to be taken for „busy" (http-error-log.ts counts those apart).
    return new Response(null, { status: 500, headers })
  }
}

/** One job for several callers. It is given up only when every caller has left. */
type Shared<T> = { readonly promise: Promise<T>; readonly controller: AbortController; waiters: number }

function join<T>(job: Shared<T>, caller: AbortSignal): Promise<T> {
  job.waiters += 1
  const leave = () => {
    job.waiters -= 1
    if (job.waiters === 0) job.controller.abort()
  }
  if (caller.aborted) leave()
  else caller.addEventListener('abort', leave, { once: true })
  return job.promise.finally(() => caller.removeEventListener('abort', leave))
}

/** A drawn image and whether its data were complete (only then cacheable). */
type Drawn = { readonly png: PngBody; readonly complete: boolean }
/** The image; null when the page has none (closed, not found, nothing to draw); 'busy' when that could not be found out or drawn. */
type Outcome = Drawn | null | 'busy'
type Registered<Params, Id extends CardId> = ShareTemplate<Params, CardData<Id>> & { readonly id: Id }

export class ShareImageService {
  private readonly cache = new ImageCache()
  private readonly flights = new Map<string | symbol, Shared<Outcome>>()
  private readonly renders = new Map<string, Shared<PngBody | null | 'busy'>>()
  private readonly queue: (() => void)[] = []
  private atWork = 0

  /**
   * - `capacity`: the cards being made or waiting at one time; the next one is refused.
   * - `places`: how many of them read and draw at once. Reads and models are work of the thread that renders the pages.
   */
  constructor(private readonly pool = new ShareWorkerPool(), private readonly deadlineMs = DEADLINE_MS, private readonly capacity = 60, private readonly places = 8) {}

  async serve<Params, Id extends CardId>({ request, template, params, locale, seconds, staleSeconds, memorySeconds = seconds, validateBeforeHit = false }: {
    readonly request: Request
    readonly template: Registered<Params, Id>
    readonly params: Params
    readonly locale: ShareImageLocale
    readonly seconds: number
    readonly staleSeconds?: number
    readonly memorySeconds?: number
    readonly validateBeforeHit?: boolean
  }): Promise<Response> {
    const version = new URL(request.url).searchParams.get('iv')
    if (version !== null && version !== String(template.version)) return staticImage(request, template)
    const prefix = JSON.stringify([template.id, template.version, locale])
    const key = JSON.stringify([prefix, params])
    const hit = memorySeconds && !validateBeforeHit ? this.cache.get(key) : null
    // A company request must independently pass its gate, even if an earlier render is still running.
    const admissionKey = seconds === 0 ? Symbol() : key
    const outcome = hit ? { png: hit, complete: true } : await this.singleFlight(admissionKey, request.signal, async signal => {
      const data = await template.load({ params, locale, signal })
      if (signal.aborted) return 'busy'
      if (data === null) return null
      // Only an image of complete data is kept or shared at the edge (only such images are in the memory cache).
      const complete = template.complete?.(data) ?? true
      const imageKey = validateBeforeHit
        ? prefix + createHash('sha256').update(JSON.stringify(data)).digest('hex')
        : key
      if (memorySeconds && validateBeforeHit && complete) {
        const cached = this.cache.get(imageKey)
        if (cached) return { png: cached, complete }
      }
      // A partial render is never shared with a complete load of the same key (nor the other way round).
      const renderKey = complete ? imageKey : `${imageKey}|partial`
      let render = this.renders.get(renderKey)
      if (!render) {
        const controller = new AbortController()
        const promise = this.pool.run({ id: template.id, data, locale }, controller.signal)
          .then(drawing => {
            if (drawing === null || drawing === 'busy') return drawing
            const body = asBody(drawing)
            // Kept even if its callers have left meanwhile: they may ask again.
            if (memorySeconds && complete) this.cache.put(imageKey, body, memorySeconds * 1000)
            return body
          })
          .finally(() => this.renders.delete(renderKey))
        render = { promise, controller, waiters: 0 }
        this.renders.set(renderKey, render)
      }
      const png = await join(render, signal)
      return png === null || png === 'busy' ? png : { png, complete }
    })
    if (outcome === null || outcome === 'busy') return staticImage(request, template, { busy: outcome === 'busy' })
    return new Response(request.method === 'HEAD' ? null : outcome.png, { headers: imageHeaders(outcome.complete ? seconds : 0, staleSeconds) })
  }

  /** One shared job per key, admitted at once or refused, and answered within the deadline, its wait for a place included. */
  private singleFlight(key: string | symbol, caller: AbortSignal, generate: (signal: AbortSignal) => Promise<Outcome>): Promise<Outcome> {
    const pending = this.flights.get(key)
    if (pending) return join(pending, caller)
    if (this.flights.size >= this.capacity || caller.aborted) return Promise.resolve('busy')

    const controller = new AbortController()
    const { signal } = controller
    const timeout = setTimeout(() => controller.abort(new DOMException('The picture is late', 'TimeoutError')), this.deadlineMs)
    const expired = new Promise<'busy'>(resolve => signal.addEventListener('abort', () => resolve('busy'), { once: true }))
    // Even an adapter ignoring abort occupies its place until settled.
    const work = this.place(signal)
      .then(mine => mine ? generate(signal).finally(() => this.leavePlace()) : 'busy')
      // A read that failed says nothing about the page: its next crawler asks again.
      .catch(() => 'busy' as const)
      .finally(() => {
        clearTimeout(timeout)
        this.flights.delete(key)
      })
    const flight: Shared<Outcome> = { promise: Promise.race([work, expired]), controller, waiters: 0 }
    this.flights.set(key, flight)
    return join(flight, caller)
  }

  /** Waits for a place at work, first come first served. False when the job was given up before its turn. */
  private place(signal: AbortSignal): Promise<boolean> {
    if (this.atWork < this.places) {
      this.atWork += 1
      return Promise.resolve(true)
    }
    return new Promise(resolve => {
      const begin = () => {
        signal.removeEventListener('abort', giveUp)
        this.atWork += 1
        resolve(true)
      }
      const giveUp = () => {
        this.queue.splice(this.queue.indexOf(begin), 1)
        resolve(false)
      }
      signal.addEventListener('abort', giveUp, { once: true })
      this.queue.push(begin)
    })
  }

  private leavePlace() {
    this.atWork -= 1
    this.queue.shift()?.()
  }
}

/**
 * One drawing process for all cards. The numbers come from bursts of 200 different cards on a built server with four
 * processors and an API of 0.2 s: eight places keep the process busy, and it draws about 60 cards within the deadline.
 */
const pool = new ShareWorkerPool()
export const shareImages = new ShareImageService(pool, DEADLINE_MS, 60, 8)
/** Maps wait in a queue of their own: each takes 46 ms of the pages' thread, six times as much as any other card. */
export const mapImages = new ShareImageService(pool, DEADLINE_MS, 15, 2)
