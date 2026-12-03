import { Blob as NodeBlob } from 'node:buffer'
import { createHash } from 'node:crypto'
import { readPublicAsset } from './assets'
import { ImageCache, type PngBody } from './cache'
import type { CardData, CardId } from './registry'
import { ShareWorkerPool } from './pool'
import type { ShareImageLocale, ShareTemplate } from './types'

let fallback: Promise<PngBody> | undefined

// Node's own Blob, which `Response` streams. At runtime in Node it is the global Blob; TypeScript's DOM and Node
// typings differ only in stream reader generics, hence the one cast. (Under jsdom the global Blob is jsdom's, which
// `Response` would stringify, so the Node class is named explicitly.)
const asBody = (bytes: Uint8Array<ArrayBufferLike>): PngBody => new NodeBlob([bytes as Uint8Array<ArrayBuffer>], { type: 'image/png' }) as unknown as PngBody

export function imageHeaders(seconds = 0): Record<string, string> {
  if (!seconds) return { 'content-type': 'image/png', 'cache-control': 'no-store' }
  const edge = `max-age=${seconds}, stale-while-revalidate=86400`
  return {
    'content-type': 'image/png',
    'cache-control': `public, max-age=${seconds}, s-maxage=${seconds}, stale-while-revalidate=86400`,
    'cdn-cache-control': edge,
    'cloudflare-cdn-cache-control': edge,
  }
}

export async function staticImage(request: Request) {
  const headers = imageHeaders()
  try {
    fallback ??= readPublicAsset('assets/images/share-image.png')
      .then(bytes => asBody(bytes))
      .catch(error => { fallback = undefined; throw error })
    const body = await fallback
    return new Response(request.method === 'HEAD' ? null : body, { headers })
  } catch {
    return new Response(null, { status: 503, headers })
  }
}

type Registered<Params, Id extends CardId> = ShareTemplate<Params, CardData<Id>> & { readonly id: Id }
export class ShareImageService {
  private readonly cache = new ImageCache()
  private readonly flights = new Map<string | symbol, Flight>()
  private readonly renders = new Map<string, Promise<PngBody | null>>()

  constructor(private readonly pool = new ShareWorkerPool(), private readonly deadlineMs = 2500, private readonly capacity = 3) {}

  async serve<Params, Id extends CardId>({ request, template, params, locale, seconds, memorySeconds = seconds, validateBeforeHit = false }: {
    readonly request: Request
    readonly template: Registered<Params, Id>
    readonly params: Params
    readonly locale: ShareImageLocale
    readonly seconds: number
    readonly memorySeconds?: number
    readonly validateBeforeHit?: boolean
  }): Promise<Response> {
    const version = new URL(request.url).searchParams.get('iv')
    if (version !== null && version !== String(template.version)) return staticImage(request)
    const prefix = JSON.stringify([template.id, template.version, locale])
    const key = JSON.stringify([prefix, params])
    const hit = memorySeconds && !validateBeforeHit ? this.cache.get(key) : null
    // A company request must independently pass its gate, even if an earlier render is still running.
    const admissionKey = seconds === 0 ? Symbol() : key
    const drawn = hit ? { png: hit, complete: true } : await this.singleFlight(admissionKey, request.signal, async signal => {
      const data = await template.load({ params, locale, signal })
      if (data === null || signal.aborted) return null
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
        render = this.pool.run({ id: template.id, data, locale }, signal)
          .then(bytes => bytes && asBody(bytes))
          .finally(() => this.renders.delete(renderKey))
        this.renders.set(renderKey, render)
      }
      const bytes = await render
      if (signal.aborted || !bytes) return null
      if (memorySeconds && complete) this.cache.put(imageKey, bytes, memorySeconds * 1000)
      return { png: bytes, complete }
    })
    if (!drawn) return staticImage(request)
    return new Response(request.method === 'HEAD' ? null : drawn.png, { headers: imageHeaders(drawn.complete ? seconds : 0) })
  }

  /**
   * One shared job per key. Each caller's request signal is attached: when every waiting caller has disconnected,
   * the job is aborted and its admission slot freed (Astra-high review #6).
   */
  private singleFlight(key: string | symbol, requestSignal: AbortSignal, generate: (signal: AbortSignal) => Promise<Drawn | null>): Promise<Drawn | null> {
    const pending = this.flights.get(key)
    if (pending) return this.join(pending, requestSignal)
    if (this.flights.size >= this.capacity || requestSignal.aborted) return Promise.resolve(null)

    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), this.deadlineMs)
    const expired = new Promise<null>(resolve => {
      controller.signal.addEventListener('abort', () => resolve(null), { once: true })
    })
    // Reserve admission before calling an adapter. Even an adapter ignoring abort occupies a slot until settled.
    const work = Promise.resolve()
      .then(() => generate(controller.signal))
      .catch(() => null)
      .finally(() => {
        clearTimeout(timeout)
        this.flights.delete(key)
      })
    const flight: Flight = { promise: Promise.race([work, expired]), controller, waiters: 0 }
    this.flights.set(key, flight)
    return this.join(flight, requestSignal)
  }

  private join(flight: Flight, requestSignal: AbortSignal): Promise<Drawn | null> {
    flight.waiters += 1
    const leave = () => {
      flight.waiters -= 1
      if (flight.waiters === 0) flight.controller.abort()
    }
    requestSignal.addEventListener('abort', leave, { once: true })
    return flight.promise.finally(() => requestSignal.removeEventListener('abort', leave))
  }
}

/** A drawn image and whether its data were complete (only then cacheable). */
type Drawn = { readonly png: PngBody; readonly complete: boolean }
type Flight = { readonly promise: Promise<Drawn | null>; readonly controller: AbortController; waiters: number }

export const shareImages = new ShareImageService()
