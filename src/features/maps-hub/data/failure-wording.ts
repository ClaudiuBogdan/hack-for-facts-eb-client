import { t } from '@lingui/core/macro'
import { isAuthRequired } from '@/lib/api/auth-required'

type FailureKind = 'sign-in' | 'network' | 'not-found' | 'other'

/** What a failed request met, by kind, as the hub's delete notices tell it. Its own message is never read. */
function failureKind(error: unknown): FailureKind {
  if (isAuthRequired(error)) return 'sign-in'
  if (error instanceof TypeError || (error instanceof DOMException && error.name === 'AbortError')) return 'network'
  const status = typeof error === 'object' && error !== null ? (error as { readonly status?: unknown }).status : undefined
  if (status === 401) return 'sign-in'
  if (status === 404) return 'not-found'
  return 'other'
}

/**
 * The line under „We couldn't create the map”: why, in our words, or nothing when we cannot tell. A lost connection
 * may have made the map all the same, so the list comes before another try.
 */
export function mapCreateFailureDetail(error: unknown): string | null {
  switch (failureKind(error)) {
    case 'sign-in':
      return t`Sign in again to make the map.`
    case 'network':
      return t`The connection was interrupted: the map may have been made anyway. Check the list before you try again.`
    default:
      return null
  }
}

/** The line under a series that could not be read: why, in our words, or nothing when we cannot tell. */
export function seriesReadFailureDetail(error: unknown): string | null {
  switch (failureKind(error)) {
    case 'sign-in':
      return t`Sign in again to see this series.`
    case 'network':
      return t`The connection was interrupted. Try again.`
    case 'not-found':
      return t`The series may have been deleted, or it is no longer public.`
    default:
      return null
  }
}

/** The line under a list of series that could not be read: why, in our words, or nothing when we cannot tell. */
export function seriesListFailureDetail(error: unknown): string | null {
  switch (failureKind(error)) {
    case 'sign-in':
      return t`Sign in again to see the series.`
    case 'network':
      return t`The connection was interrupted. Try again.`
    default:
      return null
  }
}
