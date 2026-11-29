import { afterEach, describe, expect, it, vi } from 'vitest'
import { GraphQLRequestError } from '@/lib/graphql/graphql-client'
import { RETRY_AFTER_CAP_MS, createQueryClient, queryRetryDelay, retryAfterMs, retryOnlyWhenAsked, shouldRetryQuery } from './queryClient'

const removedField = () =>
  new GraphQLRequestError('GraphQL errors: Cannot query field', {
    graphQLErrors: [
      { message: 'Unknown type "ElectionCatalogFilter".', locations: [{ line: 1, column: 32 }] },
      { message: 'Cannot query field "electionCatalog" on type "Query".', locations: [{ line: 1, column: 69 }] },
    ],
  })
const fieldError = (code?: string) =>
  new GraphQLRequestError('GraphQL errors: field', {
    graphQLErrors: [{ message: 'field', path: ['electionContests'], ...(code ? { extensions: { code } } : {}) }],
  })

describe('shouldRetryQuery', () => {
  it('never retries a document the server rejects before running it', () => {
    expect(shouldRetryQuery(0, removedField())).toBe(false)
  })

  it('never retries a refused input or a missing record', () => {
    expect(shouldRetryQuery(0, fieldError('INVALID_INPUT'))).toBe(false)
    expect(shouldRetryQuery(0, fieldError('NOT_FOUND'))).toBe(false)
    expect(shouldRetryQuery(0, fieldError('BAD_USER_INPUT'))).toBe(false)
  })

  it('never retries a client error status, except a timeout or a rate limit', () => {
    expect(shouldRetryQuery(0, new GraphQLRequestError('400', { status: 400 }))).toBe(false)
    expect(shouldRetryQuery(0, new GraphQLRequestError('408', { status: 408 }))).toBe(true)
    expect(shouldRetryQuery(0, new GraphQLRequestError('429', { status: 429 }))).toBe(true)
  })

  it('retries once a network failure, a timeout, a 5xx or a field that failed for another reason', () => {
    for (const error of [
      new GraphQLRequestError('GraphQL request failed: fetch failed'),
      new GraphQLRequestError('timed out', { timedOut: true }),
      new GraphQLRequestError('502', { status: 502 }),
      fieldError('INTERNAL_SERVER_ERROR'),
      fieldError(),
      new TypeError('Failed to fetch'),
    ]) {
      expect(shouldRetryQuery(0, error)).toBe(true)
      expect(shouldRetryQuery(1, error)).toBe(false)
    }
  })

  it('retries a request-level error that points nowhere in the document', () => {
    expect(shouldRetryQuery(0, new GraphQLRequestError('context', { graphQLErrors: [{ message: 'Internal server error' }] }))).toBe(true)
  })

  it('a mixed answer stays retryable when any field failed for another reason', () => {
    const mixed = new GraphQLRequestError('mixed', {
      graphQLErrors: [
        { message: 'refused', path: ['a'], extensions: { code: 'INVALID_INPUT' } },
        { message: 'db', path: ['b'], extensions: { code: 'INTERNAL_SERVER_ERROR' } },
      ],
    })
    expect(shouldRetryQuery(0, mixed)).toBe(true)
  })

  it('is the client default', () => {
    expect(createQueryClient().getDefaultOptions().queries?.retry).toBe(shouldRetryQuery)
  })
})

const busy = (code: string, retryAfterSeconds?: unknown) =>
  new GraphQLRequestError('GraphQL errors: busy', {
    graphQLErrors: [{ message: 'busy', path: ['r'], extensions: { code, ...(retryAfterSeconds === undefined ? {} : { retryAfterSeconds }) } }],
  })

/** TanStack Query's own default delay, which the library does not export. */
const libraryDefault = (failureCount: number) => Math.min(1000 * 2 ** failureCount, 30_000)

describe('retryAfterMs', () => {
  it('reads the wait a retryable field error asks for, capped', () => {
    expect(retryAfterMs(busy('SERVICE_UNAVAILABLE', 5))).toBe(5_000)
    expect(retryAfterMs(busy('GATEWAY_TIMEOUT', 2))).toBe(2_000)
    expect(retryAfterMs(busy('SERVICE_UNAVAILABLE', 60))).toBe(RETRY_AFTER_CAP_MS)
    expect(retryAfterMs(busy('SERVICE_UNAVAILABLE', 0.5))).toBe(500)
  })

  it('says nothing for another code, no wait, a wait that is no positive number, or another error', () => {
    expect(retryAfterMs(busy('INTERNAL_SERVER_ERROR', 5))).toBeNull()
    expect(retryAfterMs(busy('SERVICE_UNAVAILABLE'))).toBeNull()
    for (const odd of [0, -3, '5', Number.NaN, Number.POSITIVE_INFINITY, null]) expect(retryAfterMs(busy('SERVICE_UNAVAILABLE', odd))).toBeNull()
    expect(retryAfterMs(new GraphQLRequestError('502', { status: 502 }))).toBeNull()
    expect(retryAfterMs(new TypeError('Failed to fetch'))).toBeNull()
  })

  it('takes the longest wait when several fields ask', () => {
    const both = new GraphQLRequestError('both', {
      graphQLErrors: [
        { message: 'a', path: ['a'], extensions: { code: 'SERVICE_UNAVAILABLE', retryAfterSeconds: 2 } },
        { message: 'b', path: ['b'], extensions: { code: 'SERVICE_UNAVAILABLE', retryAfterSeconds: 7 } },
      ],
    })
    expect(retryAfterMs(both)).toBe(7_000)
  })
})

describe('queryRetryDelay', () => {
  afterEach(() => vi.useRealTimers())

  it('waits as the server asks in the browser, and keeps the library default for everything else', () => {
    expect(queryRetryDelay(1, busy('SERVICE_UNAVAILABLE', 5))).toBe(5_000)
    for (let failures = 0; failures < 7; failures += 1) {
      for (const error of [busy('SERVICE_UNAVAILABLE'), busy('GATEWAY_TIMEOUT'), new GraphQLRequestError('502', { status: 502 }), new TypeError('Failed to fetch')]) {
        expect(queryRetryDelay(failures, error)).toBe(libraryDefault(failures))
      }
    }
  })

  it('never makes a server render wait on it', () => {
    const realWindow = globalThis.window
    Reflect.deleteProperty(globalThis, 'window')
    try {
      expect(queryRetryDelay(1, busy('SERVICE_UNAVAILABLE', 5))).toBe(libraryDefault(1))
    } finally {
      Object.defineProperty(globalThis, 'window', { value: realWindow, configurable: true, writable: true })
    }
  })

  it('is the client default: one retry, after the wait asked', async () => {
    vi.useFakeTimers()
    const client = createQueryClient()
    expect(client.getDefaultOptions().queries?.retryDelay).toBe(queryRetryDelay)
    const read = vi.fn<() => Promise<string>>().mockRejectedValueOnce(busy('SERVICE_UNAVAILABLE', 5)).mockResolvedValueOnce('ranking')
    // The client's own retry policy: none given here.
    const answer = client.fetchQuery({ queryKey: ['retry-after'], queryFn: read })
    await vi.advanceTimersByTimeAsync(0)
    expect(read).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(4_999)
    expect(read).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    await expect(answer).resolves.toBe('ranking')
    expect(read).toHaveBeenCalledTimes(2)
  })

  it('stops after the one retry when the API stays busy', async () => {
    vi.useFakeTimers()
    const client = createQueryClient()
    const read = vi.fn<() => Promise<string>>().mockRejectedValue(busy('SERVICE_UNAVAILABLE', 5))
    const answer = client.fetchQuery({ queryKey: ['still-busy'], queryFn: read })
    const settled = expect(answer).rejects.toThrow('busy')
    await vi.advanceTimersByTimeAsync(60_000)
    await settled
    expect(read).toHaveBeenCalledTimes(2)
  })

  it('reads the longest wait of a very long error list without throwing', () => {
    const many = new GraphQLRequestError('503', {
      status: 503,
      graphQLErrors: Array.from({ length: 200_000 }, (_, index) => ({ message: 'busy', path: ['r'], extensions: { code: 'SERVICE_UNAVAILABLE', retryAfterSeconds: index === 7 ? 3 : 1 } })),
    })
    expect(retryAfterMs(many)).toBe(3_000)
  })

  it('never throws on a malformed error entry: the library default applies', () => {
    const malformed = new GraphQLRequestError('503', { status: 503, graphQLErrors: [null as unknown as { message: string }] })
    expect(retryAfterMs(malformed)).toBeNull()
    expect(queryRetryDelay(0, malformed)).toBe(libraryDefault(0))
  })
})

describe('retryOnlyWhenAsked', () => {
  it('retries once, only when the server asks for a wait', () => {
    expect(retryOnlyWhenAsked(0, busy('SERVICE_UNAVAILABLE', 5))).toBe(true)
    expect(retryOnlyWhenAsked(1, busy('SERVICE_UNAVAILABLE', 5))).toBe(false)
    expect(retryOnlyWhenAsked(0, busy('SERVICE_UNAVAILABLE'))).toBe(false)
    expect(retryOnlyWhenAsked(0, new GraphQLRequestError('502', { status: 502 }))).toBe(false)
  })
})
