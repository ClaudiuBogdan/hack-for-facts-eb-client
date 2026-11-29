import { describe, expect, it, vi } from 'vitest'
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

function setup({ inFlight = 2 }: { readonly inFlight?: number } = {}) {
  let clock = 0
  const { read, settle } = deferredRead()
  const probe = createAwardProbe({ read, ttlMs: HOUR, inFlight, maxEntries: 10, now: () => clock })
  return { probe, read, settle, advance: (ms: number) => (clock += ms) }
}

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

  it('starts no read past the cap: it fails at once as busy, unkept, and the code is asked once a slot frees', async () => {
    const { probe, read, settle } = setup()
    const a = probe('1001')
    const b = probe('1002')
    await expect(probe('1003')).rejects.toBeInstanceOf(AwardProbeBusyError)
    // A code already in flight is shared, not refused: it takes no slot of its own.
    const sharedA = probe('1001')
    await settle('1001', yes())
    await expect(a).resolves.toBe(true)
    await expect(sharedA).resolves.toBe(true)
    const c = probe('1003')
    await settle('1002', no())
    await settle('1003', yes())
    await expect(b).resolves.toBe(false)
    await expect(c).resolves.toBe(true)
    expect(read).toHaveBeenCalledTimes(3)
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

  it('frees the slot of a read that failed', async () => {
    const { probe, read, settle } = setup({ inFlight: 1 })
    const a = probe('1001')
    await settle('1001', new Error('down'))
    await expect(a).rejects.toThrow('down')
    const b = probe('1002')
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
