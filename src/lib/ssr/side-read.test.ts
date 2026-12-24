import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SIDE_READ_DEADLINE_MS, sideRead } from './side-read'
import { withDeadline } from './deadline-signal'

const never = () => new Promise<string>(() => undefined)

describe('a read the page can do without', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('gives its answer, and nothing when it fails', async () => {
    await expect(sideRead(async () => 'read', undefined, { isServer: true })).resolves.toBe('read')
    await expect(sideRead(async () => Promise.reject(new Error('down')), undefined, { isServer: true })).resolves.toBeUndefined()
  })

  it('gives nothing once its own limit has passed on the server, long before the page’s, whether or not the read can be stopped', async () => {
    let limit: AbortSignal | undefined
    const reading = sideRead((signal) => ((limit = signal), never()), withDeadline(undefined, 6_000), { isServer: true })
    await vi.advanceTimersByTimeAsync(SIDE_READ_DEADLINE_MS)
    await expect(reading).resolves.toBeUndefined()
    expect(limit?.aborted).toBe(true)
  })

  it('gives nothing when the page’s own limit comes first: a read that started late is no reason to lose the page', async () => {
    const reading = sideRead(never, withDeadline(undefined, 1_000), { isServer: true })
    await vi.advanceTimersByTimeAsync(1_000)
    await expect(reading).resolves.toBeUndefined()
  })

  it('fails when the reader left', async () => {
    const reader = new AbortController()
    const reading = sideRead(never, reader.signal, { isServer: true })
    const outcome = expect(reading).rejects.toMatchObject({ name: 'AbortError' })
    reader.abort()
    await outcome
  })

  it('has no limit in the browser, where the page is already on the screen', async () => {
    const settled = vi.fn()
    void sideRead(never, undefined, { isServer: false }).then(settled)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(settled).not.toHaveBeenCalled()
  })
})
