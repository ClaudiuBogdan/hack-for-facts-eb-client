import { useCallback, useSyncExternalStore } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useHydrated } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { isNgoFinderAvailable } from '@/config/env'
import { useOptionalAuth } from '@/lib/auth'
import { AUTH_SCOPED_META } from '@/lib/auth/auth-scope'
import { authStore } from '@/lib/auth/auth-store'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { FINDER_KEYS } from '@/lib/privacy/ngo-finder-filters'
import { withDeadline } from '@/lib/ssr/deadline-signal'

/**
 * What `/ngos/registry` needs of the finder before it loads any of it:
 * whether the API lets this visitor use it, and which part of an address is
 * the finder's.
 */

const ACCESS_QUERY = 'query NgoFinderAccess { ngoFinderAccess }'
const ACCESS_DEADLINE_MS = 10_000

/** Whether this visitor may use the finder. False, an error and a timeout are all „no" to the page. */
export async function fetchFinderAccess(signal?: AbortSignal): Promise<boolean> {
  const deadline = withDeadline(signal, ACCESS_DEADLINE_MS)
  const data = await graphqlQuery<{ readonly ngoFinderAccess?: unknown }>(ACCESS_QUERY, undefined, {
    operationName: 'NgoFinderAccess',
    auth: 'gated',
    ...(deadline ? { signal: deadline } : {}),
  })
  return data.ngoFinderAccess === true
}

/**
 * `pending` until the browser knows the visitor and the API has answered,
 * `granted` on its yes, `refused` for anything else, `off` in a build
 * without the finder. Asked only for a signed-in visitor, in the browser.
 */
export type FinderAccess = 'off' | 'pending' | 'granted' | 'refused'

/** Whether sign-in gave up loading: the visitor stays unknown for good. */
const signInFailed = () => authStore.getSnapshot().clerkUnavailable

const accessKey = (userId: string | null) => ['ngo-finder-access', userId] as const

export function useFinderAccess(): FinderAccess {
  const available = isNgoFinderAvailable()
  const hydrated = useHydrated()
  const auth = useOptionalAuth()
  const unknowable = useSyncExternalStore(authStore.subscribe, signInFailed, () => false)
  const userId = auth?.isLoaded && auth.isSignedIn ? (auth.user?.id ?? null) : null
  const answer = useQuery({
    queryKey: accessKey(userId),
    queryFn: ({ signal }) => fetchFinderAccess(signal),
    enabled: available && userId !== null,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    retry: false,
    meta: AUTH_SCOPED_META,
  })
  if (!available) return 'off'
  // The server's document is everyone's: it never depends on the visitor.
  if (!hydrated || (auth && !auth.isLoaded && !unknowable)) return 'pending'
  if (userId === null || answer.isError) return 'refused'
  if (answer.isPending) return 'pending'
  return answer.data === true ? 'granted' : 'refused'
}

/** Takes the finder away: the API refused a read it had allowed. */
export function useRefuseFinder(): () => void {
  const client = useQueryClient()
  const userId = useOptionalAuth()?.user?.id ?? null
  return useCallback(() => client.setQueryData(accessKey(userId), false), [client, userId])
}

/** Whether an address holds any advanced filter at all, usable or not. */
export function holdsFinderKeys(search: Record<string, unknown>): boolean {
  return FINDER_KEYS.some((key) => search[key] !== undefined && search[key] !== null && search[key] !== '')
}

/** A search without the advanced filters. */
export function withoutFinderKeys(search: Record<string, unknown>): Record<string, unknown> {
  const dropped: ReadonlySet<string> = new Set(FINDER_KEYS)
  return Object.fromEntries(Object.entries(search).filter(([key]) => !dropped.has(key)))
}

/** Said where the address holds advanced filters the list does not follow; never which, or with what value. */
export function unappliedText(): string {
  return t`Unele filtre din acest link nu au fost aplicate.`
}
