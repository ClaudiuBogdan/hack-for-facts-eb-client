import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createTurns } from './in-turn'

/** Each read noted when it starts, and ended by the test. */
function reads() {
  const started: string[] = []
  const ends = new Map<string, { readonly resolve: (value: string) => void; readonly reject: (error: Error) => void }>()
  const read = (name: string) => () => {
    started.push(name)
    return new Promise<string>((resolve, reject) => ends.set(name, { resolve, reject }))
  }
  return { started, read, ends }
}
const live = () => new AbortController().signal
const after = (ms: number) => vi.advanceTimersByTimeAsync(ms)

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0.5)
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('createTurns', () => {
  it('asks nothing at once, then one read at a time, in the order they came', async () => {
    const { inTurn } = createTurns()
    const { started, read, ends } = reads()
    const answers = Promise.all(['a', 'b', 'c'].map((name) => inTurn(read(name), live())))
    await after(2_400)
    expect(started).toEqual([])
    await after(200)
    expect(started).toEqual(['a'])
    await after(60_000)
    expect(started).toEqual(['a'])
    ends.get('a')!.resolve('A')
    await after(0)
    expect(started).toEqual(['a', 'b'])
    ends.get('b')!.resolve('B')
    await after(0)
    ends.get('c')!.resolve('C')
    expect(await answers).toEqual(['A', 'B', 'C'])
  })

  it('waits longer after each failure, and as at first after an answer', async () => {
    const { inTurn } = createTurns()
    const { started, read, ends } = reads()
    const settled = Promise.allSettled(['a', 'b', 'c', 'd'].map((name) => inTurn(read(name), live())))
    await after(2_500)
    ends.get('a')!.reject(new Error('late'))
    await after(1_999)
    expect(started).toEqual(['a'])
    await after(1)
    ends.get('b')!.reject(new Error('late'))
    await after(3_999)
    expect(started).toEqual(['a', 'b'])
    await after(1)
    ends.get('c')!.resolve('C')
    await after(0)
    ends.get('d')!.resolve('D')
    expect((await settled).map((result) => result.status)).toEqual(['rejected', 'rejected', 'fulfilled', 'fulfilled'])
    expect(started).toEqual(['a', 'b', 'c', 'd'])
  })

  it('lets a reader who asks again after the pause wait for nothing', async () => {
    const { inTurn } = createTurns()
    const { started, read, ends } = reads()
    const first = inTurn(read('a'), live())
    const failed = expect(first).rejects.toThrow('late')
    await after(2_500)
    ends.get('a')!.reject(new Error('late'))
    await failed
    await after(2_000)
    void inTurn(read('again'), live())
    await after(0)
    expect(started).toEqual(['a', 'again'])
  })

  it('never asks for a reader who left, whose going holds up no one', async () => {
    const { inTurn } = createTurns()
    const { started, read, ends } = reads()
    const leaving = new AbortController()
    const left = Promise.allSettled([inTurn(read('a'), leaving.signal)])
    void inTurn(read('b'), live())
    await after(1_000)
    leaving.abort()
    expect((await left)[0]).toMatchObject({ status: 'rejected' })
    await after(1_500)
    expect(started).toEqual(['b'])
    ends.get('b')!.resolve('B')
    const gone = await Promise.allSettled([inTurn(read('c'), leaving.signal)])
    expect(gone[0]).toMatchObject({ status: 'rejected' })
    expect(started).toEqual(['b'])
  })
  it('released, asks at once for what still waits, and once only for what was asked', async () => {
    const { inTurn, release } = createTurns()
    const { started, read, ends } = reads()
    const leaving = new AbortController()
    const answers = Promise.allSettled([inTurn(read('a'), live()), inTurn(read('b'), leaving.signal), inTurn(read('c'), live())])
    await after(2_500)
    expect(started).toEqual(['a'])
    leaving.abort()
    release()
    await after(0)
    expect(started).toEqual(['a', 'c'])
    expect(vi.getTimerCount()).toBe(0)
    void inTurn(read('d'), live())
    await after(0)
    expect(started).toEqual(['a', 'c', 'd'])
    for (const name of ['a', 'c']) ends.get(name)!.resolve(name)
    expect((await answers).map((result) => result.status)).toEqual(['fulfilled', 'rejected', 'fulfilled'])
  })
  it('released while the first read still pauses, asks it at once and leaves no timer', async () => {
    const { inTurn, release } = createTurns()
    const { started, read } = reads()
    void inTurn(read('a'), live())
    await after(1_000)
    expect([started, vi.getTimerCount()]).toEqual([[], 1])
    release()
    await after(0)
    expect([started, vi.getTimerCount()]).toEqual([['a'], 0])
  })
  it('released, asks nothing for a reader who leaves in the same moment', async () => {
    const { inTurn, release } = createTurns()
    const { started, read } = reads()
    const leaving = new AbortController()
    const left = Promise.allSettled([inTurn(read('a'), leaving.signal)])
    await after(1_000)
    release()
    leaving.abort()
    expect((await left)[0]).toMatchObject({ status: 'rejected' })
    expect(started).toEqual([])
  })
})
