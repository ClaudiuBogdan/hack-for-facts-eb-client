/* eslint-disable react-refresh/only-export-components */
/**
 * Auth for the app, provider-agnostic. Clerk is loaded only when this browser
 * holds a session or a page shows a Clerk widget; anonymous visitors never load
 * or contact it. See docs/performance/2026-11-17-landing/clerk-on-demand.md.
 */
import React, {
  PropsWithChildren,
  Suspense,
  createContext,
  lazy,
  startTransition,
  useContext,
  useEffect,
  useId,
  useMemo,
  useState,
  useSyncExternalStore,
  type ComponentProps,
} from 'react'
import type { SignIn as ClerkSignIn, SignUp as ClerkSignUp } from '@clerk/react'
import type { LoadedClerk } from '@clerk/react/types'
import { i18n } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import { toast } from 'sonner'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { env } from '@/config/env'
import { ApiAuthRequiredError } from '@/lib/api/auth-required'
import type { CookieSessionState } from '@/lib/api/request-credentials'
import { createLogger } from '@/lib/logger'
import { notifyAuthCookieRenewed } from './auth-scope'
import {
  LOADING_AUTH_VALUE,
  authStore,
  verifiedAuthValue,
  type AuthContextValue,
  type AuthSnapshot,
  type AuthUser,
  type ClerkWidgetKind,
} from './auth-store'
import { AUTH_SIGN_IN_PATH, AUTH_SIGN_UP_PATH } from './constants'
import { readSessionHint } from './session-hint'
import { inspectClerkCookies, isFreshClerkSession, type ClerkSessionCookie } from './session-cookie'

export type { AuthUser } from './auth-store'
export { AUTH_ACCOUNT_URL, AUTH_SIGN_IN_PATH, AUTH_SIGN_UP_PATH } from './constants'

const logger = createLogger('auth')

declare global {
  interface Window {
    Clerk?: LoadedClerk
    __APP_AUTH__?: { readonly userId: string }
  }
}

/**
 * The live value, and the value the server rendered. A component that is
 * hydrating reads the server's, so its first render matches the server HTML
 * even when the live value has moved on (a boundary that hydrates late).
 */
type AuthContextState = {
  readonly value: AuthContextValue
  readonly serverValue: AuthContextValue
}

const AuthContext = createContext<AuthContextState | null>(null)

const subscribeNever = () => () => undefined
const NO_CONTEXT: AuthContextState = { value: LOADING_AUTH_VALUE, serverValue: LOADING_AUTH_VALUE }

/**
 * The live value, except while the calling component hydrates, when it is the
 * server's. React re-renders a hydrated component on this read only when the
 * two differ: never while the gate is closed (they are the same object), so
 * auth adds no synchronous re-render that could discard a nested boundary
 * still waiting for its code or data. A boundary hydrating after the gate has
 * opened gets the server value first (no mismatch), then the live one.
 */
function useAuthContextValue(): AuthContextValue | null {
  const ctx = useContext(AuthContext)
  const state = ctx ?? NO_CONTEXT
  const value = useSyncExternalStore(subscribeNever, () => state.value, () => state.serverValue)
  return ctx ? value : null
}

const ClerkRuntime = lazy(() => import('./clerk-runtime'))

export const AUTH_CLERK_APPEARANCE = {
  options: {
    socialButtonsVariant: 'blockButton',
  },
  elements: {
    socialButtonsRoot: 'w-full',
    socialButtons: 'grid w-full grid-cols-1 !grid-cols-1 gap-3',
    socialButtonsBlockButton: 'flex w-full !w-full justify-start rounded-lg border border-border bg-background px-4 py-3 shadow-none hover:bg-accent hover:text-accent-foreground',
    socialButtonsBlockButtonText: 'flex-1 text-left text-sm font-medium',
    socialButtonsProviderIcon: 'mr-3 shrink-0',
  },
} satisfies NonNullable<ComponentProps<typeof ClerkSignIn>['appearance']>

function createNoopAuthContextValue(isSSR = false): AuthContextValue {
  return {
    isEnabled: false,
    // SSR: false, as the browser hydrates with it; client without key: true (auth disabled)
    isLoaded: !isSSR,
    isSignedIn: false,
    user: null,
    signOut: () => Promise.resolve(),
  }
}

function isAuthRoutePath(pathname: string): boolean {
  return [AUTH_SIGN_IN_PATH, AUTH_SIGN_UP_PATH]
    .some(path => pathname === path || pathname.startsWith(`${path}/`))
}

function normalizeAuthRedirectUrl(target: string | undefined): string | undefined {
  if (!target || typeof window === 'undefined') {
    return undefined
  }

  try {
    const url = new URL(target, window.location.origin)

    if (url.protocol !== window.location.protocol || url.origin !== window.location.origin ||
      url.username || url.password || isAuthRoutePath(url.pathname)) {
      return undefined
    }

    return url.toString()
  } catch {
    return undefined
  }
}

function requestedAuthRedirectUrl(): string | undefined {
  if (typeof window === 'undefined') return undefined
  const targets = new URLSearchParams(window.location.search).getAll('redirect_url')
  if (targets.length === 0) return undefined
  return targets.length === 1 ? normalizeAuthRedirectUrl(targets[0]) ?? '/' : '/'
}

const AUTH_RETURN_STORAGE_KEY = 'transparenta:auth-return'
const AUTH_RETURN_MAX_AGE_MS = 15 * 60_000

/** A same-tab handoff to load Clerk even if its cookies arrive after navigation. */
function rememberAuthReturn(target: unknown): void {
  if (!isAuthRoutePath(window.location.pathname)) return
  const destination = normalizeAuthRedirectUrl(typeof target === 'string' ? target : undefined)
  try {
    window.sessionStorage.setItem(AUTH_RETURN_STORAGE_KEY, JSON.stringify({
      pathname: new URL(destination ?? '/', window.location.origin).pathname.replace(/\/+$/u, ''),
      expiresAt: Date.now() + AUTH_RETURN_MAX_AGE_MS,
    }))
  } catch {
    // Clerk can still establish a session when cookies are already present.
  }
}

function isPendingAuthReturn(): boolean {
  if (isAuthRoutePath(window.location.pathname)) return false
  try {
    const stored = window.sessionStorage.getItem(AUTH_RETURN_STORAGE_KEY)
    if (!stored) return false
    const pending = JSON.parse(stored) as { pathname?: string; expiresAt?: number } | null
    const now = Date.now()
    if (!pending || typeof pending.pathname !== 'string' || typeof pending.expiresAt !== 'number' ||
      pending.expiresAt <= now || pending.expiresAt > now + AUTH_RETURN_MAX_AGE_MS) {
      window.sessionStorage.removeItem(AUTH_RETURN_STORAGE_KEY)
      return false
    }
    if (pending.pathname !== window.location.pathname.replace(/\/+$/u, '')) return false
    if (authStore.isClerkLoaded()) window.sessionStorage.removeItem(AUTH_RETURN_STORAGE_KEY)
    return true
  } catch {
    return false
  }
}

const CLERK_REDIRECT_OVERRIDES = [
  'sign_in_force_redirect_url', 'sign_in_fallback_redirect_url',
  'sign_up_force_redirect_url', 'sign_up_fallback_redirect_url',
]

/** Use one validated return URL before Clerk reads its higher-priority query parameters. */
export function normalizeAuthRedirectSearch(): void {
  const url = new URL(window.location.href)
  if (!isAuthRoutePath(url.pathname)) return
  const overrides = new Set(CLERK_REDIRECT_OVERRIDES.flatMap(name => url.searchParams.getAll(name)))
  if (overrides.size === 0) return
  for (const name of CLERK_REDIRECT_OVERRIDES) url.searchParams.delete(name)
  if (!url.searchParams.has('redirect_url')) {
    const [target] = overrides
    url.searchParams.set('redirect_url', (overrides.size === 1 && normalizeAuthRedirectUrl(target)) || '/')
  }
  window.history.replaceState(window.history.state, '', url)
}

export function buildAuthNavigationTarget(destinationPath: string, redirectUrl?: string): string {
  const normalizedRedirectUrl = normalizeAuthRedirectUrl(redirectUrl)

  if (typeof window === 'undefined') {
    return destinationPath
  }

  const destination = new URL(destinationPath, window.location.origin)

  if (normalizedRedirectUrl) {
    destination.searchParams.set('redirect_url', normalizedRedirectUrl)
  }

  return `${destination.pathname}${destination.search}${destination.hash}`
}

function prepareAuthButtonChild(
  children: React.ReactNode,
  redirectUrl: string | undefined,
  destination: string,
): React.ReactNode {
  if (!React.isValidElement<{ onClick?: (event: React.MouseEvent) => void }>(children)) {
    return children
  }

  const originalOnClick = children.props.onClick

  return React.cloneElement<{ onClick?: (event: React.MouseEvent) => void }>(children, {
    onClick: (event: React.MouseEvent) => {
      originalOnClick?.(event)
      if (!event.defaultPrevented && typeof window !== 'undefined') {
        window.location.assign(buildAuthNavigationTarget(destination, redirectUrl ?? window.location.href))
      }
    },
  })
}

/**
 * A streamed boundary React has not revealed yet: its content still waits in a
 * hidden `S:` segment, or its marker still reads pending (`<!--$?-->`). React
 * 19.2 reveals completed boundaries in batches on a timer, so some are still
 * pending after the document has finished parsing.
 */
export function hasPendingStreamedBoundary(root: Document = document): boolean {
  if (root.querySelector('div[hidden][id^="S:"]')) return true
  const walker = root.createTreeWalker(root.body ?? root, NodeFilter.SHOW_COMMENT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if ((node as Comment).data === '$?') return true
  }
  return false
}

const STREAM_SETTLE_POLL_MS = 100
export const STREAM_SETTLE_CAP_MS = 10_000

/**
 * Resolves once the document has finished parsing (the SSR stream has ended)
 * and every streamed boundary has been revealed, or after 10 s at most from
 * the call, whichever comes first; or never, once `isActive` turns false. A
 * state change reaching a boundary that is still pending makes React render it
 * on the client and drop its server HTML.
 */
async function whenStreamSettled(isActive: () => boolean): Promise<void> {
  const deadline = Date.now() + STREAM_SETTLE_CAP_MS
  while (Date.now() < deadline && (document.readyState === 'loading' || hasPendingStreamedBoundary())) {
    await new Promise((resolve) => setTimeout(resolve, STREAM_SETTLE_POLL_MS))
    if (!isActive()) return
  }
}

/** Reads the session cookie: a session loads Clerk, none shows the signed-out state. */
async function applySessionHint(publishableKey: string): Promise<void> {
  const { session, mayRestore } = await inspectClerkCookies(document.cookie, publishableKey)
  const returning = isPendingAuthReturn()
  if (mayRestore || returning || authStore.getSnapshot().value.isSignedIn || (await readSessionHint(publishableKey)) === 'signed-in') {
    authStore.requestClerk({ forSession: true })
    if ((mayRestore || returning) && (!session || !isFreshClerkSession(session))) {
      await refreshBrowserCookieSession(publishableKey)
    } else {
      reportRenewedCookie(session)
    }
  } else {
    browserNeedsCookie = false
    authStore.publishAnonymous()
  }
}

function startClerkOnDemand(publishableKey: string): () => void {
  let active = true
  const isActive = () => active

  const checkSession = () => {
    void applySessionHint(publishableKey).catch((error: unknown) => {
      logger.error('Failed to read the session hint', { error: error instanceof Error ? error.message : String(error) })
      authStore.requestClerk({ forSession: true })
    })
  }

  // Runs after the shell's hydration commit. Clerk starts loading at once for
  // a session (token reads wait for it); what the page shows changes only
  // once no server boundary is pending.
  let watching = false
  let wasReady = authStore.isClerkLoaded()
  function watchClerk() {
    if (!wasReady && authStore.isClerkLoaded()) {
      wasReady = true
      checkSession()
    }
    if (watching || !authStore.getSnapshot().clerkRequested) return
    watching = true
    void authStore.whenClerkLoaded()
  }
  const stopWaiting = authStore.subscribe(watchClerk)
  watchClerk()
  checkSession()
  void whenStreamSettled(isActive).then(() => {
    if (active) authStore.openGate()
  })

  // A sign-in in another tab or window: check again when this one comes back.
  const onReturn = () => {
    if (active && document.visibilityState === 'visible') checkSession()
  }
  document.addEventListener('visibilitychange', onReturn)
  window.addEventListener('focus', onReturn)
  window.addEventListener('online', onReturn)

  return () => {
    active = false
    stopWaiting()
    document.removeEventListener('visibilitychange', onReturn)
    window.removeEventListener('focus', onReturn)
    window.removeEventListener('online', onReturn)
  }
}

/**
 * The store's state, hydrated with the server's and then updated in a
 * transition. A transition waits for a server boundary whose hydration is
 * still suspended (its streamed data not in the cache yet) instead of
 * discarding its HTML, which a synchronous update such as
 * `useSyncExternalStore`'s would do.
 */
function useAuthSnapshot(): AuthSnapshot {
  const [snapshot, setSnapshot] = useState(authStore.getServerSnapshot)

  useEffect(() => {
    const sync = () => startTransition(() => setSnapshot(authStore.getSnapshot()))
    sync()
    return authStore.subscribe(sync)
  }, [])

  return snapshot
}

/**
 * Mounts Clerk as soon as it is requested, from its own synchronous
 * subscription: never part of a page transition, which a suspending render
 * could hold back while a token read waits for Clerk. It renders beside the
 * page and changes no value the page reads, so mounting it is safe at any time.
 */
function ClerkRuntimeSlot({ publishableKey }: { readonly publishableKey: string }) {
  const requested = useSyncExternalStore(
    authStore.subscribe,
    () => authStore.getSnapshot().clerkRequested,
    () => false,
  )
  if (!requested) return null
  return (
    <Suspense fallback={null}>
      <ClerkRuntime publishableKey={publishableKey} />
    </Suspense>
  )
}

function ClerkOnDemandProvider({ publishableKey, ssrUserId, children }: PropsWithChildren<{
  readonly publishableKey: string
  readonly ssrUserId?: string | null
}>) {
  const snapshot = useAuthSnapshot()

  useEffect(() => startClerkOnDemand(publishableKey), [publishableKey])
  useEffect(() => {
    if (!snapshot.clerkUnavailable) return
    toast.error(i18n._(msg`Something went wrong.`), {
      action: { label: i18n._(msg`Try again`), onClick: () => window.location.reload() },
    })
  }, [snapshot.clerkUnavailable])

  const serverValue = useMemo(() => ssrUserId ? verifiedAuthValue(ssrUserId) : LOADING_AUTH_VALUE, [ssrUserId])
  const shown = snapshot.gateOpen ? snapshot.value : serverValue
  const state = useMemo<AuthContextState>(() => ({ value: shown, serverValue }), [shown, serverValue])

  // Clerk mounts beside the page, never around it, so its arrival remounts nothing.
  return (
    <AuthContext.Provider value={state}>
      <ClerkRuntimeSlot publishableKey={publishableKey} />
      {children}
    </AuthContext.Provider>
  )
}

/**
 * Auth when Clerk is not configured: disabled, and loaded (there is nothing to
 * load), on the server and in the browser alike. One shared object for both
 * snapshots, so hydration adds no re-render.
 */
const DISABLED_AUTH_VALUE: AuthContextValue = Object.freeze({ ...createNoopAuthContextValue(false) })
const DISABLED_AUTH_STATE: AuthContextState = { value: DISABLED_AUTH_VALUE, serverValue: DISABLED_AUTH_VALUE }

function NoopAuthProvider({ children }: PropsWithChildren) {
  return <AuthContext.Provider value={DISABLED_AUTH_STATE}>{children}</AuthContext.Provider>
}

export function AuthProvider({ publishableKey, ssrUserId, children }: PropsWithChildren<{
  readonly publishableKey?: string
  readonly ssrUserId?: string | null
}>) {
  if (publishableKey) {
    return <ClerkOnDemandProvider publishableKey={publishableKey} ssrUserId={ssrUserId}>{children}</ClerkOnDemandProvider>
  }
  return <NoopAuthProvider>{children}</NoopAuthProvider>
}

export function useAuth() {
  const ctx = useAuthContextValue()
  if (!ctx) {
    if (typeof window === 'undefined') {
      return createNoopAuthContextValue(true)
    }

    throw new Error('useAuth must be used within <AuthProvider>')
  }
  return ctx
}

/**
 * The auth state, or `null` outside an `<AuthProvider>` (a test or an embed
 * that mounts none). Unlike {@link useAuth}, it never throws: for UI that
 * merely adapts to sign-in, such as a list's paging gate.
 */
export function useOptionalAuth(): AuthContextValue | null {
  return useAuthContextValue()
}

/** Bind private data to the account that this render belongs to. */
export function useAuthOwner() {
  const auth = useOptionalAuth()
  const owner = useSyncExternalStore(authStore.subscribe, authStore.getOwner, () => null)
  return auth?.isSignedIn && auth.user?.id === owner?.userId ? owner : null
}

export function useUser() {
  const ctx = useAuth()
  return ctx.user
}

/**
 * The signed-in user, or `null` when auth is not configured or no
 * `<AuthProvider>` is mounted.
 *
 * Unlike {@link useUser}, this never throws. Use it where the user is optional
 * context for the UI (e.g. deciding whether to offer contact fields) rather
 * than a precondition for rendering at all — a component that merely adapts to
 * sign-in state should not force every test and every embed to mount a
 * provider.
 */
export function useOptionalUser(): AuthUser | null {
  return useAuthContextValue()?.user ?? null
}

// UI wrappers to avoid leaking Clerk primitives
type LegacyRedirectPropKeys = 'redirectUrl' | 'afterSignInUrl' | 'afterSignUpUrl'
type LegacyRedirectPropKeysWithSnakeCase =
  | LegacyRedirectPropKeys
  | 'after_sign_in_url'
  | 'after_sign_up_url'

function omitLegacyRedirectProps<T extends Record<string, unknown>>(
  props: T,
): Omit<T, LegacyRedirectPropKeysWithSnakeCase> {
  const {
    redirectUrl: _redirectUrl,
    afterSignInUrl: _afterSignInUrl,
    afterSignUpUrl: _afterSignUpUrl,
    after_sign_in_url: _after_sign_in_url,
    after_sign_up_url: _after_sign_up_url,
    ...rest
  } = props as T & Record<LegacyRedirectPropKeysWithSnakeCase, unknown>
  return rest
}

type AuthSignInProps = Omit<ComponentProps<typeof ClerkSignIn>, LegacyRedirectPropKeys | 'path' | 'routing'> & {
  path?: string
}

type AuthSignUpProps = Omit<ComponentProps<typeof ClerkSignUp>, LegacyRedirectPropKeys | 'path' | 'routing'> & {
  path?: string
}

type AuthSignInButtonProps = PropsWithChildren<{
  fallbackRedirectUrl?: string
}>

type AuthSignUpButtonProps = PropsWithChildren<{
  fallbackRedirectUrl?: string
}>

/**
 * A slot Clerk renders one of its widgets into, through a portal from the
 * Clerk runtime. Mounting it loads Clerk.
 */
function ClerkWidgetSlot({ kind, props }: { readonly kind: ClerkWidgetKind; readonly props: Readonly<Record<string, unknown>> }) {
  const id = useId()
  const [node, setNode] = useState<HTMLDivElement | null>(null)
  const { clerkLoaded, clerkUnavailable } = useAuthSnapshot()
  const returnTarget = props.forceRedirectUrl ?? props.fallbackRedirectUrl

  useEffect(() => rememberAuthReturn(returnTarget), [returnTarget])

  useEffect(() => {
    authStore.requestClerk({ forSession: false })
  }, [])

  useEffect(() => {
    if (node) authStore.setWidget({ id, kind, node, props })
  })

  useEffect(() => () => authStore.removeWidget(id), [id])

  return (
    <>
      {clerkLoaded || clerkUnavailable ? null : (
        <div className="flex w-full justify-center py-10">
          <LoadingSpinner />
        </div>
      )}
      <div ref={setNode} />
    </>
  )
}

export function AuthSignIn({ path = AUTH_SIGN_IN_PATH, ...rest }: AuthSignInProps) {
  const { isEnabled } = useAuth()
  if (!isEnabled) {
    return <div className="text-sm text-muted-foreground">Authentication is disabled.</div>
  }
  const safeProps = omitLegacyRedirectProps(rest as Record<string, unknown>)
  const target = requestedAuthRedirectUrl()
  return (
    <ClerkWidgetSlot
      kind="sign-in"
      props={{
        ...safeProps, routing: 'path', path, signUpUrl: AUTH_SIGN_UP_PATH,
        ...(target && { forceRedirectUrl: target, signUpForceRedirectUrl: target }),
      }}
    />
  )
}

export function AuthSignUp({ path = AUTH_SIGN_UP_PATH, ...rest }: AuthSignUpProps) {
  const { isEnabled } = useAuth()
  if (!isEnabled) {
    return <div className="text-sm text-muted-foreground">Authentication is disabled.</div>
  }
  const safeProps = omitLegacyRedirectProps(rest as Record<string, unknown>)
  const target = requestedAuthRedirectUrl()
  return (
    <ClerkWidgetSlot
      kind="sign-up"
      props={{
        ...safeProps, routing: 'path', path, signInUrl: AUTH_SIGN_IN_PATH,
        ...(target && { forceRedirectUrl: target, signInForceRedirectUrl: target }),
      }}
    />
  )
}

export function AuthSignInButton({ children = 'Sign in', ...rest }: AuthSignInButtonProps) {
  const { isEnabled } = useAuth()
  if (!isEnabled) {
    return <span>{children}</span>
  }
  const preparedChildren = prepareAuthButtonChild(
    children,
    rest.fallbackRedirectUrl,
    AUTH_SIGN_IN_PATH,
  )
  return <>{preparedChildren}</>
}

export function AuthSignUpButton({ children = 'Sign up', ...rest }: AuthSignUpButtonProps) {
  const { isEnabled } = useAuth()
  if (!isEnabled) {
    return <span>{children}</span>
  }
  const preparedChildren = prepareAuthButtonChild(
    children,
    rest.fallbackRedirectUrl,
    AUTH_SIGN_UP_PATH,
  )
  return <>{preparedChildren}</>
}

/** Signs out as Clerk's `SignOutButton` does: the child's own click first, then `signOut` back to `/`. */
export async function signOutWithFeedback(redirectUrl: string): Promise<void> {
  try {
    await authStore.signOut({ redirectUrl })
  } catch {
    toast.error(i18n._(msg`Something went wrong.`))
  }
}

export function AuthSignOutButton({ children = 'Sign out' }: PropsWithChildren) {
  const { isEnabled } = useAuth()
  if (!isEnabled) {
    return <span>{children}</span>
  }
  const child = React.isValidElement<{ onClick?: (event: React.MouseEvent) => unknown }>(children)
    ? children
    : <button type="button">{children}</button>
  const originalOnClick = child.props.onClick

  return React.cloneElement(child, {
    onClick: async (event: React.MouseEvent) => {
      await originalOnClick?.(event)
      await signOutWithFeedback('/')
    },
  })
}

export const authKey = env.VITE_CLERK_PUBLISHABLE_KEY

/**
 * Loads Clerk if it has not been requested yet and resolves once it has
 * loaded, or after 10 s if it never does (blocked script, no network).
 */
export function waitForClerk(): Promise<boolean> {
  if (typeof window === 'undefined' || !authKey) return Promise.resolve(false)
  authStore.requestClerk({ forSession: true })
  return authStore.whenClerkLoaded()
}

// Safe function for non-React modules to fetch a fresh auth token
export async function getAuthToken(): Promise<string | null> {
  if (typeof window === 'undefined' || !authKey) return null
  const startingOwner = authStore.getOwner()
  try {
    if (!authStore.isClerkLoaded()) {
      // No session in this browser: there is no token to wait for.
      if (!(await shouldRestoreBrowserSession(authKey))) return null
      if (!(await waitForClerk())) return null
    }
    const owner = startingOwner ?? authStore.getOwner()
    const session = window.Clerk?.session
    if (!owner || owner !== authStore.getOwner() || session?.user?.id !== owner.userId) return null
    const sessionId = session.id
    const token = await session.getToken()
    const active = window.Clerk?.session
    if (!active || active.id !== sessionId ||
      (authStore.getOwner() !== owner || active.user?.id !== owner.userId)) return null
    return token
  } catch (error) {
    logger.error('Failed to get auth token', { error: error instanceof Error ? error.message : String(error) })
    return null
  }
}

/** The browser has a Clerk session. The API still verifies each request's cookie. */
export async function hasAuthSession(): Promise<boolean> {
  if (typeof window === 'undefined' || !authKey) return false
  if (!authStore.isClerkLoaded() && !authStore.getSnapshot().value.isSignedIn) {
    if (!(await shouldRestoreBrowserSession(authKey))) return false
    if (!(await waitForClerk())) return false
  }
  return authStore.getSnapshot().value.isSignedIn
}

async function shouldRestoreBrowserSession(key: string): Promise<boolean> {
  if (authStore.getSnapshot().value.isSignedIn || isPendingAuthReturn()) return true
  const { mayRestore } = await inspectClerkCookies(document.cookie, key)
  return mayRestore || (await readSessionHint(key)) === 'signed-in'
}

let browserRefresh: Promise<void> | null = null
let browserNeedsCookie = false

function reportRenewedCookie(session: ClerkSessionCookie | null): void {
  if (!browserNeedsCookie || !session || !isFreshClerkSession(session)) return
  browserNeedsCookie = false
  notifyAuthCookieRenewed(session.userId)
}

function refreshBrowserCookieSession(key: string): Promise<void> {
  browserNeedsCookie = true
  browserRefresh ??= (async () => {
    if (!(await waitForClerk())) return
    const { session } = await inspectClerkCookies(document.cookie, key)
    const { value, clerkLoaded } = authStore.getSnapshot()
    if (!clerkLoaded || !value.isSignedIn || (session && value.user && session.userId !== value.user.id)) return
    // Clerk may already have renewed the cookie while its SDK initialized.
    if (!session || !isFreshClerkSession(session)) {
      await window.Clerk?.session?.getToken({ skipCache: true })
    }
    reportRenewedCookie((await inspectClerkCookies(document.cookie, key)).session)
  })().catch(() => undefined).finally(() => { browserRefresh = null })
  return browserRefresh
}

/** A usable browser cookie can go straight to the API while Clerk loads. */
export async function prepareBrowserCookieSession(): Promise<CookieSessionState> {
  if (typeof window === 'undefined' || !authKey) return 'anonymous'
  const snapshot = authStore.getSnapshot()
  if (snapshot.clerkLoaded && snapshot.value.isLoaded && !snapshot.value.isSignedIn) return 'anonymous'
  const currentUserId = snapshot.value.user?.id
  const selected = await inspectClerkCookies(document.cookie, authKey)
  const session = selected.session
  // Do not fetch under one cookie while query keys and UI still belong to another account.
  const active = authStore.getSnapshot()
  if (active.clerkLoaded && active.value.isLoaded && !active.value.isSignedIn) return 'anonymous'
  if (session && [currentUserId, active.value.user?.id].some(id => id && session.userId !== id)) {
    throw new ApiAuthRequiredError()
  }
  if (session && isFreshClerkSession(session)) {
    reportRenewedCookie(session)
    return 'ready'
  }
  if (!selected.mayRestore && !(await shouldRestoreBrowserSession(authKey))) return 'anonymous'

  await refreshBrowserCookieSession(authKey)
  const refreshed = await inspectClerkCookies(document.cookie, authKey)
  const settled = authStore.getSnapshot()
  const userId = settled.value.user?.id
  if ((currentUserId && userId && currentUserId !== userId) ||
    (refreshed.session && userId && refreshed.session.userId !== userId)) throw new ApiAuthRequiredError()
  if (settled.clerkLoaded && settled.value.isLoaded && !settled.value.isSignedIn) return 'anonymous'
  return settled.value.isSignedIn && refreshed.session && isFreshClerkSession(refreshed.session)
    ? 'ready' : 'unavailable'
}
