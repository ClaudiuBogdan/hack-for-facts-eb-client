import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { fetchLegalRender } from '../api/legal-render-api'
import type { LegalRenderData } from '../lib/tldf/schemas'

export function legalRenderQueryKey(documentId: string, chunkIndex?: number) {
  return ['legal', 'render', documentId, chunkIndex ?? 0] as const
}

/** A legal_v2 form id (`f<form_id>`); the legacy source's ids are numeric. */
export const isLegalV2DocumentId = (documentId: string): boolean => /^f\d+$/.test(documentId)

/**
 * How long a served render counts as fresh in the query cache, per source:
 *
 *  - legacy: a generation is immutable (recompiles mint a new one), so 30
 *    minutes is safe;
 *  - legal_v2: 0. The server answers `no-store` because link targets,
 *    custody and privacy can change under one composition, and a withdrawn
 *    text must not come back from the cache when the page is reopened — every
 *    mount revalidates. Measured nothing; it follows the server's contract.
 */
export const LEGACY_RENDER_STALE_MS = 30 * 60 * 1000
export const V2_RENDER_STALE_MS = 0

/** A render as the reader may use it: a legal_v2 text only after an answer to this opening, and no text beside a failure. */
export type LegalRenderRead = { readonly refetch: () => unknown } & (
  /** `askedAgain`: the text shown is being asked for again, and the answer to come may take it away. */
  | { readonly isSuccess: true; readonly isError: false; readonly isLoading: false; readonly data: LegalRenderData; readonly error: null; readonly askedAgain: boolean }
  | { readonly isSuccess: false; readonly isError: true; readonly isLoading: false; readonly data: undefined; readonly error: Error }
  | { readonly isSuccess: false; readonly isError: false; readonly isLoading: boolean; readonly data: undefined; readonly error: null }
)

/**
 * The base render read: the complete envelope (single-chunk document) or the
 * physical manifest (chunked one). The query cache is the ONLY cache the
 * reader relies on: the legacy route adds an ETag the browser may revalidate
 * against, but a legal_v2 render is `no-store` with no ETag or 304, so every
 * refetch is a full read — and a chunk fetched across a change is caught by
 * the chunked reader's generation pin, not by HTTP caching.
 *
 * `legalV2` (the act's `dataSource === 'legal_v2'`, or an `f…` id) makes the
 * read revalidate on every mount (`V2_RENDER_STALE_MS`); legacy reads keep
 * their 30-minute freshness. The answer of an earlier opening is then no text
 * (`LegalRenderRead`), though the query cache still holds it while the read runs
 * and after one that failed. This opening's own answer stays while it is asked
 * for again (a reconnection), and goes when that read fails.
 *
 * `retry: false` — failures arrive PRE-CLASSIFIED (`LegalRenderFailureError`)
 * and three of the five kinds are terminal facts; blind retries would just
 * hammer a 403/404/409 three times. The reader offers its own retry action
 * exactly where `failure.retryable` says one is meaningful.
 */
export function useLegalRender(
  documentId: string | null,
  options: { readonly legalV2?: boolean } = {},
): LegalRenderRead {
  const legalV2 =
    options.legalV2 === true || (documentId !== null && isLegalV2DocumentId(documentId))
  const { data, error, isError, fetchStatus, isFetchedAfterMount, refetch } = useQuery({
    queryKey: legalRenderQueryKey(documentId ?? ''),
    queryFn: ({ signal }) => {
      if (documentId === null) throw new Error('unreachable: query disabled')
      return fetchLegalRender(documentId, { signal })
    },
    enabled: documentId !== null,
    staleTime: legalV2 ? V2_RENDER_STALE_MS : LEGACY_RENDER_STALE_MS,
    ...(legalV2 && { refetchOnMount: 'always' as const }),
    retry: false,
  })
  // A sign-in gives up every read in flight (`applyAuthScopeChange`), and does not ask again for a public answer it still
  // holds: here an earlier opening's, which this one may not use.
  const givenUp = legalV2 && documentId !== null && data !== undefined && !isFetchedAfterMount && fetchStatus === 'idle'
  useEffect(() => {
    if (givenUp) void refetch()
  }, [givenUp, refetch])
  if (isError && fetchStatus === 'idle' && !givenUp) return { isSuccess: false, isError: true, isLoading: false, data: undefined, error, refetch }
  // Asked again after a failure, the read is awaited like a first one, also while the browser is offline.
  if (isError || data === undefined || (legalV2 && !isFetchedAfterMount)) return { isSuccess: false, isError: false, isLoading: documentId !== null, data: undefined, error: null, refetch }
  return { isSuccess: true, isError: false, isLoading: false, data, error: null, askedAgain: fetchStatus !== 'idle', refetch }
}
