import { isAuthRequired } from '@/lib/api/auth-required'

/**
 * Where a paged list's read failed (9 Dec 2026, shared by the Parliament lists):
 * - `none`: nothing failed, or the API refused a later page to an anonymous reader (no failure: the rows stay and the
 *   sign-in control stands where „more" was, `usePagingGate`);
 * - `list`: the list itself failed (its first page, or a refresh of the pages read): the failure stands in place of the
 *   rows, with a retry of the whole list (`refetch`);
 * - `later-page`: a later page failed after rows were read: the rows stay, and the failure and its retry stand at the
 *   foot (`ListLaterPageFailed`), in place of „more". Its retry asks for that page again (`fetchNextPage`), not for
 *   the whole list.
 */
export type ListReadFailure = 'none' | 'list' | 'later-page'

/** The facts an infinite query gives, and the rows on screen from the pages already read. */
export type ListReadFacts = {
  readonly isError: boolean
  readonly error: unknown
  readonly isFetchNextPageError: boolean
  /** The whole list is being read again (TanStack's `isRefetching`: not a next page). */
  readonly isRefetching?: boolean
  readonly rowCount: number
}

export function listReadFailure({ isError, error, isFetchNextPageError, isRefetching = false, rowCount }: ListReadFacts): ListReadFailure {
  if (!isError) return 'none'
  // A read of the whole list again (a reconnect, a return to the tab) after a later page failed: TanStack then reports
  // the error as no longer a next page's, but the rows on screen stay until the new read answers.
  if (rowCount > 0 && isRefetching) return 'none'
  if (rowCount > 0 && isAuthRequired(error)) return 'none'
  return rowCount > 0 && isFetchNextPageError ? 'later-page' : 'list'
}
