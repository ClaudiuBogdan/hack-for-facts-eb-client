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

/**
 * Reads one metric straight from Eurostat, without credentials or referrer.
 * Rejects with `signal.reason` when the caller cancels, else with an `EurostatError`.
 */
export async function requestSeries(source: SeriesSource, signal: AbortSignal): Promise<Series> {
  signal.throwIfAborted()
  const timeout = AbortSignal.timeout(TIMEOUT_MS)
  try {
    const response = await fetch(sourceUrl(source), {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      signal: AbortSignal.any([signal, timeout]),
    })
    if (!response.ok) throw httpError(response.status)
    const payload = parseJson(await readText(response))
    signal.throwIfAborted()
    return parseSeries(payload, source, new Date().toISOString().slice(0, 10))
  } catch (cause) {
    signal.throwIfAborted()
    if (cause instanceof EurostatError) throw cause
    throw timeout.aborted
      ? new EurostatError('timeout', `Eurostat did not answer in ${TIMEOUT_MS} ms`, { cause })
      : new EurostatError('network', 'Eurostat could not be reached', { cause })
  }
}
