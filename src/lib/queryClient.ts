import { QueryClient } from "@tanstack/react-query";
import { GraphQLRequestError, isDeterministicGraphQLFailure } from "@/lib/graphql/graphql-client";
import { isAuthRequired } from "@/lib/api/auth-required";

/**
 * Retry a failed query once, unless the failure is one the server repeats
 * for the same request (a GraphQL document it no longer accepts, a refused
 * input, a later page refused to a visitor who is not signed in): that retry
 * would only add a call and delay the error state.
 */
export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  return failureCount < 1 && !isDeterministicGraphQLFailure(error) && !isAuthRequired(error);
}

/** The longest wait a server's `retryAfterSeconds` can ask of a reader before the one retry. */
export const RETRY_AFTER_CAP_MS = 10_000;

/** The field error codes a server marks „repeat the request" on, with how long to wait. */
const RETRY_AFTER_CODES: ReadonlySet<unknown> = new Set(["SERVICE_UNAVAILABLE", "GATEWAY_TIMEOUT"]);

/**
 * The wait a GraphQL failure asks for before it is repeated: the longest
 * positive `extensions.retryAfterSeconds` on a retryable field error (the
 * procurement API's busy queue or a republished answer, PROC-82X4), capped at
 * `RETRY_AFTER_CAP_MS`. Null when none asks.
 */
export function retryAfterMs(error: unknown): number | null {
  if (!(error instanceof GraphQLRequestError)) return null;
  // The transport passes the entries on as received: a malformed one (null) asks nothing, and nothing here throws,
  // however long the list (no spread into Math.max).
  let longest = 0;
  for (const entry of error.graphQLErrors) {
    if (typeof entry !== "object" || entry === null || !RETRY_AFTER_CODES.has(entry.extensions?.code)) continue;
    const seconds = entry.extensions?.retryAfterSeconds;
    if (typeof seconds === "number" && Number.isFinite(seconds) && seconds > longest) longest = seconds;
  }
  return longest > 0 ? Math.min(longest * 1000, RETRY_AFTER_CAP_MS) : null;
}

/**
 * For a query that otherwise never retries (its own retry, such as a pin
 * guard, starts over): one retry, only when the server asks for one.
 */
export function retryOnlyWhenAsked(failureCount: number, error: unknown): boolean {
  return failureCount < 1 && retryAfterMs(error) !== null;
}

/**
 * When to retry: as the server asks (`retryAfterMs`) in the browser; else
 * TanStack Query's own default (`min(1000 × 2^failures, 30 s)`, which the
 * library does not export). A server render never waits on it: its reads
 * fail as reads and the browser reads them again.
 */
export function queryRetryDelay(failureCount: number, error: unknown): number {
  const asked = typeof window === "undefined" ? null : retryAfterMs(error);
  return asked ?? Math.min(1000 * 2 ** failureCount, 30_000);
}

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Data considered fresh for 1 minute - reduces refetching on navigation
        staleTime: 1000 * 60,
        // Keep unused data in cache for 5 minutes before garbage collection
        gcTime: 1000 * 60 * 5,
        // Retry failed queries once, except a deterministic GraphQL failure
        retry: shouldRetryQuery,
        // After the wait the server asks for, if it asks; else the library's default
        retryDelay: queryRetryDelay,
        // Don't refetch on window focus by default (reduces flash on tab switch)
        refetchOnWindowFocus: false,
      },
    },
  });
}
