import type { QueryClient, Query } from '@tanstack/react-query'
import { ApiAuthUnavailableError, isAuthRequired } from '@/lib/api/auth-required'
import { authStore, type AuthContextValue } from './auth-store'

/**
 * Who a read is made for, as far as the API's paging rule goes (owner,
 * 1 December 2026: a list's first page is open to everyone, later pages need
 * a signed-in visitor). `pending` until the browser knows, `anonymous`, or
 * one signed-in user — never the token itself.
 */
export type AuthScope = 'pending' | 'anonymous' | `user:${string}`

/** The scope an auth value stands for. */
export function authScopeOf(value: AuthContextValue): AuthScope {
  if (!value.isEnabled) return 'anonymous'
  if (!value.isLoaded) return 'pending'
  return value.isSignedIn && value.user ? `user:${value.user.id}` : 'anonymous'
}

/**
 * The cached answers a gated list keeps under one identity: its later pages
 * and continuations. A query marks itself with this meta; its answers are
 * dropped when the identity changes, so no page read for one visitor is ever
 * shown to another.
 */
export const AUTH_SCOPED_META = { authScoped: true } as const

function isAuthScoped(query: Query): boolean {
  return query.meta?.authScoped === true
}

/** A query that holds an answer only one identity may see, or a refusal another identity may not get. */
function heldForIdentity(query: Query): boolean {
  return isAuthScoped(query) || isAuthRequired(query.state.error) || query.state.error instanceof ApiAuthUnavailableError
}

const scopeListeners = new Set<(scope: AuthScope) => void>()
const cookieRenewalListeners = new Set<(userId: string) => void>()

export function notifyAuthCookieRenewed(userId: string): void {
  for (const listener of cookieRenewalListeners) listener(userId)
}

function retryRestoredQueries(queryClient: QueryClient): void {
  // An unauthenticated read may still be in flight when the browser obtains its cookie.
  const held = new Set(queryClient.getQueryCache().findAll({
    predicate: (query) => isAuthRequired(query.state.error) || query.state.error instanceof ApiAuthUnavailableError ||
      (isAuthScoped(query) && query.state.fetchStatus !== 'idle'),
  }))
  if (held.size > 0) void queryClient.resetQueries({ predicate: (query) => held.has(query) })
}

/**
 * Called when the browser's identity changes from one known identity to
 * another (sign-in, sign-out, another user): a module cache that may hold a
 * gated list's later pages clears itself here.
 */
export function onAuthScopeChange(listener: (scope: AuthScope) => void): () => void {
  scopeListeners.add(listener)
  return () => {
    scopeListeners.delete(listener)
  }
}

/** How the page starts over for a new identity; injectable for tests. */
export type AuthScopeChangeOptions = {
  readonly reload?: () => void
}

let unloading = false

/** Starts the page over unless it is already leaving (a sign-out that navigates on its own). */
function reloadPage(): void {
  window.setTimeout(() => {
    if (!unloading) window.location.reload()
  }, RELOAD_DELAY_MS)
}

/** Long enough for a sign-out's own navigation (Clerk's `redirectUrl`) to start first. */
const RELOAD_DELAY_MS = 300

/**
 * What happens when the identity changes between two known ones.
 *
 * - Leaving a signed-in identity (sign-out, another account, in this tab or
 *   another): nothing read for it may stay on screen — not a cached answer,
 *   not an observer's previous rows, not a list's own state of what it had
 *   opened. Reads in flight are cancelled, the cache is cleared and the page
 *   starts over as the new identity.
 * - Signing in (anonymous → user): every read in flight is cancelled (its
 *   answer would land under the new identity), and only the gated answers
 *   are read again — the refusals become pages; an open page needs no new
 *   read. A first read the cancel interrupted is read again, once.
 */
export async function applyAuthScopeChange(queryClient: QueryClient, from: AuthScope, to: AuthScope, options: AuthScopeChangeOptions = {}): Promise<void> {
  for (const listener of scopeListeners) listener(to)
  if (from.startsWith('user:')) {
    void queryClient.cancelQueries()
    queryClient.clear()
    const reload = options.reload ?? reloadPage
    reload()
    return
  }
  await queryClient.cancelQueries()
  await queryClient.resetQueries({ predicate: heldForIdentity })
  // Only reads the cancel left without data and not already being read again (a reset one is).
  await queryClient.refetchQueries({ type: 'active', predicate: (query) => query.state.data === undefined && query.state.fetchStatus === 'idle' })
}

/**
 * Follows the browser's identity and applies `applyAuthScopeChange` on each
 * change between known identities. The first resolution (pending → known)
 * retries sign-in refusals if Clerk restored a session after the SSR read.
 * Browser only; returns the unsubscribe.
 */
export function installAuthScopeSync(queryClient: QueryClient, options: AuthScopeChangeOptions = {}): () => void {
  if (typeof window === 'undefined') return () => undefined
  const startedUnloading = () => { unloading = true }
  const restored = (event: PageTransitionEvent) => {
    unloading = false
    if (event.persisted && authStore.isReplacingSession()) (options.reload ?? reloadPage)()
  }
  window.addEventListener('pagehide', startedUnloading)
  window.addEventListener('pageshow', restored)
  const initial = authScopeOf(authStore.getSnapshot().value)
  let known: AuthScope | null = initial === 'pending' ? null : initial
  let replacingSession = false
  const syncScope = () => {
    const scope = authScopeOf(authStore.getSnapshot().value)
    if (authStore.isReplacingSession()) {
      if (!replacingSession) {
        replacingSession = true
        // The previous document owner is known even if Clerk is still pending.
        void applyAuthScopeChange(queryClient, `user:${authStore.getDocumentUserId()}`, scope, options)
      }
      return
    }
    if (scope === 'pending') return
    if (known !== null && known !== scope) void applyAuthScopeChange(queryClient, known, scope, options)
    if (known === null && scope.startsWith('user:')) {
      retryRestoredQueries(queryClient)
    }
    known = scope
  }
  const unsubscribe = authStore.subscribe(syncScope)
  syncScope()
  const onCookieRenewed = (userId: string) => {
    if (known === `user:${userId}`) retryRestoredQueries(queryClient)
  }
  cookieRenewalListeners.add(onCookieRenewed)
  return () => {
    window.removeEventListener('pagehide', startedUnloading)
    window.removeEventListener('pageshow', restored)
    cookieRenewalListeners.delete(onCookieRenewed)
    unsubscribe()
  }
}
