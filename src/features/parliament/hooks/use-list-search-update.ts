import { useCallback } from 'react'
import { useNavigate } from '@tanstack/react-router'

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
export function useListSearchUpdate(options?: { readonly numberKeys?: readonly string[] }): (patch: Readonly<Record<string, unknown>>) => void {
  const navigate = useNavigate()
  const numberKeys = options?.numberKeys
  return useCallback(
    (patch) => {
      void navigate({
        to: '.',
        search: ((previous: Record<string, unknown>) => mergeListSearch(previous, patch, numberKeys)) as never,
        replace: true,
        resetScroll: false,
      })
    },
    [navigate, numberKeys],
  )
}
