import { useCallback } from 'react'
import { useNavigate, useRouter, type RegisteredRouter, type RouteIds } from '@tanstack/react-router'

/** Keys whose value is a whole number: written as a number, so the address says `page=2`, never `page=%222%22`. */
const DEFAULT_NUMBER_KEYS: readonly string[] = ['page', 'pageSize']

/**
 * The address after a list control changed it (pure, for the hook and its tests): the current keys, the change on
 * top; a key set to `undefined`, `null` or `''` leaves the address. A number key given as digits becomes a number;
 * any other text stays text, so a search for "2024" is still a search term.
 */
export function mergeListSearch(
  previous: Readonly<Record<string, unknown>>,
  patch: Readonly<Record<string, unknown>>,
  numberKeys: readonly string[] = DEFAULT_NUMBER_KEYS,
): Record<string, unknown> {
  const next: Record<string, unknown> = {}
  for (const [key, value] of Object.entries({ ...previous, ...patch })) {
    if (value === undefined || value === null || value === '') continue
    next[key] = numberKeys.includes(key) && typeof value === 'string' && /^\d+$/u.test(value) ? Number(value) : value
  }
  return next
}

/**
 * For a list's controls that are not links (a search field, a select, a pager button): changes the address's keys in
 * place. It replaces the history entry (a filter is not a page to go back to), leaves the page where it is scrolled,
 * and keeps every other key, the language included. A control that should be a link (a page number, a day) stays a
 * `<Link>`.
 */
export function useListSearchUpdate(options?: {
  readonly numberKeys?: readonly string[]
  /** Asked when the address is built, which may be after the reader has left: `false` leaves that address its own keys. */
  readonly isHere?: () => boolean
}): (patch: Readonly<Record<string, unknown>>) => void {
  const navigate = useNavigate()
  const numberKeys = options?.numberKeys
  const isHere = options?.isHere
  return useCallback(
    (patch) => {
      void navigate({
        to: '.',
        search: ((previous: Record<string, unknown>) => (isHere?.() === false ? previous : mergeListSearch(previous, patch, numberKeys))) as never,
        replace: true,
        resetScroll: false,
      })
    },
    [navigate, numberKeys, isHere],
  )
}

/**
 * The same for the page of one record, whose changes may come late: a search still being typed, a read that ends after
 * the reader has left. The page stays on screen while the next one loads, and its change would land in that one's address.
 * Asked twice: now, and when the address is built, as a reader's navigation waits for its key (`reader-navigation.ts`).
 */
export function useRecordSearchUpdate(
  routeId: RouteIds<RegisteredRouter['routeTree']>,
  params: Readonly<Record<string, string>>,
): (patch: Readonly<Record<string, unknown>>) => void {
  const router = useRouter()
  const isHere = useCallback(() => {
    const { foundRoute, routeParams } = router.getMatchedRoutes(router.latestLocation.pathname)
    return foundRoute?.id === routeId && Object.entries(params).every(([name, value]) => routeParams[name] === value)
  }, [router, routeId, params])
  const update = useListSearchUpdate({ isHere })
  return useCallback(
    (patch) => {
      if (isHere()) update(patch)
    },
    [isHere, update],
  )
}
