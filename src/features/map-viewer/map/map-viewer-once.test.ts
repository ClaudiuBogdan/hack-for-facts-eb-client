import { describe, expect, it, vi } from 'vitest'
import { onceUntilRejected } from './map-viewer-once'

describe('onceUntilRejected', () => {
  it('runs the load once and hands every caller the same promise', async () => {
    const load = vi.fn(async () => 'registered')
    const register = onceUntilRejected(load)
    const first = register()
    expect(register()).toBe(first)
    await expect(first).resolves.toBe('registered')
    await register()
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('runs it again after a failure, which is not kept for the session (Astra r2 7)', async () => {
    const load = vi.fn<() => Promise<string>>().mockRejectedValueOnce(new Error('chunk failed')).mockResolvedValue('registered')
    const register = onceUntilRejected(load)
    await expect(register()).rejects.toThrow('chunk failed')
    await expect(register()).resolves.toBe('registered')
    await register()
    expect(load).toHaveBeenCalledTimes(2)
  })
})
