/**
 * Typed GraphQL transport for the redesign API.
 *
 * POSTs to `${getApiBaseUrl()}/api/v1/graphql` (the redesign GraphQL endpoint,
 * NOT the legacy REST surface). Feature `.live.ts` modules call `graphqlQuery`
 * with a query string + variables and then Zod-parse the returned `data`.
 *
 * This module is deliberately generic — it knows nothing about companies,
 * parliament, or any feature. Per-feature schemas + queries live next to the
 * feature; this is the shared transport every feature reuses. One API-wide
 * response contract is enforced here, because every read passes here: a
 * response whose `meta.disclosureKey` is older than one already seen is
 * refused before anything keeps it (`@/lib/disclosure-key`, API doc 10).
 */
import { getApiBaseUrl } from '@/config/env'
import { assertNoAdvanceSince, checkResponseKeys } from '@/lib/disclosure-key'
import { GRAPHQL_API_PATH, type ApiRequest } from '@/lib/api/request-credentials'
import { withGraphQLPaging } from '@/lib/api/graphql-paging'
import { AUTH_REQUIRED_CODE, hasAuthRequiredEntry, isAuthRequiredBody } from '@/lib/api/auth-required'
import { API_FETCH_REFERRER_POLICY } from '@/lib/api/fetch-options'
import { createLogger } from '@/lib/logger'
import { markSentryError, sentryGraphQLOperation, type SentryErrorCode } from '@/lib/sentry-error-context'
import { errorName, isTimeoutReason } from '@/lib/ssr/deadline-signal'
import { noteFailedServerRead } from '@/lib/ssr/failed-read-log'
import { isLegacyKnownOff, LEGACY_OFF_CODE, legacyOffMessage, noteLegacyAnswer } from './legacy-procurement'

const logger = createLogger('graphql-client')


export interface GraphQLErrorEntry {
  readonly message: string
  readonly path?: ReadonlyArray<string | number>
  readonly locations?: ReadonlyArray<{ line: number; column: number }>
  readonly extensions?: Record<string, unknown>
}

interface GraphQLResponseBody<T> {
  data?: T | null
  errors?: GraphQLErrorEntry[]
}

/**
 * Thrown when the GraphQL request fails at the HTTP layer or the response
 * carries a non-empty `errors[]`. Callers can inspect `graphQLErrors` to
 * distinguish a `null`-but-valid field (handled by the caller) from a true
 * error.
 */
export class GraphQLRequestError extends Error {
  constructor(
    message: string,
    readonly options: {
      readonly status?: number
      readonly graphQLErrors?: GraphQLErrorEntry[]
      readonly query?: string
      /** The request ran past the deadline its signal carried. */
      readonly timedOut?: boolean
    } = {},
  ) {
    super(message)
    this.name = 'GraphQLRequestError'
  }

  get graphQLErrors(): GraphQLErrorEntry[] {
    return this.options.graphQLErrors ?? []
  }

  get status(): number | undefined {
    return this.options.status
  }

  get timedOut(): boolean {
    return this.options.timedOut === true
  }
}

/** The server's code for a request it understood and refused: an unknown territory, a malformed selector. */
export const GRAPHQL_INVALID_INPUT_CODE = 'INVALID_INPUT'

/**
 * The caller gave up: a query cancelled by React Query when its last observer
 * left, a route loader abandoned on navigation. `graphqlQuery` rethrows these
 * as they came, so a reader that settles sections can let them through.
 */
export function isAbortError(error: unknown): boolean {
  return errorName(error) === 'AbortError'
}

/**
 * The server rejected the input, not the request: it will answer the same
 * way every time, so there is nothing to retry and nothing to alert on. The
 * caller maps it to its own „not found".
 */
export function isGraphQLInvalidInput(error: unknown): error is GraphQLRequestError {
  return (
    error instanceof GraphQLRequestError &&
    error.graphQLErrors.some((entry) => entry.extensions?.code === GRAPHQL_INVALID_INPUT_CODE)
  )
}

/** The API answered, and all it answered is that it refuses the input: no failed read. Beside another error it is one. */
export function isRefusedInput(error: unknown): error is GraphQLRequestError {
  return isGraphQLInvalidInput(error) && error.status === undefined && error.graphQLErrors.every((entry) => entry.extensions?.code === GRAPHQL_INVALID_INPUT_CODE)
}

/** Field errors that name the request, not the moment: the same request gets the same answer. */
const DETERMINISTIC_FIELD_CODES: ReadonlySet<unknown> = new Set([GRAPHQL_INVALID_INPUT_CODE, 'NOT_FOUND', 'BAD_USER_INPUT'])

/**
 * The server will answer this request the same way again, so a retry only
 * adds a call and its wait: the document failed parsing or validation (an
 * error with no `path` that points into the document, as when a field the
 * client asks for was removed), every field error refused its input or found
 * nothing, or the HTTP status is a client error other than a timeout or a
 * rate limit. A network failure, a timeout, a 5xx, a request-level error
 * that names no place in the document and any other field error stay
 * retryable.
 */
export function isDeterministicGraphQLFailure(error: unknown): boolean {
  if (!(error instanceof GraphQLRequestError) || error.timedOut) return false
  // A later page refused to a visitor who is not signed in: the same identity gets the same answer.
  if (isGraphQLAuthRequired(error)) return true
  const status = error.status
  if (status !== undefined) return status >= 400 && status < 500 && status !== 408 && status !== 429
  const entries = error.graphQLErrors
  const deterministic = (entry: GraphQLErrorEntry) =>
    entry.path === undefined ? (entry.locations?.length ?? 0) > 0 : DETERMINISTIC_FIELD_CODES.has(entry.extensions?.code)
  return entries.length > 0 && entries.every(deterministic)
}

/**
 * The API refused a later page, a continuation or a full export to a visitor
 * who is not signed in (`AUTH_REQUIRED`, `@/lib/api/auth-required`), whether
 * the error names a field or the whole operation.
 */
export function isGraphQLAuthRequired(error: unknown): boolean {
  return error instanceof GraphQLRequestError && hasAuthRequiredEntry(error.graphQLErrors)
}

/** The request ran past its deadline (see `withDeadline`): a failure of the read, not an abort. */
export function isGraphQLTimeout(error: unknown): boolean {
  return (error instanceof GraphQLRequestError && error.timedOut) || isTimeoutReason(error)
}

function formatGraphQLErrors(errors: GraphQLErrorEntry[]): string {
  const messages = errors
    .map((entry) => entry?.message)
    .filter((message): message is string => typeof message === 'string' && message.trim().length > 0)
  return messages.length > 0 ? messages.join('; ') : 'Unknown GraphQL error'
}

function parseJsonSafely(text: string): unknown {
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

export interface GraphQLQueryOptions {
  /**
   * AbortSignal so React Query / route loaders can cancel in-flight requests.
   * A signal from `withDeadline` turns a request past its deadline into a
   * `GraphQLRequestError` with `timedOut`; a plain abort is rethrown as is.
   */
  readonly signal?: AbortSignal
  /** Telemetry only. The supplier privacy watcher and interactive reads share a query. */
  readonly disclosurePoll?: boolean
  /**
   * Short label used in logs/error messages (e.g. "company", "companies").
   * Helps trace which feature query failed without dumping the full query.
   */
  readonly operationName?: string
  /**
   * The newest disclosure key (`@/lib/disclosure-key`) when the codes this
   * request sends were read. If a newer publication has been seen since, those
   * codes may be withheld now: the request is not sent (D6).
   */
  readonly disclosureSeen?: string | null
  /** Known gated pages resolve a bearer before sending. Other reads start immediately. */
  readonly auth?: 'optional' | 'none' | 'gated'
  /**
   * A legacy procurement read (`./legacy-procurement`): while the API has
   * answered legacy off within the last minute, it is not sent and fails as
   * the API answers it.
   */
  readonly legacy?: boolean
  /**
   * Error codes this read answers as its own outcome, such as NOT_FOUND for a
   * winner code with no published awards. When every error in a 200 answer
   * carries one of them, the read still throws but leaves a breadcrumb, not
   * an alert. Name them per read: elsewhere the same code can be a fault.
   */
  readonly expectedErrorCodes?: readonly string[]
}

/** Every error carries a code the caller named as an answer of its own. */
function onlyExpectedErrors(errors: GraphQLErrorEntry[], expected: readonly string[] | undefined): boolean {
  if (!expected?.length) return false
  return errors.every((entry) => {
    const code = entry.extensions?.code
    return typeof code === 'string' && expected.includes(code)
  })
}

/**
 * Execute a GraphQL query and return the unwrapped `data`.
 *
 * - HTTP failure (`!response.ok`) → throws `GraphQLRequestError` with status.
 * - Non-empty `errors[]` → throws `GraphQLRequestError` with `graphQLErrors`.
 * - Missing/`null` `data` → throws (a `null` *field* inside `data` is fine and
 *   is the caller's responsibility, e.g. `company(cui)` returning `null` for an
 *   unknown CUI).
 */
export async function graphqlQuery<T>(
  query: string,
  variables?: Record<string, unknown>,
  options: GraphQLQueryOptions = {},
): Promise<T> {
  const endpoint = `${getApiBaseUrl()}${GRAPHQL_API_PATH}`
  const init: RequestInit = {
    method: 'POST',
    referrerPolicy: API_FETCH_REFERRER_POLICY,
    signal: options.signal,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ query, variables }),
  }
  const auth = options.auth === 'gated' || options.auth === 'optional' ? 'gated' : 'public'
  return withGraphQLPaging(endpoint, init, query, auth, async (request) => {
    const started = performance.now()
    try {
      return await readGraphQLResponse<T>(request, query, options)
    } catch (error) {
      if (isFailedRead(error, options.expectedErrorCodes)) noteFailedServerRead(error, performance.now() - started)
      throw error
    }
  })
}

/**
 * A read that failed, as opposed to one the API answered: not a caller's abort, a sign-in refusal, a refused input or
 * a code the read expects. The same line the logging below draws between an alert and a breadcrumb.
 */
function isFailedRead(error: unknown, expected: readonly string[] | undefined): boolean {
  if (!(error instanceof GraphQLRequestError) || isGraphQLAuthRequired(error)) return false
  const entries = error.graphQLErrors
  if (error.status !== undefined || entries.length === 0) return true
  return !isRefusedInput(error) && !onlyExpectedErrors(entries, expected)
}

async function readGraphQLResponse<T>(request: ApiRequest, query: string, options: GraphQLQueryOptions): Promise<T> {
  const label = options.operationName ?? 'graphql'
  const requestError = (
    code: SentryErrorCode,
    message: string,
    details?: GraphQLRequestError['options'],
  ) => markSentryError(new GraphQLRequestError(message, { ...details, query }), {
    error_code: code,
    http_status: details?.status,
    operation: sentryGraphQLOperation(query),
  })
  // D6: checked just before sending.
  if (options.disclosureSeen !== undefined) assertNoAdvanceSince(options.disclosureSeen)
  // If legacy already answered off: not sent, and failed as the API answers it.
  // A read already cancelled or past its deadline goes on to fail as such (the fetch below rejects at once).
  if (options.legacy && isLegacyKnownOff() && !options.signal?.aborted) {
    const message = legacyOffMessage()
    throw new GraphQLRequestError(`GraphQL errors: ${message}`, { graphQLErrors: [{ message, extensions: { code: LEGACY_OFF_CODE } }], query })
  }

  let response: Response
  let rawText: string
  try {
    response = await fetch(request.url, request.init)
    // The body read can be cut short by the same signal as the request.
    rawText = await response.text()
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause)
    if (options.signal?.aborted) {
      if (isTimeoutReason(options.signal.reason)) {
        // The deadline the caller set passed: the read failed, and says so.
        const error = requestError(options.disclosurePoll ? 'graphql_disclosure_poll_timeout' : 'graphql_timeout', `GraphQL request timed out: ${message}`, { timedOut: true })
        logger.warn('GraphQL request timed out', { label }, error)
        throw error
      }
      // The caller gave up (a cancelled query, a navigation): not a fault,
      // and the abort travels on as it came so callers can recognise it.
      logger.info('GraphQL request aborted', { label })
      throw cause
    }
    // An offline hint changes the diagnostic only. Never serve stale data on a failed check.
    const networkCode = typeof window !== 'undefined' && window.navigator.onLine === false
      ? 'graphql_offline'
      : options.disclosurePoll ? 'graphql_disclosure_poll_network' : 'graphql_network_error'
    const error = requestError(networkCode, `GraphQL request failed: ${message}`)
    logger.error('GraphQL transport error', { label }, error)
    throw error
  }

  const parsed = parseJsonSafely(rawText) as GraphQLResponseBody<T> | null
  noteLegacyAnswer(parsed?.errors)

  if (!response.ok) {
    // A 401 carrying the paging refusal in a REST-style body reads as the same typed refusal.
    const refusal = isAuthRequiredBody(response.status, parsed) ? [{ message: AUTH_REQUIRED_CODE, extensions: { code: AUTH_REQUIRED_CODE } }] : []
    const errors = Array.isArray(parsed?.errors) ? parsed!.errors : refusal
    const detail = errors.length > 0 ? ` - ${formatGraphQLErrors(errors)}` : rawText ? ` - ${rawText}` : ''
    const error = requestError(
      'graphql_http_error',
      `GraphQL request failed: ${response.status} ${response.statusText}${detail}`,
      { status: response.status, graphQLErrors: errors },
    )
    if (hasAuthRequiredEntry(errors)) logger.info('GraphQL page needs sign-in', { label, status: response.status })
    else logger.error('GraphQL HTTP error', { label, status: response.status }, error)
    throw error
  }

  if (!parsed || typeof parsed !== 'object') {
    const error = requestError('graphql_invalid_response', 'GraphQL response was not valid JSON')
    logger.error('Invalid GraphQL response', { label }, error)
    throw error
  }

  // D6: a partial answer's keys count too, before its errors are raised.
  if (parsed.data != null) checkResponseKeys(parsed.data)

  if (Array.isArray(parsed.errors) && parsed.errors.length > 0) {
    const error = requestError('graphql_response_error', `GraphQL errors: ${formatGraphQLErrors(parsed.errors)}`, {
      graphQLErrors: parsed.errors,
    })
    // A refused input is the caller's to handle (a mistyped or crawled
    // address, usually), so it leaves a breadcrumb rather than an alert.
    if (isGraphQLInvalidInput(error)) logger.info('GraphQL input refused', { label, errors: parsed.errors })
    // A later page for a visitor who is not signed in: the list shows the sign-in control, nothing to alert on.
    else if (isGraphQLAuthRequired(error)) logger.info('GraphQL page needs sign-in', { label })
    else if (onlyExpectedErrors(parsed.errors, options.expectedErrorCodes)) logger.info('GraphQL expected error', { label })
    else logger.error('GraphQL errors', { label }, error)
    throw error
  }

  if (parsed.data == null) {
    const error = requestError('graphql_invalid_response', 'GraphQL response contained no data')
    logger.error('Invalid GraphQL response', { label }, error)
    throw error
  }

  return parsed.data
}
