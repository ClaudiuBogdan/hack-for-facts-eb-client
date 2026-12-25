import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createBoundedRead } from './bounded-read'
import { InFlightBusyError } from './in-flight-cap'

const never = () => new Promise<string>(() => undefined)

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

it('ends a read at its limit, tells it so, and gives its place back whatever the read does', async () => {
  const bounded = createBoundedRead('test', { atOnce: 1, limitMs: 10_000 })
  let signal: AbortSignal | undefined
  const stuck = bounded((given) => {
    signal = given
    return never()
  })
  const ended = expect(stuck).rejects.toMatchObject({ name: 'TimeoutError' })
  await expect(bounded(async () => 'refused')).rejects.toBeInstanceOf(InFlightBusyError)
  await vi.advanceTimersByTimeAsync(9_999)
  expect(signal?.aborted).toBe(false)
  await vi.advanceTimersByTimeAsync(1)
  await ended
  expect(signal?.aborted).toBe(true)
  expect(await bounded(async () => 'read')).toBe('read')
})

it('gives the place back after an answer and after a failure', async () => {
  const bounded = createBoundedRead('test', { atOnce: 1, limitMs: 10_000 })
  expect(await bounded(async () => 'one')).toBe('one')
  await expect(bounded(async () => Promise.reject(new Error('offline')))).rejects.toThrow('offline')
  expect(await bounded(async () => 'two')).toBe('two')
})
