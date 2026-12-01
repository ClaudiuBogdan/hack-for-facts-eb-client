/**
 * The API's refusal of a later page to a visitor who is not signed in (owner,
 * 1 December 2026): the first page of a list is open to everyone, and a later
 * page, a continuation or a full export needs a signed-in visitor.
 *
 * The contract (pagination-auth review, "Server contract"):
 * - GraphQL: `data: null` and an error with `extensions.code = 'AUTH_REQUIRED'`,
 *   possibly operation-level (no `path`, no `locations`);
 * - REST and this app's own `/api/` routes: HTTP 401 whose JSON body carries
 *   the code `AUTH_REQUIRED` (at `code`, `error.code` or `error`).
 *
 * The refusal is deterministic for the identity that made the request: it is
 * never retried, and a list shows the sign-in control in its place.
 */

export const AUTH_REQUIRED_CODE = 'AUTH_REQUIRED'

/** A REST or Nitro read the API refused for want of a signed-in visitor. */
export class ApiAuthRequiredError extends Error {
  readonly code = AUTH_REQUIRED_CODE

  constructor(message = 'Sign-in required to read further') {
    super(message)
    this.name = 'ApiAuthRequiredError'
  }
}

/** Authentication is still being restored or the SDK could not finish loading. */
export class ApiAuthUnavailableError extends Error {
  constructor() {
    super('Authentication is temporarily unavailable')
    this.name = 'ApiAuthUnavailableError'
  }
}

type ErrorEntry = { readonly extensions?: Record<string, unknown> | null } | null | undefined

function entriesOf(error: unknown): readonly ErrorEntry[] {
  if (typeof error !== 'object' || error === null) return []
  const entries = (error as { readonly graphQLErrors?: unknown }).graphQLErrors
  return Array.isArray(entries) ? (entries as readonly ErrorEntry[]) : []
}

/** Whether a list of GraphQL error entries holds the paging refusal. */
export function hasAuthRequiredEntry(entries: readonly unknown[] | null | undefined): boolean {
  return (entries ?? []).some((entry) => typeof entry === 'object' && entry !== null && (entry as ErrorEntry)?.extensions?.code === AUTH_REQUIRED_CODE)
}

/** Whether a REST or Nitro answer is the paging refusal: HTTP 401 with the code in its JSON body. */
export function isAuthRequiredBody(status: number, body: unknown): boolean {
  if (status !== 401 || typeof body !== 'object' || body === null) return false
  const record = body as { readonly code?: unknown; readonly error?: unknown }
  if (record.code === AUTH_REQUIRED_CODE || record.error === AUTH_REQUIRED_CODE) return true
  const nested = record.error
  return typeof nested === 'object' && nested !== null && (nested as { readonly code?: unknown }).code === AUTH_REQUIRED_CODE
}

/**
 * Whether a failed read is the paging refusal, whichever transport raised it:
 * the REST/Nitro error, a GraphQL error carrying the code (both GraphQL
 * transports keep the entries), or any error that names the code itself.
 */
export function isAuthRequired(error: unknown): boolean {
  if (error instanceof ApiAuthRequiredError) return true
  if (typeof error !== 'object' || error === null) return false
  if ((error as { readonly code?: unknown }).code === AUTH_REQUIRED_CODE) return true
  return hasAuthRequiredEntry(entriesOf(error))
}
