import { describe, expect, it } from 'vitest'
import { createInFlightCap, InFlightBusyError, perPodInFlight } from './in-flight-cap'

describe('createInFlightCap', () => {
  it('starts no read past the bound, and frees a slot when a read settles either way', async () => {
    const cap = createInFlightCap('test read', 2)
    const opened: (() => void)[] = []
    const hold = () => new Promise<string>((resolve) => opened.push(() => resolve('done')))
    let started = 0
    const start = () => {
      started += 1
      return hold()
    }
    const a = cap(start)
    const b = cap(start)
    await expect(cap(start)).rejects.toBeInstanceOf(InFlightBusyError)
    expect(started).toBe(2)
    opened[0]!()
    await expect(a).resolves.toBe('done')
    await expect(cap(() => Promise.reject(new Error('down')))).rejects.toThrow('down')
    const c = cap(start)
    expect(started).toBe(3)
    // One slot refilled while the other is still held: full again.
    await expect(cap(start)).rejects.toBeInstanceOf(InFlightBusyError)
    expect(started).toBe(3)
    opened[1]!()
    opened[2]!()
    await expect(b).resolves.toBe('done')
    await expect(c).resolves.toBe('done')
  })

  it('frees the slot of a read that throws before it returns a promise', async () => {
    const cap = createInFlightCap('test read', 1)
    await expect(
      cap(() => {
        throw new Error('sync')
      }),
    ).rejects.toThrow('sync')
    await expect(cap(() => Promise.resolve('next'))).resolves.toBe('next')
  })

  it('names the read it refused', async () => {
    const cap = createInFlightCap('contract supplier ranking', 0)
    await expect(cap(() => Promise.resolve(1))).rejects.toThrow('contract supplier ranking: too many reads in flight')
  })
})

describe('perPodInFlight', () => {
  it('gives one in production, whose pods scale to eight, and two elsewhere', () => {
    expect(perPodInFlight('production')).toBe(1)
    expect(perPodInFlight('development')).toBe(2)
    expect(perPodInFlight('test')).toBe(2)
  })
})
