import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createKeptSideRead } from './kept-side-read'

const MINUTE = 60_000

describe('a side read kept in the server process', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it('reads once for every render inside its window, and at the same time', async () => {
    const read = vi.fn(async () => 'answer')
    const keep = createKeptSideRead<string>({ keepMs: 10 * MINUTE, maxAgeMs: 60 * MINUTE })
    expect(await Promise.all([keep('a', read), keep('a', read)])).toEqual(['answer', 'answer'])
    await vi.advanceTimersByTimeAsync(9 * MINUTE)
    expect(await keep('a', read)).toBe('answer')
    expect(read).toHaveBeenCalledTimes(1)
  })

  it('past the window answers at once from the kept read, and reads again behind it', async () => {
    let turn = 0
    const read = vi.fn(async () => `answer ${++turn}`)
    const keep = createKeptSideRead<string>({ keepMs: 10 * MINUTE, maxAgeMs: 60 * MINUTE })
    await keep('a', read)
    await vi.advanceTimersByTimeAsync(11 * MINUTE)
    expect(await keep('a', read)).toBe('answer 1')
    await vi.advanceTimersByTimeAsync(2 * MINUTE)
    await keep('a', read)
    await vi.advanceTimersByTimeAsync(1)
    expect(await keep('a', read)).toBe('answer 2')
  })

  it('a render waits for a late read 300 ms and no longer, and the next one finds the answer', async () => {
    const read = vi.fn(() => new Promise<string>((resolve) => setTimeout(() => resolve('late'), 2_000)))
    const keep = createKeptSideRead<string>({ keepMs: 10 * MINUTE, maxAgeMs: 60 * MINUTE })
    const settled = vi.fn()
    void keep('a', read).then(settled)
    await vi.advanceTimersByTimeAsync(299)
    expect(settled).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(settled).toHaveBeenCalledExactlyOnceWith(undefined)
    await vi.advanceTimersByTimeAsync(1_700)
    expect(await keep('a', read)).toBe('late')
    expect(read).toHaveBeenCalledTimes(1)
  })

  it('waits for as long as its page says, where the page sets a wait of its own, and no longer', async () => {
    const keep = createKeptSideRead<string>({ keepMs: 10 * MINUTE, maxAgeMs: 60 * MINUTE, waitMs: 2_500 })
    const slow = vi.fn()
    void keep('slow', () => new Promise((resolve) => setTimeout(() => resolve('late'), 2_000))).then(slow)
    const stuck = vi.fn()
    void keep('stuck', () => new Promise(() => undefined)).then(stuck)
    await vi.advanceTimersByTimeAsync(1_999)
    expect(slow).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(slow).toHaveBeenCalledExactlyOnceWith('late')
    await vi.advanceTimersByTimeAsync(499)
    expect(stuck).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(stuck).toHaveBeenCalledExactlyOnceWith(undefined)
  })

  it('with a wait of its own too, no render waits beside an older answer, nor for the try after a failed one', async () => {
    const keep = createKeptSideRead<string>({ keepMs: 10 * MINUTE, maxAgeMs: 60 * MINUTE, waitMs: 2_500 })
    const never = () => new Promise<string>(() => undefined)
    await keep('older', async () => 'older')
    await keep('down', () => Promise.reject(new Error('down')))
    await vi.advanceTimersByTimeAsync(11 * MINUTE)
    const settled = vi.fn()
    void Promise.all([keep('older', never), keep('down', never)]).then(settled)
    await vi.advanceTimersByTimeAsync(0)
    expect(settled).toHaveBeenCalledExactlyOnceWith(['older', undefined])
  })

  it('no render waits while an older answer is there, however slow the next read', async () => {
    const read = vi.fn<() => Promise<string>>().mockResolvedValueOnce('older').mockReturnValue(new Promise(() => undefined))
    const keep = createKeptSideRead<string>({ keepMs: 10 * MINUTE, maxAgeMs: 60 * MINUTE })
    await keep('a', read)
    await vi.advanceTimersByTimeAsync(59 * MINUTE)
    const settled = vi.fn()
    void keep('a', read).then(settled)
    await vi.advanceTimersByTimeAsync(0)
    expect(settled).toHaveBeenCalledExactlyOnceWith('older')
    expect(read).toHaveBeenCalledTimes(2)
  })

  it('an answer that is not current any more is read again at once, and stands meanwhile', async () => {
    const read = vi.fn<() => Promise<string>>().mockResolvedValueOnce('Thursday').mockResolvedValue('Friday')
    const keep = createKeptSideRead<string>({ keepMs: 10 * MINUTE, maxAgeMs: 60 * MINUTE })
    const isCurrent = (value: string) => value === 'Friday'
    await keep('a', read)
    expect(await keep('a', read, { isCurrent })).toBe('Thursday')
    await vi.advanceTimersByTimeAsync(0)
    expect(await keep('a', read, { isCurrent })).toBe('Friday')
    expect(read).toHaveBeenCalledTimes(2)
  })

  it('a read that ignores its limit is given up, and tried again', async () => {
    const read = vi.fn<() => Promise<string>>().mockReturnValueOnce(new Promise(() => undefined)).mockResolvedValue('answer')
    const keep = createKeptSideRead<string>({ keepMs: 10 * MINUTE, maxAgeMs: 60 * MINUTE })
    void keep('a', read)
    await vi.advanceTimersByTimeAsync(10_000 + MINUTE)
    void keep('a', read)
    expect(read).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(0)
    expect(await keep('a', read)).toBe('answer')
  })

  it('forgets what nobody asked for within its oldest age, its failure too: the next render is a first one', async () => {
    const keep = createKeptSideRead<string>({ keepMs: 10 * MINUTE, maxAgeMs: 20 * MINUTE })
    await keep('a', () => Promise.reject(new Error('down')))
    await vi.advanceTimersByTimeAsync(21 * MINUTE)
    const first = keep('a', () => new Promise((resolve) => setTimeout(() => resolve('answer'), 200)))
    await vi.advanceTimersByTimeAsync(200)
    expect(await first).toBe('answer')
  })

  it('a failed read is not asked again for a minute, and no later render waits for the next try', async () => {
    const read = vi.fn<() => Promise<string>>().mockRejectedValueOnce(new Error('down')).mockResolvedValue('back')
    const keep = createKeptSideRead<string>({ keepMs: 10 * MINUTE, maxAgeMs: 60 * MINUTE })
    expect(await keep('a', read)).toBeUndefined()
    expect(await keep('a', read)).toBeUndefined()
    expect(read).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(MINUTE + 1)
    expect(await keep('a', read)).toBeUndefined()
    await vi.advanceTimersByTimeAsync(1)
    expect(await keep('a', read)).toBe('back')
  })

  it('past its oldest age an answer is not served any more: the render waits for a fresh one, as at first', async () => {
    let turn = 0
    const read = vi.fn(async () => `answer ${++turn}`)
    const keep = createKeptSideRead<string>({ keepMs: 10 * MINUTE, maxAgeMs: 20 * MINUTE })
    await keep('a', read)
    await vi.advanceTimersByTimeAsync(21 * MINUTE)
    expect(await keep('a', read)).toBe('answer 2')
  })

  it('past its oldest age, while the reads fail, nothing is served, and no render waits', async () => {
    const read = vi.fn<() => Promise<string>>().mockResolvedValueOnce('answer').mockRejectedValue(new Error('down'))
    const keep = createKeptSideRead<string>({ keepMs: 10 * MINUTE, maxAgeMs: 20 * MINUTE })
    await keep('a', read)
    await vi.advanceTimersByTimeAsync(11 * MINUTE)
    expect(await keep('a', read)).toBe('answer')
    await vi.advanceTimersByTimeAsync(10 * MINUTE)
    expect(await keep('a', read)).toBeUndefined()
    const slow = keep('a', () => new Promise(() => undefined))
    await vi.advanceTimersByTimeAsync(0)
    expect(await slow).toBeUndefined()
  })

  it('an answer that is not whole counts as a failed read', async () => {
    const read = vi.fn(async (): Promise<readonly string[]> => [])
    const keep = createKeptSideRead<readonly string[]>({ keepMs: 10 * MINUTE, maxAgeMs: 60 * MINUTE, isWhole: (list) => list.length > 0 })
    expect(await keep('a', read)).toBeUndefined()
    expect(await keep('a', read)).toBeUndefined()
    expect(read).toHaveBeenCalledTimes(1)
  })

  it('bounds the answers it keeps: the one asked for longest ago goes first', async () => {
    const read = vi.fn(async () => 'answer')
    const keep = createKeptSideRead<string>({ keepMs: 10 * MINUTE, maxAgeMs: 60 * MINUTE, maxKeys: 2 })
    for (const key of ['a', 'b', 'a', 'c']) await keep(key, read)
    expect(read).toHaveBeenCalledTimes(3)
    expect(await keep('a', read)).toBe('answer')
    expect(read).toHaveBeenCalledTimes(3)
    expect(await keep('b', read)).toBe('answer')
    expect(read).toHaveBeenCalledTimes(4)
  })

  it('gives each read a limit of its own, and never a reader\'s signal', async () => {
    const signals: (AbortSignal | undefined)[] = []
    const keep = createKeptSideRead<string>({ keepMs: 10 * MINUTE, maxAgeMs: 60 * MINUTE })
    void keep('a', (signal) => {
      signals.push(signal)
      return new Promise(() => undefined)
    })
    expect(signals[0]?.aborted).toBe(false)
    await vi.advanceTimersByTimeAsync(10_000)
    expect(signals[0]?.aborted).toBe(true)
  })
})
