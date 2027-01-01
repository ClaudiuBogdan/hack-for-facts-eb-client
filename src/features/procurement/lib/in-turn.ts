/**
 * One read at a time, for a page whose server could not finish its reads in time: the API is slow just then, and a
 * page that asks for everything missing at once, the moment it opens, keeps it slow for everybody.
 *
 * The first read waits a little; each next one waits for the one before it, and after a failure also a pause that
 * doubles. The pause runs from that failure: a reader who asks again later waits for nothing.
 */

export type InTurn = <T>(read: () => Promise<T>, signal: AbortSignal) => Promise<T>

export interface Turns {
  readonly inTurn: InTurn
  /** The page has moved on: what still waits is asked at once, what was asked already is left as it is. */
  readonly release: () => void
}

const FIRST_PAUSE_MS = 2_000
/** The first pause's random part: pages opened together do not ask together. */
const SPREAD_MS = 1_000
const LONGEST_PAUSE_MS = 16_000

export function createTurns(): Turns {
  let next = FIRST_PAUSE_MS
  let openAt = Date.now() + FIRST_PAUSE_MS + Math.random() * SPREAD_MS
  let before: Promise<unknown> = Promise.resolve()
  let released = false
  let release = () => {}
  const onRelease = new Promise<void>((resolve) => {
    release = () => {
      released = true
      resolve()
      for (const go of [...pausing]) go()
    }
  })
  /** The pauses under way, each ended by its time, by the release or by its reader leaving; none leaves a timer behind. */
  const pausing = new Set<() => void>()
  const pause = (ms: number, signal: AbortSignal): Promise<void> =>
    new Promise((resolve, reject) => {
      const end = () => {
        clearTimeout(timer)
        signal.removeEventListener('abort', leave)
        pausing.delete(go)
      }
      const go = () => {
        end()
        resolve()
      }
      const leave = () => {
        end()
        reject(signal.reason)
      }
      const timer = setTimeout(go, ms)
      signal.addEventListener('abort', leave, { once: true })
      pausing.add(go)
    })
  const inTurn: InTurn = (read, signal) => {
    const turn = Promise.race([before, onRelease]).then(async () => {
      signal.throwIfAborted()
      const wait = openAt - Date.now()
      if (!released && wait > 0) await pause(wait, signal)
      signal.throwIfAborted()
      try {
        const answer = await read()
        next = FIRST_PAUSE_MS
        return answer
      } catch (error) {
        if (!signal.aborted) {
          openAt = Date.now() + next
          next = Math.min(next * 2, LONGEST_PAUSE_MS)
        }
        throw error
      }
    })
    before = turn.catch(() => undefined)
    return turn
  }
  return { inTurn, release }
}
