import { beforeEach, describe, expect, it, vi } from 'vitest'

const logError = vi.hoisted(() => vi.fn())
const logInfo = vi.hoisted(() => vi.fn())

vi.mock('@/lib/logger', () => ({
  createLogger: vi.fn(() => ({
    info: logInfo,
    warn: vi.fn(),
    error: logError,
    debug: vi.fn(),
  })),
}))

vi.mock('@/config/env', () => ({
  getApiBaseUrl: vi.fn(() => 'https://api.example.com'),
}))

import { ApiAuthUnavailableError } from '@/lib/api/auth-required'
import { createDeferredPromise } from '@/test/helpers'
import { configureBrowserApi } from '@/lib/api/request-credentials'
import { API_FETCH_REFERRER_POLICY } from '@/lib/api/fetch-options'
import { withDeadline } from '@/lib/ssr/deadline-signal'
import { getSentryErrorContext } from '@/lib/sentry-error-context'
import {
  GraphQLRequestError,
  graphqlQuery,
  isAbortError,
  isDeterministicGraphQLFailure,
  isGraphQLAuthRequired,
  isGraphQLInvalidInput,
  isGraphQLTimeout,
} from './graphql-client'

/** A fetch that never answers and rejects with the signal's reason, as the platform's does. */
function abortableFetch(_url: string, init: RequestInit): Promise<Response> {
  return new Promise((_resolve, reject) => {
    if (init.signal?.aborted) {
      reject(init.signal.reason)
      return
    }
    init.signal?.addEventListener('abort', () => reject(init.signal?.reason))
  })
}

function jsonResponse(body: unknown, init: Partial<Response> = {}): Response {
  return {
    ok: init.ok ?? true,
    status: init.status ?? 200,
    statusText: init.statusText ?? 'OK',
    text: vi.fn().mockResolvedValue(JSON.stringify(body)),
  } as unknown as Response
}

describe('graphqlQuery', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    configureBrowserApi()
    vi.stubGlobal('fetch', fetchMock)
  })

  it('POSTs to the redesign /api/v1/graphql endpoint with the query + variables', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: { ping: 'pong' } }))

    const data = await graphqlQuery<{ ping: string }>('query { ping }', { x: 1 })

    expect(data).toEqual({ ping: 'pong' })
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.example.com/api/v1/graphql',
      expect.objectContaining({
        method: 'POST',
        referrerPolicy: API_FETCH_REFERRER_POLICY,
        body: JSON.stringify({ query: 'query { ping }', variables: { x: 1 } }),
      }),
    )
  })

  it('classifies a failed request from its client operation and ignores API error context', async () => {
    fetchMock.mockResolvedValue(jsonResponse({
      errors: [{ message: 'private value', extensions: { code: 'PRIVATE_API_CODE' } }],
    }, { ok: false, status: 503 }))

    const error = await graphqlQuery('query GetEntityMetadata { ping }', { value: 'private value' }, {
      operationName: 'user-supplied label',
    }).catch((failure: unknown) => failure)

    expect(error).toBeInstanceOf(GraphQLRequestError)
    expect(logError).toHaveBeenCalledWith('GraphQL HTTP error', { label: 'user-supplied label', status: 503 }, error)
    expect(getSentryErrorContext(error)).toEqual({ error_code: 'graphql_http_error', http_status: 503, operation: 'GetEntityMetadata' })
  })

  it('does not report an unrecognized document name', async () => {
    fetchMock.mockRejectedValue(new Error('offline'))
    const error = await graphqlQuery('query PrivateUserName { ping }').catch((failure: unknown) => failure)
    expect(getSentryErrorContext(error)).toEqual({ error_code: 'graphql_network_error', operation: undefined })
  })

  it('marks a browser-reported offline failure without changing the rejected request', async () => {
    const offline = vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false)
    try {
      fetchMock.mockRejectedValue(new Error('private'))
      const error = await graphqlQuery('query GetEntityMetadata { ping }').catch((e: unknown) => e)
      expect(error).toBeInstanceOf(GraphQLRequestError)
      expect(getSentryErrorContext(error)).toEqual({ error_code: 'graphql_offline', operation: 'GetEntityMetadata' })
    } finally {
      offline.mockRestore()
    }
  })

  it('separates a disclosure poll deadline from an interactive timeout and still fails closed', async () => {
    fetchMock.mockImplementation(abortableFetch)
    const error = await graphqlQuery('query ProcurementDaRelease { ping }', {}, {
      disclosurePoll: true, signal: AbortSignal.abort(new DOMException('deadline', 'TimeoutError')),
    }).catch((e: unknown) => e)
    expect(isGraphQLTimeout(error)).toBe(true)
    expect(getSentryErrorContext(error)).toMatchObject({ error_code: 'graphql_disclosure_poll_timeout', operation: 'ProcurementDaRelease' })
  })

  it('keeps network failures of the watcher distinct from foreground reads', async () => {
    fetchMock.mockRejectedValue(new Error('private'))
    for (const disclosurePoll of [true, false]) {
      const error = await graphqlQuery('query ProcurementDaRelease { ping }', {}, { disclosurePoll })
        .catch((e: unknown) => e)
      expect(getSentryErrorContext(error)?.error_code).toBe(disclosurePoll ? 'graphql_disclosure_poll_network' : 'graphql_network_error')
    }
  })

  it('starts public reads without invoking the token provider or waiting for Clerk', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: { ok: true } }))

    const waitForClerk = vi.fn()
    const getBearer = vi.fn()
    configureBrowserApi({ waitForClerk, getBearer })
    await graphqlQuery('query { ok }', undefined, {
      auth: 'none',
      operationName: 'publicQuery',
    })

    const init = fetchMock.mock.calls[0]?.[1] as RequestInit
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/v1/graphql')
    expect(init.credentials).toBe('same-origin')
    expect(new Headers(init.headers).has('authorization')).toBe(false)
    expect(waitForClerk).not.toHaveBeenCalled()
    expect(getBearer).not.toHaveBeenCalled()
  })

  it('types the paging refusal: AUTH_REQUIRED, operation-level, never retried, not alerted', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: null, errors: [{ message: 'Sign in to read further', extensions: { code: 'AUTH_REQUIRED' } }] }))

    const error = await graphqlQuery('query { legalActs(offset: 100) { nodes { id } } }').catch((caught: unknown) => caught)

    expect(isGraphQLAuthRequired(error)).toBe(true)
    expect(isDeterministicGraphQLFailure(error)).toBe(true)
  })

  it('types a 401 with a REST-style AUTH_REQUIRED body as the same refusal', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ code: 'AUTH_REQUIRED' }, { ok: false, status: 401, statusText: 'Unauthorized' }))

    const error = await graphqlQuery('query { ok }').catch((caught: unknown) => caught)

    expect(isGraphQLAuthRequired(error)).toBe(true)
  })

  it('keeps public reads available and reports a temporary auth failure on gated pages when renewal fails', async () => {
    configureBrowserApi({ waitForClerk: async () => false, getBearer: async () => null })
    try {
      fetchMock.mockResolvedValueOnce(jsonResponse({ data: { public: true } }))
        .mockResolvedValueOnce(jsonResponse({ errors: [{ message: 'Sign in', extensions: { code: 'AUTH_REQUIRED' } }] }))
      await expect(graphqlQuery('query { public }')).resolves.toEqual({ public: true })
      const error = await graphqlQuery('query { gated }').catch((caught: unknown) => caught)
      expect(error).toBeInstanceOf(ApiAuthUnavailableError)
      expect(isGraphQLAuthRequired(error)).toBe(false)
      expect(fetchMock.mock.calls.map(([, init]) => init.credentials)).toEqual(['same-origin', 'same-origin'])
    } finally {
      configureBrowserApi({ getBearer: async () => 'token' })
    }
  })

  it('retries a challenged read once with the token after identity resolves', async () => {
    const ready = createDeferredPromise<boolean>()
    const waitForClerk = vi.fn(() => ready.promise)
    configureBrowserApi({ waitForClerk, getBearer: async () => 'restored' })
    fetchMock.mockResolvedValueOnce(jsonResponse({ errors: [{ extensions: { code: 'AUTH_REQUIRED' } }] }))
      .mockResolvedValueOnce(jsonResponse({ data: { ok: true } }))
    const result = graphqlQuery('query { gated }')
    await vi.waitFor(() => expect(waitForClerk).toHaveBeenCalledOnce())
    expect(fetchMock).toHaveBeenCalledTimes(1)
    ready.resolve(true)
    await expect(result).resolves.toEqual({ ok: true })
    expect(fetchMock.mock.calls.map(([, init]) => new Headers(init.headers).get('authorization'))).toEqual([null, 'Bearer restored'])
  })

  it('does not send a retry when navigation cancels a gated read waiting for its token', async () => {
    const token = createDeferredPromise<string>()
    const getBearer = vi.fn(() => token.promise)
    const controller = new AbortController()
    configureBrowserApi({ getBearer })
    fetchMock.mockResolvedValueOnce(jsonResponse({ errors: [{ extensions: { code: 'AUTH_REQUIRED' } }] }))
    const result = graphqlQuery('query { gated }', {}, { signal: controller.signal })
    await vi.waitFor(() => expect(getBearer).toHaveBeenCalledOnce())
    controller.abort()
    token.resolve('token')
    await expect(result).rejects.toMatchObject({ name: 'AbortError' })
    expect(fetchMock).toHaveBeenCalledOnce()
  })

  it.each(['mutation { write }', 'query One { read } mutation Two { write }'])('never replays a mutation document', async (query) => {
    const getBearer = vi.fn(async () => 'token')
    configureBrowserApi({ getBearer })
    fetchMock.mockResolvedValueOnce(jsonResponse({ errors: [{ extensions: { code: 'AUTH_REQUIRED' } }] }))
    await expect(graphqlQuery(query)).rejects.toBeInstanceOf(GraphQLRequestError)
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(getBearer).not.toHaveBeenCalled()
  })

  it('throws GraphQLRequestError carrying graphQLErrors when errors[] is non-empty', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ errors: [{ message: 'boom' }, { message: 'kaboom' }] }),
    )

    await expect(graphqlQuery('query { ok }')).rejects.toMatchObject({
      name: 'GraphQLRequestError',
      message: expect.stringContaining('boom; kaboom'),
    })
  })

  it('exposes the GraphQL error list and HTTP status on the error', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        { errors: [{ message: 'bad request' }] },
        { ok: false, status: 400, statusText: 'Bad Request' },
      ),
    )

    const error = await graphqlQuery('query { ok }').catch((e) => e)
    expect(error).toBeInstanceOf(GraphQLRequestError)
    expect((error as GraphQLRequestError).status).toBe(400)
    expect((error as GraphQLRequestError).graphQLErrors).toHaveLength(1)
  })

  it('throws when data is null (distinct from a null field inside data)', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: null }))

    await expect(graphqlQuery('query { ok }')).rejects.toBeInstanceOf(GraphQLRequestError)
  })

  it('returns data even when a field inside data is null', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: { company: null } }))

    const data = await graphqlQuery<{ company: null }>('query { company }')
    expect(data).toEqual({ company: null })
  })

  it('wraps transport-level (network) failures', async () => {
    fetchMock.mockRejectedValue(new Error('ECONNREFUSED'))

    await expect(graphqlQuery('query { ok }')).rejects.toMatchObject({
      name: 'GraphQLRequestError',
      message: expect.stringContaining('ECONNREFUSED'),
    })
  })

  it('rethrows a caller abort as it came, so callers can recognise it', async () => {
    const controller = new AbortController()
    fetchMock.mockImplementation(abortableFetch)

    const pending = graphqlQuery('query { ok }', undefined, { signal: controller.signal })
    controller.abort()

    const error = await pending.catch((e) => e)
    expect(isAbortError(error)).toBe(true)
    expect(error).not.toBeInstanceOf(GraphQLRequestError)
    expect(isGraphQLInvalidInput(error)).toBe(false)
  })

  it('reports a request past its deadline as a timed-out failure, not an abort', async () => {
    vi.useFakeTimers()
    try {
      fetchMock.mockImplementation(abortableFetch)

      const pending = graphqlQuery('query { ok }', undefined, { signal: withDeadline(undefined, 50) })
      vi.advanceTimersByTime(50)

      const error = await pending.catch((e) => e)
      expect(error).toBeInstanceOf(GraphQLRequestError)
      expect((error as GraphQLRequestError).timedOut).toBe(true)
      expect(isGraphQLTimeout(error)).toBe(true)
      expect(isAbortError(error)).toBe(false)
    } finally {
      vi.useRealTimers()
    }
  })

  it('marks a refused input so callers can map it to not-found', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        errors: [{ message: 'entity selectors must identify exactly one INS territory', extensions: { code: 'INVALID_INPUT' } }],
      }),
    )

    const error = await graphqlQuery('query { ok }').catch((e) => e)
    expect(isGraphQLInvalidInput(error)).toBe(true)
    expect(isGraphQLInvalidInput(new GraphQLRequestError('other', { graphQLErrors: [{ message: 'boom' }] }))).toBe(false)
    expect(isGraphQLInvalidInput(new Error('boom'))).toBe(false)
  })

  describe('error codes the caller expects', () => {
    const notFound = { message: 'no published awards', path: ['summary'], extensions: { code: 'NOT_FOUND' } }

    it('throws as usual but logs at info, with the label only, when every error carries an expected code', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ data: null, errors: [notFound, { ...notFound, path: ['records'] }] }))
      const error = await graphqlQuery('query { ok }', {}, { operationName: 'winner', expectedErrorCodes: ['NOT_FOUND'] }).catch((e) => e)
      expect(error).toBeInstanceOf(GraphQLRequestError)
      expect(logError).not.toHaveBeenCalled()
      expect(logInfo).toHaveBeenCalledWith('GraphQL expected error', { label: 'winner' })
    })

    it('still reports an expected code that came with any other error', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ errors: [notFound, { message: 'boom', path: ['records'], extensions: { code: 'INTERNAL_SERVER_ERROR' } }] }))
      const error = await graphqlQuery('query { ok }', {}, { expectedErrorCodes: ['NOT_FOUND'] }).catch((e) => e)
      expect(logError).toHaveBeenCalledWith('GraphQL errors', { label: 'graphql' }, error)
    })

    it('still reports NOT_FOUND for a read that does not expect it', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ errors: [notFound] }))
      const error = await graphqlQuery('query { ok }').catch((e) => e)
      expect(logError).toHaveBeenCalledWith('GraphQL errors', { label: 'graphql' }, error)
    })
  })
})

describe('graphqlQuery and the disclosure key (D6, API doc 10)', () => {
  const fetchMock = vi.fn()

  beforeEach(async () => {
    vi.clearAllMocks()
    vi.stubGlobal('fetch', fetchMock)
    const { resetNewestKeyForTests } = await import('@/lib/disclosure-key')
    resetNewestKeyForTests()
  })

  it('refuses a response under an older publication than one already seen, before anyone keeps it', async () => {
    const { StaleDisclosureError } = await import('@/lib/disclosure-key')
    const P1 = '2026-11-18T03:10:00.123456Z'
    const P2 = '2026-11-19T03:10:00.123456Z'
    fetchMock.mockResolvedValueOnce(jsonResponse({ data: { r: [{ meta: { disclosureKey: P2 } }] } }))
    await expect(graphqlQuery('{ r }')).resolves.toEqual({ r: [{ meta: { disclosureKey: P2 } }] })
    fetchMock.mockResolvedValueOnce(jsonResponse({ data: { r: [{ meta: { disclosureKey: P1 } }] } }))
    await expect(graphqlQuery('{ r }')).rejects.toBeInstanceOf(StaleDisclosureError)
  })

  it('sends no follow-up by codes read under a publication older than one seen since', async () => {
    const { noteKey, StaleDisclosureError } = await import('@/lib/disclosure-key')
    noteKey('2026-11-18T03:10:00.123456Z')
    noteKey('2026-11-19T03:10:00.123456Z')
    const followUp = graphqlQuery('{ names }', { cuis: ['14837428'] }, { disclosureSeen: '2026-11-18T03:10:00.123456Z' })
    await expect(followUp).rejects.toBeInstanceOf(StaleDisclosureError)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('graphqlQuery and legacy procurement switched off', () => {
  const fetchMock = vi.fn()
  const OFF = { message: 'legacy procurement data is not served by this API; use the direct-acquisition release (procurementDa*) or procurementTotals', path: ['procurementProcedure'], extensions: { code: 'SERVICE_UNAVAILABLE', type: 'ServiceUnavailable' } }
  const offAnswer = () => jsonResponse({ data: { procurementProcedure: null }, errors: [OFF] })

  beforeEach(async () => {
    vi.clearAllMocks()
    vi.useRealTimers()
    vi.stubGlobal('fetch', fetchMock)
    const { resetLegacyOffForTests } = await import('./legacy-procurement')
    resetLegacyOffForTests()
  })

  it('sends a legacy read as usual while the API has not answered legacy off', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: { procurementProcedure: { id: '1' } } }))
    await expect(graphqlQuery('{ procurementProcedure }', {}, { legacy: true })).resolves.toEqual({ procurementProcedure: { id: '1' } })
    await expect(graphqlQuery('{ procurementProcedure }', {}, { legacy: true })).resolves.toEqual({ procurementProcedure: { id: '1' } })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('after the switch’s answer, fails a legacy read as the API answers it, with no request; other reads still go', async () => {
    fetchMock.mockResolvedValueOnce(offAnswer())
    await expect(graphqlQuery('{ procurementProcedure }', {}, { legacy: true })).rejects.toBeInstanceOf(GraphQLRequestError)
    expect(fetchMock).toHaveBeenCalledTimes(1)

    const gated = await graphqlQuery('{ procurementContract }', {}, { legacy: true }).catch((error: unknown) => error)
    expect(gated).toBeInstanceOf(GraphQLRequestError)
    // The API's own words, as its answer said them.
    expect((gated as GraphQLRequestError).graphQLErrors).toEqual([{ message: OFF.message, extensions: { code: 'SERVICE_UNAVAILABLE' } }])
    expect(fetchMock).toHaveBeenCalledTimes(1)

    fetchMock.mockResolvedValueOnce(jsonResponse({ data: { procurementDaRelease: { enabled: true } } }))
    await expect(graphqlQuery('{ procurementDaRelease }')).resolves.toEqual({ procurementDaRelease: { enabled: true } })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('asks the API again a minute after its answer', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    fetchMock.mockResolvedValueOnce(offAnswer())
    await expect(graphqlQuery('{ procurementProcedure }', {}, { legacy: true })).rejects.toBeInstanceOf(GraphQLRequestError)
    vi.advanceTimersByTime(59_999)
    await expect(graphqlQuery('{ procurementProcedure }', {}, { legacy: true })).rejects.toBeInstanceOf(GraphQLRequestError)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(1)
    fetchMock.mockResolvedValueOnce(jsonResponse({ data: { procurementProcedure: { id: '1' } } }))
    await expect(graphqlQuery('{ procurementProcedure }', {}, { legacy: true })).resolves.toEqual({ procurementProcedure: { id: '1' } })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    vi.useRealTimers()
  })

  it('takes no other answer for the switch: another SERVICE_UNAVAILABLE, another message, an outage', async () => {
    const answers = [
      jsonResponse({ data: null, errors: [{ ...OFF, extensions: { code: 'INTERNAL_SERVER_ERROR' } }] }),
      jsonResponse({ data: null, errors: [{ ...OFF, message: 'legacy procurement database unavailable' }] }),
      jsonResponse({ data: null, errors: [{ ...OFF, message: 'the legacy direct-acquisition list is not served by this API; use procurementDaPurchases' }] }),
      jsonResponse('upstream gone', { ok: false, status: 503, statusText: 'Service Unavailable' }),
    ]
    for (const answer of answers) {
      fetchMock.mockResolvedValueOnce(answer)
      await expect(graphqlQuery('{ procurementProcedure }', {}, { legacy: true })).rejects.toBeInstanceOf(GraphQLRequestError)
    }
    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'))
    await expect(graphqlQuery('{ procurementProcedure }', {}, { legacy: true })).rejects.toBeInstanceOf(GraphQLRequestError)
    fetchMock.mockResolvedValueOnce(jsonResponse({ data: { procurementProcedure: { id: '1' } } }))
    await expect(graphqlQuery('{ procurementProcedure }', {}, { legacy: true })).resolves.toEqual({ procurementProcedure: { id: '1' } })
    expect(fetchMock).toHaveBeenCalledTimes(answers.length + 2)
  })

  it('reads the switch’s answer only from a well-formed error', async () => {
    const { isLegacyOffAnswer } = await import('./legacy-procurement')
    expect(isLegacyOffAnswer([OFF])).toBe(true)
    expect(isLegacyOffAnswer([null, { message: 7, extensions: { code: 'SERVICE_UNAVAILABLE' } }, { message: OFF.message, extensions: null }])).toBe(false)
    expect(isLegacyOffAnswer(null)).toBe(false)
    expect(isLegacyOffAnswer({ 0: OFF })).toBe(false)
  })

  it('lets a read not marked legacy go while legacy is off, and takes the switch from its answer too', async () => {
    fetchMock.mockResolvedValueOnce(offAnswer())
    await expect(graphqlQuery('{ procurementBuyerProfile }')).rejects.toBeInstanceOf(GraphQLRequestError)
    fetchMock.mockResolvedValueOnce(offAnswer())
    await expect(graphqlQuery('{ procurementBuyerProfile }')).rejects.toBeInstanceOf(GraphQLRequestError)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    await expect(graphqlQuery('{ procurementContract }', {}, { legacy: true })).rejects.toBeInstanceOf(GraphQLRequestError)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('lets a read cancelled or past its deadline fail as such, not as legacy off', async () => {
    fetchMock.mockResolvedValueOnce(offAnswer())
    await expect(graphqlQuery('{ procurementProcedure }', {}, { legacy: true })).rejects.toBeInstanceOf(GraphQLRequestError)
    fetchMock.mockImplementation(abortableFetch)
    const late = await graphqlQuery('{ procurementContract }', {}, { legacy: true, signal: AbortSignal.abort(new DOMException('deadline', 'TimeoutError')) }).catch((error: unknown) => error)
    expect(isGraphQLTimeout(late)).toBe(true)
    const cancelled = new AbortController()
    cancelled.abort()
    await expect(graphqlQuery('{ procurementContract }', {}, { legacy: true, signal: cancelled.signal })).rejects.toBe(cancelled.signal.reason)
    fetchMock.mockReset()
  })

})
