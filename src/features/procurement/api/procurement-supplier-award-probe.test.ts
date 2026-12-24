import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SupplierAwardsAnswer } from './procurement-supplier-awards'

vi.mock('./procurement-supplier-awards', () => ({ fetchSupplierHasAwards: vi.fn() }))

const { AwardProbeBusyError, AwardProbeDroppedError, createAwardProbe, probeInFlight } = await import('./procurement-supplier-award-probe')

const S1 = '2026-11-28T09:00:00Z'
const S2 = '2026-11-30T16:00:00Z'
const HOUR = 60 * 60 * 1000

/** A read whose answers the test settles by hand. */
function deferredRead() {
  const pending = new Map<string, { resolve: (value: SupplierAwardsAnswer) => void; reject: (error: unknown) => void }[]>()
  const read = vi.fn(
    (cui: string) =>
      new Promise<SupplierAwardsAnswer>((resolve, reject) => {
        pending.set(cui, [...(pending.get(cui) ?? []), { resolve, reject }])
      }),
  )
  const settle = async (cui: string, outcome: SupplierAwardsAnswer | Error) => {
    // The read starts a tick after the probe is asked.
    await Promise.resolve()
    const waiting = pending.get(cui)?.shift()
    if (!waiting) throw new Error(`no read pending for ${cui}`)
    if (outcome instanceof Error) waiting.reject(outcome)
    else waiting.resolve(outcome)
  }
  return { read, settle }
}

const yes = (dataAsOf: string | null = S1): SupplierAwardsAnswer => ({ awarded: true, dataAsOf })
const no = (dataAsOf: string | null = S1): SupplierAwardsAnswer => ({ awarded: false, dataAsOf })

const WAIT = 1_000

function setup({ inFlight = 2, maxWaiting = 2 }: { readonly inFlight?: number; readonly maxWaiting?: number } = {}) {
  let clock = 0
  const { read, settle } = deferredRead()
  const probe = createAwardProbe({ read, ttlMs: HOUR, inFlight, maxWaiting, waitMs: WAIT, maxEntries: 10, now: () => clock })
  return { probe, read, settle, advance: (ms: number) => (clock += ms) }
}

afterEach(() => {
  vi.useRealTimers()
})

describe('createAwardProbe', () => {
  it('keeps an answer per code under the hour, and shares one read among concurrent renders of a code', async () => {
    const { probe, read, settle } = setup()
    const first = probe('14837428')
    const second = probe('14837428')
    await settle('14837428', yes())
    await expect(first).resolves.toBe(true)
    await expect(second).resolves.toBe(true)
    await expect(probe('14837428')).resolves.toBe(true)
    expect(read).toHaveBeenCalledTimes(1)
  })

  it('serves nothing past the hour: the code is read again, and waits for it', async () => {
    const { probe, read, settle, advance } = setup()
    const first = probe('14837428')
    await settle('14837428', yes())
    await first
    advance(HOUR)
    const again = probe('14837428')
    expect(read).toHaveBeenCalledTimes(1)
    await settle('14837428', no())
    await expect(again).resolves.toBe(false)
    expect(read).toHaveBeenCalledTimes(2)
  })

  it('drops every answer of an older snapshot once any answer names a newer one; a refusal goes with its snapshot', async () => {
    const { probe, read, settle } = setup()
    const a = probe('1001')
    await settle('1001', yes(S1))
    await a
    // A refusal names no snapshot: kept under the newest seen.
    const refused = probe('1002')
    await settle('1002', no(null))
    await expect(refused).resolves.toBe(false)
    await expect(probe('1002')).resolves.toBe(false)
    expect(read).toHaveBeenCalledTimes(2)
    // Another code's answer names the refill's snapshot.
    const b = probe('1003')
    await settle('1003', no(S2))
    await b
    const aAgain = probe('1001')
    const refusedAgain = probe('1002')
    expect(read).toHaveBeenCalledTimes(3)
    await settle('1001', no(S2))
    await settle('1002', yes(S2))
    await expect(aAgain).resolves.toBe(false)
    await expect(refusedAgain).resolves.toBe(true)
    expect(read).toHaveBeenCalledTimes(5)
  })

  it('uses an answer older than the newest snapshot seen once, without keeping it', async () => {
    const { probe, read, settle } = setup()
    const a = probe('1001')
    await settle('1001', yes(S2))
    await a
    const lagging = probe('1002')
    await settle('1002', yes(S1))
    await expect(lagging).resolves.toBe(true)
    const again = probe('1002')
    await settle('1002', yes(S2))
    await again
    expect(read).toHaveBeenCalledTimes(3)
  })

  it('never keeps a failure or a timeout, nor takes it for a no', async () => {
    const { probe, read, settle } = setup()
    const failed = probe('9813902')
    await settle('9813902', new Error('deadline'))
    await expect(failed).rejects.toThrow('deadline')
    const again = probe('9813902')
    await settle('9813902', yes())
    await expect(again).resolves.toBe(true)
    expect(read).toHaveBeenCalledTimes(2)
  })

  it('never runs more reads than the cap: a code past it waits its turn, first come first served', async () => {
    const { probe, read, settle } = setup({ inFlight: 1 })
    const a = probe('1001')
    const b = probe('1002')
    const c = probe('1003')
    // A code already in flight is shared: it takes no place of its own.
    const sharedA = probe('1001')
    await Promise.resolve()
    expect(read.mock.calls).toEqual([['1001']])
    await settle('1001', yes())
    await expect(a).resolves.toBe(true)
    await expect(sharedA).resolves.toBe(true)
    expect(read.mock.calls).toEqual([['1001'], ['1002']])
    await settle('1002', no())
    await expect(b).resolves.toBe(false)
    expect(read.mock.calls).toEqual([['1001'], ['1002'], ['1003']])
    await settle('1003', yes())
    await expect(c).resolves.toBe(true)
  })

  it('shares one place in the line among the askers of a code', async () => {
    const { probe, read, settle } = setup({ inFlight: 1, maxWaiting: 1 })
    const a = probe('1001')
    const b = probe('1002')
    const alsoB = probe('1002')
    await settle('1001', yes())
    await a
    await settle('1002', yes())
    await expect(b).resolves.toBe(true)
    await expect(alsoB).resolves.toBe(true)
    expect(read).toHaveBeenCalledTimes(2)
  })

  it('refuses at once, as busy, a code that finds the line full, and takes it once a place is free', async () => {
    const { probe, read, settle } = setup({ inFlight: 1, maxWaiting: 1 })
    const a = probe('1001')
    const b = probe('1002')
    await expect(probe('1003')).rejects.toBeInstanceOf(AwardProbeBusyError)
    await settle('1001', yes())
    await a
    const c = probe('1003')
    await settle('1002', yes())
    await b
    await settle('1003', no())
    await expect(c).resolves.toBe(false)
    expect(read).toHaveBeenCalledTimes(3)
  })

  it('refuses, as busy, a code whose turn did not come in time: it is not read, and its place is free', async () => {
    vi.useFakeTimers()
    const { probe, read, settle } = setup({ inFlight: 1, maxWaiting: 1 })
    const a = probe('1001')
    const late = expect(probe('1002')).rejects.toBeInstanceOf(AwardProbeBusyError)
    await vi.advanceTimersByTimeAsync(WAIT)
    await late
    const c = probe('1003')
    await settle('1001', yes())
    // Only the wait has a limit: a read under way is waited for, however long the wait before it.
    await expect(a).resolves.toBe(true)
    await vi.advanceTimersByTimeAsync(WAIT)
    await settle('1003', yes())
    await expect(c).resolves.toBe(true)
    expect(read.mock.calls).toEqual([['1001'], ['1003']])
  })

  it('frees the place of a reader who left the line, unless another waits for the same code', async () => {
    const { probe, read, settle } = setup({ inFlight: 1, maxWaiting: 1 })
    const a = probe('1001')
    const reader = new AbortController()
    const other = new AbortController()
    const left = probe('1002', reader.signal)
    const stays = probe('1002', other.signal)
    reader.abort(new Error('left'))
    await expect(left).rejects.toThrow('left')
    // The other still waits: the line is full.
    await expect(probe('1003')).rejects.toBeInstanceOf(AwardProbeBusyError)
    other.abort(new Error('left too'))
    await expect(stays).rejects.toThrow('left too')
    const c = probe('1003')
    await settle('1001', yes())
    await a
    await settle('1003', yes())
    await expect(c).resolves.toBe(true)
    expect(read.mock.calls).toEqual([['1001'], ['1003']])
  })

  it('finishes and keeps a read whose reader left while it ran, and takes no place for one who already left', async () => {
    const { probe, read, settle } = setup({ inFlight: 1 })
    const reader = new AbortController()
    const left = probe('1001', reader.signal)
    await Promise.resolve()
    reader.abort(new Error('left'))
    await expect(left).rejects.toThrow('left')
    await expect(probe('1002', reader.signal)).rejects.toThrow('left')
    await settle('1001', yes())
    await vi.waitFor(async () => expect(await probe('1001')).toBe(true))
    expect(read.mock.calls).toEqual([['1001']])
  })

  it('drops a code forgotten while it waited: no read for those who asked before, and its place is free', async () => {
    const { probe, read, settle } = setup({ inFlight: 1, maxWaiting: 1 })
    const a = probe('1001')
    const waiting = probe('1002')
    const joined = probe('1002')
    // The code was found withheld: an answer about it, even a fresh one, is not for a render from before.
    probe.forget('1002')
    await expect(waiting).rejects.toBeInstanceOf(AwardProbeDroppedError)
    await expect(joined).rejects.toBeInstanceOf(AwardProbeDroppedError)
    const c = probe('1003')
    await settle('1001', yes())
    await a
    await settle('1003', yes())
    await expect(c).resolves.toBe(true)
    expect(read.mock.calls).toEqual([['1001'], ['1003']])
    // Asked again later, it is read afresh.
    const again = probe('1002')
    await settle('1002', no())
    await expect(again).resolves.toBe(false)
  })

  it('keeps an answer for an hour from its read, not from the start of its wait', async () => {
    const { probe, read, settle, advance } = setup({ inFlight: 1 })
    const a = probe('1001')
    const b = probe('1002')
    advance(HOUR / 2)
    await settle('1001', yes())
    await a
    await settle('1002', yes())
    await b
    advance(HOUR / 2)
    await expect(probe('1002')).resolves.toBe(true)
    expect(read).toHaveBeenCalledTimes(2)
  })

  it('forgets a code’s kept answer on request: the next ask reads again, and other codes keep theirs', async () => {
    const { probe, read, settle } = setup()
    const a = probe('1001')
    await settle('1001', yes())
    await a
    const b = probe('1002')
    await settle('1002', yes())
    await b
    probe.forget('1001')
    probe.forget('9999')
    await expect(probe('1002')).resolves.toBe(true)
    expect(read).toHaveBeenCalledTimes(2)
    const again = probe('1001')
    await settle('1001', no())
    await expect(again).resolves.toBe(false)
    expect(read).toHaveBeenCalledTimes(3)
  })

  it('fails, unkept, a read that lands after its code was forgotten, for every asker that joined it', async () => {
    const { probe, read, settle } = setup()
    const pending = probe('1001')
    const joined = probe('1001')
    probe.forget('1001')
    await settle('1001', yes())
    await expect(pending).rejects.toBeInstanceOf(AwardProbeDroppedError)
    await expect(joined).rejects.toBeInstanceOf(AwardProbeDroppedError)
    const again = probe('1001')
    await settle('1001', no())
    await expect(again).resolves.toBe(false)
    expect(read).toHaveBeenCalledTimes(2)
  })

  it('frees the slot of a read that failed, for the next in line', async () => {
    const { probe, read, settle } = setup({ inFlight: 1 })
    const a = probe('1001')
    const b = probe('1002')
    await settle('1001', new Error('down'))
    await expect(a).rejects.toThrow('down')
    await settle('1002', yes())
    await expect(b).resolves.toBe(true)
    expect(read).toHaveBeenCalledTimes(2)
  })
})

describe('probeInFlight', () => {
  it('runs one read at a time in production, whose pods scale to eight, and two elsewhere (PROC-004)', () => {
    expect(probeInFlight('production')).toBe(1)
    expect(probeInFlight('development')).toBe(2)
    expect(probeInFlight('staging')).toBe(2)
  })
})
