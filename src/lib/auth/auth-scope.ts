import type { QueryClient, Query } from '@tanstack/react-query'
import { isAuthRequired } from '@/lib/api/auth-required'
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
  return isAuthScoped(query) || isAuthRequired(query.state.error)
}

const scopeListeners = new Set<(scope: AuthScope) => void>()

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

/**
 * What the query cache does when the identity changes between two known ones.
 *
 * - Every read in flight is cancelled: its answer would land under the new
 *   identity.
 * - Signed in (anonymous → user): only the gated answers are read again —
 *   the refusals become pages, and an open page needs no new read.
 * - Signed out or another user: every gated answer is dropped at once and
 *   read again under the new identity, and inactive answers are dropped.
 */
export async function applyAuthScopeChange(queryClient: QueryClient, from: AuthScope, to: AuthScope): Promise<void> {
  for (const listener of scopeListeners) listener(to)
  await queryClient.cancelQueries()
  if (from === 'anonymous' && to.startsWith('user:')) {
    await queryClient.resetQueries({ predicate: heldForIdentity })
    // A cancelled first read reverts to pending without its data: read it again.
    await queryClient.refetchQueries({ type: 'active', predicate: (query) => query.state.data === undefined })
    return
  }
  queryClient.removeQueries({ type: 'inactive' })
  await queryClient.resetQueries({ predicate: heldForIdentity })
  await queryClient.invalidateQueries({ type: 'active' })
}

/**
 * Follows the browser's identity and applies `applyAuthScopeChange` on each
 * change between known identities. The first resolution (pending → known)
 * changes nothing: what was read meanwhile was read for that identity.
 * Browser only; returns the unsubscribe.
 */
export function installAuthScopeSync(queryClient: QueryClient): () => void {
  if (typeof window === 'undefined') return () => undefined
  const initial = authScopeOf(authStore.getSnapshot().value)
  let known: AuthScope | null = initial === 'pending' ? null : initial
  return authStore.subscribe(() => {
    const scope = authScopeOf(authStore.getSnapshot().value)
    if (scope === 'pending') return
    if (known !== null && known !== scope) void applyAuthScopeChange(queryClient, known, scope)
    known = scope
  })
}
