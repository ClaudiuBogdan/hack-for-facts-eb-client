import { ApiAuthRequiredError, ApiAuthUnavailableError } from '@/lib/api/auth-required'

/**
 * Auth state shared by the page and the lazily loaded Clerk runtime.
 *
 * The page never imports Clerk. It reads this store; `clerk-runtime.tsx`, once
 * loaded, publishes Clerk's state into it. See
 * docs/performance/2026-11-17-landing/clerk-on-demand.md.
 */

// Public, provider-agnostic user shape used across the app
export type AuthUser = {
  readonly id: string
  readonly firstName?: string | null
  readonly lastName?: string | null
  readonly email?: string | null
}

export type AuthContextValue = {
  readonly isEnabled: boolean
  readonly isLoaded: boolean
  readonly isSignedIn: boolean
  readonly user: AuthUser | null
  readonly signOut: () => Promise<void>
}

export type ClerkWidgetKind = 'sign-in' | 'sign-up'

export type ClerkWidget = {
  readonly id: string
  readonly kind: ClerkWidgetKind
  readonly node: HTMLElement
  readonly props: Readonly<Record<string, unknown>>
}

/** The part of a loaded Clerk instance the page calls directly. */
export type ClerkHandle = {
  readonly signOut: (options?: { redirectUrl?: string }) => Promise<unknown>
}

export type AuthSnapshot = {
  /** The latest state. The page shows it only once the gate is open. */
  readonly value: AuthContextValue
  /** The SSR stream has ended and no streamed boundary is pending: the page may show `value`. */
  readonly gateOpen: boolean
  readonly clerkRequested: boolean
  readonly clerkLoaded: boolean
  readonly clerkUnavailable: boolean
  readonly widgets: readonly ClerkWidget[]
}

const signOutNoop = () => Promise.resolve()

/** Clerk configured, no session in this browser, Clerk not loaded. */
export const ANONYMOUS_AUTH_VALUE: AuthContextValue = Object.freeze({
  isEnabled: true,
  isLoaded: true,
  isSignedIn: false,
  user: null,
  signOut: signOutNoop,
})

/**
 * Clerk configured, state not known yet: what the server renders and the
 * browser hydrates with, and what shows while Clerk loads for a session.
 */
export const LOADING_AUTH_VALUE: AuthContextValue = Object.freeze({
  isEnabled: true,
  isLoaded: false,
  isSignedIn: false,
  user: null,
  signOut: signOutNoop,
})

const INITIAL_SNAPSHOT: AuthSnapshot = Object.freeze({
  value: LOADING_AUTH_VALUE,
  gateOpen: false,
  clerkRequested: false,
  clerkLoaded: false,
  clerkUnavailable: false,
  widgets: Object.freeze([]) as readonly ClerkWidget[],
})

export const CLERK_LOAD_TIMEOUT_MS = 10_000

let snapshot: AuthSnapshot = INITIAL_SNAPSHOT
let clerkHandle: ClerkHandle | null = null
export type AuthOwner = { readonly userId: string; readonly generation: number }
let owner: AuthOwner | null = null
let documentOwner: AuthOwner | null = null
let documentSessionEnd: AbortController | null = null
let generation = 0
let sessionId: string | null = null
let loadedWaiters: Array<(ready: boolean) => void> = []
const listeners = new Set<() => void>()

function emit(next: AuthSnapshot) {
  const userId = next.value.isLoaded && next.value.isSignedIn ? next.value.user?.id : undefined
  if (owner?.userId !== userId) owner = userId ? { userId, generation: ++generation } : null
  documentOwner ??= owner
  if (documentOwner && documentOwner !== owner) documentSessionEnd?.abort()
  snapshot = next
  for (const listener of listeners) listener()
}

function sameUser(a: AuthUser | null, b: AuthUser | null): boolean {
  if (a === b) return true
  if (!a || !b) return false
  return a.id === b.id && a.firstName === b.firstName && a.lastName === b.lastName && a.email === b.email
}

function sameProps(a: Readonly<Record<string, unknown>>, b: Readonly<Record<string, unknown>>): boolean {
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every((key) => Object.is(a[key], b[key]))
}

/** Signs out through whichever Clerk instance has loaded; stable, so the value only changes with the state. */
async function signOutThroughClerk(options?: { readonly redirectUrl?: string }): Promise<void> {
  const initiatingOwner = owner
  try {
    if (!clerkHandle) {
      authStore.requestClerk({ forSession: true })
      if (!(await authStore.whenClerkLoaded())) throw new ApiAuthUnavailableError()
    }
    if (!clerkHandle) throw new ApiAuthUnavailableError()
    if (initiatingOwner && initiatingOwner !== owner) throw new ApiAuthRequiredError()
    await clerkHandle.signOut(options)
  } catch (error) {
    signOutErrorReporter(error)
    throw error
  }
}

let signOutErrorReporter: (error: unknown) => void = () => undefined

export function verifiedAuthValue(userId: string): AuthContextValue {
  return { isEnabled: true, isLoaded: true, isSignedIn: true, user: { id: userId }, signOut: signOutThroughClerk }
}

export const authStore = {
  signOut: signOutThroughClerk,

  /** Private work created by this document belongs to its first signed-in session. */
  isReplacingSession(): boolean {
    return documentOwner !== null && documentOwner !== owner
  },

  getDocumentUserId(): string | null {
    return documentOwner?.userId ?? null
  },

  /** Cancels network and response-body reads when the initiating session leaves. */
  getDocumentSessionSignal(): AbortSignal {
    documentSessionEnd ??= new AbortController()
    if (authStore.isReplacingSession()) documentSessionEnd.abort()
    return documentSessionEnd.signal
  },

  getOwner(userId?: string): AuthOwner | null {
    return userId && owner?.userId !== userId ? null : owner
  },

  subscribe(listener: () => void): () => void {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },

  getSnapshot(): AuthSnapshot {
    return snapshot
  },

  getServerSnapshot(): AuthSnapshot {
    return INITIAL_SNAPSHOT
  },

  /** The browser received this identity from a verified document response. */
  seedVerifiedSession(userId: string): void {
    if (!snapshot.clerkLoaded && !snapshot.value.isLoaded) {
      emit({ ...snapshot, value: verifiedAuthValue(userId), clerkRequested: true })
    }
  },

  /** No streamed boundary is pending any more: the page may show the state. */
  openGate(): void {
    if (snapshot.gateOpen) return
    emit({ ...snapshot, gateOpen: true })
  },

  /** No session in this browser: the signed-out state, without Clerk. Clerk's own state, once loaded, wins. */
  publishAnonymous(): void {
    if (snapshot.clerkLoaded || snapshot.value.isSignedIn || snapshot.value === ANONYMOUS_AUTH_VALUE) return
    emit({ ...snapshot, value: ANONYMOUS_AUTH_VALUE })
  },

  /**
   * Load Clerk. For a session (`forSession`), show the loading state until
   * Clerk publishes; for a widget, keep what is shown (the sign-in page of an
   * anonymous visitor stays signed out while its form loads).
   */
  requestClerk({ forSession }: { readonly forSession: boolean }): void {
    const value = forSession && !snapshot.clerkLoaded && !snapshot.value.isSignedIn ? LOADING_AUTH_VALUE : snapshot.value
    if (snapshot.clerkRequested && value === snapshot.value) return
    emit({ ...snapshot, clerkRequested: true, value })
  },

  /**
   * Clerk's state. Before its first load an unloaded state changes nothing;
   * after it, every state is published as Clerk reports it, including the
   * unloaded one Clerk passes through while a session changes (sign-out).
   * Publishing the same state again changes nothing.
   */
  publishClerk(
    state: { readonly isLoaded: boolean; readonly isSignedIn: boolean; readonly user: AuthUser | null; readonly sessionId?: string | null },
    handle: ClerkHandle,
  ): void {
    if (!state.isLoaded && !snapshot.clerkLoaded) return
    clerkHandle = handle
    const user = state.isLoaded && state.isSignedIn ? state.user : null
    const isLoaded = state.isLoaded && (!state.isSignedIn || user !== null)
    const changedSession = !!(user && sessionId && state.sessionId && sessionId !== state.sessionId)
    if (changedSession) owner = null
    if (state.isLoaded) sessionId = user ? state.sessionId ?? null : null
    const current = snapshot.value
    const unchanged = snapshot.clerkLoaded
      && !snapshot.clerkUnavailable && !changedSession
      && current.signOut === signOutThroughClerk
      && current.isLoaded === isLoaded
      && current.isSignedIn === (user !== null)
      && sameUser(current.user, user)
    if (!unchanged) {
      const value: AuthContextValue = {
        isEnabled: true,
        isLoaded,
        isSignedIn: user !== null,
        user,
        signOut: signOutThroughClerk,
      }
      emit({ ...snapshot, clerkLoaded: true, clerkUnavailable: false, value })
    }
    const waiters = loadedWaiters
    loadedWaiters = []
    for (const resolve of waiters) resolve(true)
  },

  /** Where a failed sign-out is reported (the runtime passes its logger). */
  setSignOutErrorReporter(report: (error: unknown) => void): void {
    signOutErrorReporter = report
  },

  isClerkLoaded(): boolean {
    return snapshot.clerkLoaded
  },

  /** Resolves when Clerk has loaded, or after `timeoutMs` if it never does. */
  whenClerkLoaded(timeoutMs = CLERK_LOAD_TIMEOUT_MS): Promise<boolean> {
    if (snapshot.clerkLoaded) return Promise.resolve(true)
    if (snapshot.clerkUnavailable) return Promise.resolve(false)
    return new Promise((resolve) => {
      const timer = setTimeout(() => done(false), timeoutMs)
      function done(ready: boolean) {
        clearTimeout(timer)
        loadedWaiters = loadedWaiters.filter((waiter) => waiter !== done)
        if (!ready && !snapshot.clerkUnavailable) emit({ ...snapshot, clerkUnavailable: true })
        resolve(ready)
      }
      loadedWaiters.push(done)
    })
  },

  getClerkHandle(): ClerkHandle | null {
    return clerkHandle
  },

  setWidget(widget: ClerkWidget): void {
    const index = snapshot.widgets.findIndex((entry) => entry.id === widget.id)
    const current = index === -1 ? undefined : snapshot.widgets[index]
    if (current && current.kind === widget.kind && current.node === widget.node && sameProps(current.props, widget.props)) {
      return
    }
    const widgets = index === -1
      ? [...snapshot.widgets, widget]
      : snapshot.widgets.map((entry, position) => (position === index ? widget : entry))
    emit({ ...snapshot, widgets })
  },

  removeWidget(id: string): void {
    if (!snapshot.widgets.some((entry) => entry.id === id)) return
    emit({ ...snapshot, widgets: snapshot.widgets.filter((entry) => entry.id !== id) })
  },
}

/** Test-only: back to the state a fresh page starts in. */
export function resetAuthStoreForTests(): void {
  snapshot = INITIAL_SNAPSHOT
  clerkHandle = null
  owner = null
  documentOwner = null
  documentSessionEnd = null
  sessionId = null
  generation = 0
  signOutErrorReporter = () => undefined
  loadedWaiters = []
  listeners.clear()
}
