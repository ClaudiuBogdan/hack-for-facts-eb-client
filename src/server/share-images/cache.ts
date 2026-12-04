/**
 * A rendered image as the service keeps and serves it. A Blob is immutable, and `new Response(blob)` streams it
 * rather than copying its bytes on the request thread, so one cached image can answer any number of callers
 * (Astra-high review #4).
 */
export type PngBody = Blob

export class ImageCache {
  private readonly entries = new Map<string, { body: PngBody; expires: number }>()
  private size = 0

  constructor(private readonly byteLimit = 16 * 1024 * 1024, private readonly entryLimit = 128) {}

  get(key: string): PngBody | null {
    const hit = this.entries.get(key)
    if (!hit) return null
    this.entries.delete(key)
    if (hit.expires <= Date.now()) {
      this.size -= hit.body.size
      return null
    }
    this.entries.set(key, hit)
    return hit.body
  }

  put(key: string, body: PngBody, ttlMs: number): void {
    const old = this.entries.get(key)
    if (old) {
      this.entries.delete(key)
      this.size -= old.body.size
    }
    if (body.size > this.byteLimit) return
    this.entries.set(key, { body, expires: Date.now() + ttlMs })
    this.size += body.size
    while (this.size > this.byteLimit || this.entries.size > this.entryLimit) {
      const [oldKey, item] = this.entries.entries().next().value!
      this.entries.delete(oldKey)
      this.size -= item.body.size
    }
  }
}
