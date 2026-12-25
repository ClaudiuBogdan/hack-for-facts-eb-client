import { getSentryErrorContext, limitSentryErrorTags } from '@/lib/sentry-error-context'

/**
 * One line on the server's error output for each failed read of the API, so that a degraded answer can be explained
 * afterwards (the logger writes to the console in a development runtime only).
 *
 * The line holds what the app itself defines, and nothing else: the client's own error code, the HTTP status of an
 * HTTP error, the operation's name where the app's list has it (`sentry-graphql-operations.ts`) and the duration.
 * Never the address, the variables, an id, a name or the answer's text: the fields pass through the same limits as
 * an error's tags (`limitSentryErrorTags`), and the error's message is never read.
 *
 * Bounded: a server process writes at most `FAILED_READ_LINES_PER_MINUTE` lines in a minute. The rest are counted,
 * and the count is written once, when that minute ends.
 */

export const FAILED_READ_LINES_PER_MINUTE = 30

const EVENT = 'transparenta.api.read-failed'
const MINUTE_MS = 60_000
/** The longest duration a line states. */
const MAX_MS = 1_200_000

/** The line for one failed read, from the classification the client gave its error. */
export function failedReadLine(context: Readonly<Record<string, unknown>>, ms: number): string {
  const tags = limitSentryErrorTags({ error_code: context.error_code, http_status: context.http_status, operation: context.operation })
  return JSON.stringify({
    event: EVENT,
    code: tags.error_code,
    ...(tags.http_status === undefined ? {} : { status: tags.http_status }),
    ...(tags.operation === undefined ? {} : { operation: tags.operation }),
    ms: Number.isFinite(ms) ? Math.min(Math.max(Math.round(ms), 0), MAX_MS) : 0,
  })
}

/**
 * A log that writes at most `perMinute` lines in a minute. The minute starts with a line; at its end the number of
 * lines left out is written, if any, and the next line starts another minute.
 */
export function createBoundedLog({
  write,
  perMinute = FAILED_READ_LINES_PER_MINUTE,
}: {
  readonly write: (line: string) => void
  readonly perMinute?: number
}): (line: string) => void {
  let written = 0
  let omitted = 0
  let open = false
  return (line) => {
    if (!open) {
      open = true
      const timer = setTimeout(() => {
        if (omitted > 0) write(JSON.stringify({ event: `${EVENT}.omitted`, count: omitted }))
        written = 0
        omitted = 0
        open = false
      }, MINUTE_MS)
      // The timer must not keep the server process alive.
      if (typeof timer === 'object' && 'unref' in timer) timer.unref()
    }
    if (written < perMinute) {
      written += 1
      write(line)
    } else omitted += 1
  }
}

/** A line on the server's error output. A failed write never fails its caller, in a read or at a minute's end. */
function writeServerLine(line: string): void {
  try {
    process.stderr.write(`${line}\n`)
  } catch {
    // A line is never worth a failed render.
  }
}

const serverLog = createBoundedLog({ write: writeServerLine })

/**
 * Notes a failed read of the API: on the server only, where there is an error output to write to, and only for an
 * error the client classified itself (`markSentryError`). A caller's abort carries no classification and writes
 * nothing.
 */
export function noteFailedServerRead(error: unknown, ms: number): void {
  if (typeof window !== 'undefined' || typeof process === 'undefined' || typeof process.stderr?.write !== 'function') return
  const context = getSentryErrorContext(error)
  if (context === undefined) return
  serverLog(failedReadLine(context, ms))
}
