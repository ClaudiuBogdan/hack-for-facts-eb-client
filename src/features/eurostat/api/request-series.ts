import type { Series } from '../model'
import { EurostatError } from './error'
import { parseSeries } from './parse-series'
import { sourceUrl, type SeriesSource } from './source'

const TIMEOUT_MS = 15_000
const MAX_BYTES = 500_000

function httpError(status: number): EurostatError {
  const message = `Eurostat HTTP ${status}`
  if (status === 429) return new EurostatError('rate-limited', message)
  if (status === 413) return new EurostatError('too-large', message)
  return new EurostatError('unavailable', message)
}

async function readText(response: Response): Promise<string> {
  if (!response.body) throw new EurostatError('invalid', 'Eurostat response has no body')
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let bytes = 0
  let text = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return text + decoder.decode()
    bytes += value.byteLength
    if (bytes > MAX_BYTES) {
      await reader.cancel()
      throw new EurostatError('too-large', `Eurostat response exceeds ${MAX_BYTES} bytes`)
    }
    text += decoder.decode(value, { stream: true })
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch (cause) {
    throw new EurostatError('invalid', 'Eurostat response is not JSON', { cause })
  }
}

/** The one request that all `sources` share. */
function sharedUrl(sources: readonly SeriesSource[]): string {
  const [url, ...others] = new Set(sources.map(sourceUrl))
  if (url === undefined || others.length > 0) throw new Error('Expected metrics of a single Eurostat request')
  return url
}

/**
 * Reads the metrics of one request straight from Eurostat, without credentials or referrer.
 * All of them come from the same response, or none does.
 * Rejects with `signal.reason` when the caller cancels, else with an `EurostatError`.
 */
export async function requestSeries(
  sources: readonly SeriesSource[],
  signal: AbortSignal
): Promise<readonly Series[]> {
  const url = sharedUrl(sources)
  signal.throwIfAborted()

  // Linked by hand: `AbortSignal.any` is missing from Safari before 17.4.
  const request = new AbortController()
  const cancel = () => request.abort(signal.reason)
  signal.addEventListener('abort', cancel, { once: true })
  const timer = setTimeout(
    () => request.abort(new EurostatError('timeout', `Eurostat did not answer in ${TIMEOUT_MS} ms`)),
    TIMEOUT_MS
  )

  try {
    const response = await fetch(url, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      signal: request.signal,
    })
    if (!response.ok) throw httpError(response.status)
    const payload = parseJson(await readText(response))
    signal.throwIfAborted()
    const retrieved = new Date().toISOString().slice(0, 10)
    return sources.map((source) => parseSeries(payload, source, retrieved))
  } catch (cause) {
    signal.throwIfAborted()
    // Some browsers reject with a plain `AbortError` in place of the reason.
    const failure: unknown = request.signal.aborted ? request.signal.reason : cause
    throw failure instanceof EurostatError
      ? failure
      : new EurostatError('network', 'Eurostat could not be reached', { cause })
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', cancel)
    // Drops the unread body of a failed response; a finished one is not affected.
    request.abort()
  }
}
