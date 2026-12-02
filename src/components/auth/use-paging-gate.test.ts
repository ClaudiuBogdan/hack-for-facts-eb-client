import { describe, expect, it } from 'vitest'
import { ApiAuthRequiredError, ApiAuthUnavailableError } from '@/lib/api/auth-required'
import { pagingGateState } from './use-paging-gate'

const anonymous = { isEnabled: true, isLoaded: true, isSignedIn: false }
const signedIn = { isEnabled: true, isLoaded: true, isSignedIn: true }
const pending = { isEnabled: true, isLoaded: false, isSignedIn: false }
const disabled = { isEnabled: false, isLoaded: true, isSignedIn: false }

describe('pagingGateState', () => {
  it('gates an anonymous visitor at the end of the first page only', () => {
    expect(pagingGateState(anonymous, { hasMore: true })).toBe('sign-in')
    expect(pagingGateState(anonymous, { hasMore: false })).toBe('open')
  })

  it('lets a signed-in visitor read on', () => {
    expect(pagingGateState(signedIn, { hasMore: true })).toBe('open')
  })

  it('holds while the visitor is not known yet (server render, hydration)', () => {
    expect(pagingGateState(pending, { hasMore: true })).toBe('pending')
    expect(pagingGateState(pending, { hasMore: false })).toBe('open')
  })

  it('turns a refusal into the control, or the renewal for a session the API rejects', () => {
    expect(pagingGateState(anonymous, { hasMore: false, error: new ApiAuthRequiredError() })).toBe('sign-in')
    expect(pagingGateState(pending, { hasMore: true, error: new ApiAuthRequiredError() })).toBe('pending')
    expect(pagingGateState(signedIn, { hasMore: true, error: new ApiAuthUnavailableError() })).toBe('pending')
    expect(pagingGateState(signedIn, { hasMore: true, error: new ApiAuthRequiredError() })).toBe('renew')
    expect(pagingGateState(anonymous, { hasMore: true, error: new Error('network') })).toBe('sign-in')
    expect(pagingGateState(signedIn, { hasMore: true, error: new Error('network') })).toBe('open')
  })

  it('offers nothing without a sign-in configured, unless the API refuses', () => {
    expect(pagingGateState(disabled, { hasMore: true })).toBe('open')
    expect(pagingGateState(disabled, { hasMore: true, error: new ApiAuthRequiredError() })).toBe('sign-in')
  })
})
