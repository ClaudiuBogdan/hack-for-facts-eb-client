import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { markSentryError } from '@/lib/sentry-error-context'
import { createBoundedLog, FAILED_READ_LINES_PER_MINUTE, failedReadLine, noteFailedServerRead } from './failed-read-log'

/** A value no line may hold: it stands for an address, a variable, an id, a name and the answer's text. */
const MARKER = 'zzmarkerzz'

/** Runs `body` with `globalThis.window` removed: the server's side of the guard. */
function onServer<T>(body: () => T): T {
  const realWindow = globalThis.window
  Reflect.deleteProperty(globalThis, 'window')
  try {
    return body()
  } finally {
    Object.defineProperty(globalThis, 'window', { value: realWindow, configurable: true, writable: true })
  }
}

describe('failedReadLine', () => {
  it('holds the event, the app’s own code, the operation from the app’s list and the duration', () => {
    expect(JSON.parse(failedReadLine({ error_code: 'graphql_timeout', operation: 'GetEntityMetadata' }, 2500.4))).toEqual({
      event: 'transparenta.api.read-failed',
      code: 'graphql_timeout',
      operation: 'GetEntityMetadata',
      ms: 2500,
    })
  })

  it('holds the HTTP status of an HTTP error only', () => {
    expect(JSON.parse(failedReadLine({ error_code: 'graphql_http_error', http_status: 502, operation: 'GetEntityMetadata' }, 12))).toMatchObject({ code: 'graphql_http_error', status: 502 })
    expect(JSON.parse(failedReadLine({ error_code: 'graphql_network_error', http_status: 502 }, 12))).not.toHaveProperty('status')
  })

  it('never holds a value the app did not define', () => {
    const line = failedReadLine({ error_code: MARKER, operation: MARKER, http_status: MARKER, worker: MARKER, route_template: MARKER, url: MARKER, variables: { id: MARKER } }, Number.NaN)
    expect(line).not.toContain(MARKER)
    expect(JSON.parse(line)).toEqual({ event: 'transparenta.api.read-failed', code: 'browser_error', ms: 0 })
    expect(JSON.parse(failedReadLine({ error_code: 'graphql_timeout' }, 1e12)).ms).toBe(1_200_000)
  })
})

describe('createBoundedLog', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('writes at most its bound in a minute, counts what it left out and says the count once, at the minute’s end', () => {
    const lines: string[] = []
    const log = createBoundedLog({ write: (line) => lines.push(line), perMinute: 3 })
    for (let i = 0; i < 10; i += 1) log(`line ${i}`)
    expect(lines).toEqual(['line 0', 'line 1', 'line 2'])
    vi.advanceTimersByTime(59_999)
    expect(lines).toHaveLength(3)
    vi.advanceTimersByTime(1)
    expect(lines.slice(3)).toEqual(['{"event":"transparenta.api.read-failed.omitted","count":7}'])
    // The next minute starts with the next line, and with nothing left out it ends in silence.
    log('line 10')
    vi.advanceTimersByTime(60_000)
    expect(lines.slice(4)).toEqual(['line 10'])
    expect(vi.getTimerCount()).toBe(0)
  })

  it('bounds a process at thirty lines a minute by default', () => {
    const lines: string[] = []
    const log = createBoundedLog({ write: (line) => lines.push(line) })
    for (let i = 0; i < 100; i += 1) log('line')
    expect(FAILED_READ_LINES_PER_MINUTE).toBe(30)
    expect(lines).toHaveLength(30)
  })
})

describe('noteFailedServerRead', () => {
  let write: ReturnType<typeof vi.spyOn>
  beforeEach(() => {
    write = vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
  })
  afterEach(() => write.mockRestore())

  const failure = () =>
    markSentryError(new Error(`GraphQL request failed: 502 - ${MARKER}`), { error_code: 'graphql_http_error', http_status: 502, operation: 'GetEntityMetadata' })

  it('writes one line for a failed read on the server, from the app’s own classification alone', () => {
    onServer(() => noteFailedServerRead(failure(), 812))
    expect(write).toHaveBeenCalledExactlyOnceWith('{"event":"transparenta.api.read-failed","code":"graphql_http_error","status":502,"operation":"GetEntityMetadata","ms":812}\n')
  })

  it('writes nothing in the browser, and nothing for an error the client did not classify', () => {
    noteFailedServerRead(failure(), 812)
    onServer(() => noteFailedServerRead(new Error(MARKER), 812))
    onServer(() => noteFailedServerRead(new DOMException(MARKER, 'AbortError'), 812))
    expect(write).not.toHaveBeenCalled()
  })

  describe('where the line cannot be written', () => {
    const stderr = Object.getOwnPropertyDescriptor(process, 'stderr')
    beforeEach(() => {
      vi.useFakeTimers()
      // A module of its own: the minute of the tests above is not this one's.
      vi.resetModules()
    })
    afterEach(() => {
      vi.useRealTimers()
      if (stderr) Object.defineProperty(process, 'stderr', stderr)
    })

    /** The module again, with a failure classified by the same copy of the classification it reads. */
    async function freshLog() {
      const { noteFailedServerRead: note } = await import('./failed-read-log')
      const { markSentryError: mark } = await import('@/lib/sentry-error-context')
      return () => onServer(() => note(mark(new Error(MARKER), { error_code: 'graphql_timeout', operation: 'GetEntityMetadata' }), 812))
    }

    it('never throws when the write fails, neither with the line nor with the count at the minute’s end', async () => {
      const note = await freshLog()
      write.mockImplementation(() => {
        throw new Error('EPIPE')
      })
      expect(() => {
        for (let i = 0; i <= FAILED_READ_LINES_PER_MINUTE; i += 1) note()
      }).not.toThrow()
      expect(() => vi.advanceTimersByTime(60_000)).not.toThrow()
      // Thirty lines and the count of the one left out: each was tried once.
      expect(write).toHaveBeenCalledTimes(FAILED_READ_LINES_PER_MINUTE + 1)
    })

    it('does nothing where there is no error output to write to', async () => {
      const note = await freshLog()
      Object.defineProperty(process, 'stderr', { value: undefined, configurable: true })
      expect(note).not.toThrow()
      expect(vi.getTimerCount()).toBe(0)
      // With one, the same call writes: the guard is what kept it silent.
      if (stderr) Object.defineProperty(process, 'stderr', stderr)
      note()
      expect(write).toHaveBeenCalledTimes(1)
    })
  })
})
