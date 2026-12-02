import { describe, expect, it } from 'vitest'
import { GraphQLRequestError } from '@/lib/graphql/graphql-client'
import { ApiAuthRequiredError, hasAuthRequiredEntry, isAuthRequired, isAuthRequiredBody } from './auth-required'
import { shouldRetryQuery } from '@/lib/queryClient'

describe('the paging refusal (AUTH_REQUIRED)', () => {
  it('reads the GraphQL entry with or without a path', () => {
    expect(hasAuthRequiredEntry([{ message: 'x', extensions: { code: 'AUTH_REQUIRED' } }])).toBe(true)
    expect(hasAuthRequiredEntry([{ message: 'x', path: ['legalActs'], extensions: { code: 'AUTH_REQUIRED' } }])).toBe(true)
    expect(hasAuthRequiredEntry([null, { message: 'x', extensions: { code: 'INVALID_INPUT' } }])).toBe(false)
    expect(hasAuthRequiredEntry(undefined)).toBe(false)
  })

  it('reads the REST/Nitro body only on a 401, in its three shapes', () => {
    expect(isAuthRequiredBody(401, { code: 'AUTH_REQUIRED' })).toBe(true)
    expect(isAuthRequiredBody(401, { error: 'AUTH_REQUIRED' })).toBe(true)
    expect(isAuthRequiredBody(401, { ok: false, error: { code: 'AUTH_REQUIRED', message: 'Sign in' } })).toBe(true)
    expect(isAuthRequiredBody(403, { code: 'AUTH_REQUIRED' })).toBe(false)
    expect(isAuthRequiredBody(401, { code: 'UNAUTHENTICATED' })).toBe(false)
    expect(isAuthRequiredBody(401, null)).toBe(false)
  })

  it('recognises every transport’s error, and nothing else', () => {
    const graphql = new GraphQLRequestError('x', { graphQLErrors: [{ message: 'x', extensions: { code: 'AUTH_REQUIRED' } }] })
    expect(isAuthRequired(graphql)).toBe(true)
    expect(isAuthRequired(new ApiAuthRequiredError())).toBe(true)
    expect(isAuthRequired(new GraphQLRequestError('x', { graphQLErrors: [{ message: 'x', extensions: { code: 'NOT_FOUND' } }] }))).toBe(false)
    expect(isAuthRequired(new Error('AUTH_REQUIRED'))).toBe(false)
    expect(isAuthRequired(null)).toBe(false)
  })

  it('is never retried by the query client', () => {
    expect(shouldRetryQuery(0, new ApiAuthRequiredError())).toBe(false)
    expect(shouldRetryQuery(0, new GraphQLRequestError('x', { graphQLErrors: [{ message: 'x', extensions: { code: 'AUTH_REQUIRED' } }] }))).toBe(false)
    expect(shouldRetryQuery(0, new Error('network'))).toBe(true)
  })
})
