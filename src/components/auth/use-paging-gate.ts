import { readSsrUserId } from '@/lib/api/request-credentials'
import { ApiAuthUnavailableError, isAuthRequired } from '@/lib/api/auth-required'
import { authKey, useOptionalAuth } from '@/lib/auth'
import { authScopeOf, type AuthScope } from '@/lib/auth/auth-scope'
import { authStore, type AuthContextValue } from '@/lib/auth/auth-store'

/**
 * Whether a list may read past its first page (owner, 1 December 2026: the
 * first page of an index list is open to everyone; later pages, continuations
 * and full exports need a signed-in visitor).
 *
 * - `pending`: the browser does not know the visitor yet (the server render
 *   and hydration): show the first page and no way further yet, and fetch
 *   nothing past it.
 * - `open`: read on as before.
 * - `sign-in`: an anonymous visitor at the end of the first page, or the API
 *   refused the next one — the list shows `SignInToSeeMore` where its
 *   "next"/"more"/"export" was, with the rows it has still on screen.
 * - `renew`: the API refused a visitor the browser still believes signed in
 *   (an expired or rejected session): offer to sign in again.
 */
export type PagingGateState = 'pending' | 'open' | 'sign-in' | 'renew'

type AuthFacts = Pick<AuthContextValue, 'isEnabled' | 'isLoaded' | 'isSignedIn'>

/** No `<AuthProvider>` mounted (a test, an embed): nothing to sign in to, the API decides. */
const NO_PROVIDER: AuthFacts = { isEnabled: false, isLoaded: true, isSignedIn: false }

function useAuthFacts(): AuthFacts {
  return useOptionalAuth() ?? NO_PROVIDER
}

export type PagingGateInput = {
  /** The list has more beyond what is shown (or the reader asked for more: a later page, an export). */
  readonly hasMore: boolean
  /** The last read's error, if any: a refusal (`AUTH_REQUIRED`) gates whatever `hasMore` says. */
  readonly error?: unknown
}

/** The gate for one list, from the visitor's auth state: pure, for tests and non-React callers. */
export function pagingGateState(auth: AuthFacts, { hasMore, error }: PagingGateInput): PagingGateState {
  if (error instanceof ApiAuthUnavailableError || (auth.isEnabled && !auth.isLoaded && (hasMore || isAuthRequired(error)))) return 'pending'
  if (error != null && isAuthRequired(error)) return auth.isSignedIn ? 'renew' : 'sign-in'
  if (!hasMore) return 'open'
  // No sign-in configured (a local build without Clerk): nothing to offer; the API decides.
  if (!auth.isEnabled) return 'open'
  return auth.isSignedIn ? 'open' : 'sign-in'
}

/** The gate for one list, following the visitor's auth state. */
export function usePagingGate(input: PagingGateInput): PagingGateState {
  return pagingGateState(useAuthFacts(), input)
}

/** Use page one when the visitor's session is absent or still unknown. */
export function useHoldLaterPage(isLaterPage: boolean): boolean {
  const auth = useAuthFacts()
  if (!isLaterPage || !auth.isEnabled) return false
  return !(auth.isLoaded && auth.isSignedIn)
}

/** Use the verified request identity on the server and the current auth state in the browser. */
export function canReadLaterPagesNow(): boolean {
  if (!authKey) return true
  if (typeof window === 'undefined') return readSsrUserId() !== null
  const value = authStore.getSnapshot().value
  return value.isLoaded && value.isSignedIn
}

/** Who the browser reads for now (`pending`, `anonymous`, `user:<id>`): for the key of a gated list's later pages. */
export function useAuthScope(): AuthScope {
  return authScopeOf(useOptionalAuth() ?? { ...NO_PROVIDER, user: null, signOut: () => Promise.resolve() })
}
