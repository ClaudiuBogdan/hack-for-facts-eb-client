import { describe, expect, it, vi } from 'vitest'

/** A reader who leaves while the page loads is no error of the server's; a page that fails for one who waits still is. */
vi.mock('@tanstack/react-start/server', () => ({
  // As Start does: the request's end rejects the render with its reason, and so does anything the render throws.
  createStartHandler: () => (request: Request) =>
    new Promise<Response>((_resolve, reject) => {
      if (new URL(request.url).pathname === '/fails') reject(new Error('render failed'))
      request.signal.addEventListener('abort', () => reject(request.signal.reason))
    }),
  defaultStreamHandler: vi.fn(),
}))
vi.mock('@/lib/i18n-server-catalogs', () => ({ installServerCatalogs: () => undefined }))
vi.mock('@/lib/i18n-request-scope', () => ({ installRequestScopedI18n: () => undefined, runWithRequestI18n: <T,>(callback: () => T) => callback() }))

const server = (await import('./server')).default
const ask = (path: string, signal?: AbortSignal) =>
  (server.fetch as unknown as (request: Request) => Promise<Response>)(new Request(`https://transparenta.eu${path}`, { signal }))

describe('src/server.ts, a reader who leaves', () => {
  it('ends the request quietly when the reader has left', async () => {
    const reader = new AbortController()
    const answer = ask('/entities/4305857', reader.signal)
    reader.abort(new Error('aborted'))
    expect((await answer).status).toBe(499)
  })

  it('still reports a page that fails for a reader who waits', async () => {
    await expect(ask('/fails', new AbortController().signal)).rejects.toThrow('render failed')
  })
})
