import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { AUTH_SCOPED_META } from '@/lib/auth/auth-scope'
import { shouldRetryQuery } from '@/lib/queryClient'
import { fetchParliamentSpeeches, fetchParliamentSpeechSearch, fetchParliamentStenogramSessions } from '../api/parliament-api'
import { fetchStenogramePerson, searchStenogrameSpeakers } from '../api/stenograme-speaker-api'
import type { ParliamentSpeechesFilterInput } from '../lib/parliament-speeches-filter'
import { isSearchUnavailable } from '../lib/parliament-stenogram-error'
import type { ParliamentStenogramSessionsFilterInput } from '../lib/parliament-stenogram-filter'
import { PARLIAMENT_QUERY_KEY } from './parliament-hub-queries'

/**
 * The Stenograme list's reads (9 Dec 2026). The two lists are the feature's own reads (same keys as
 * `useParliamentStenogramSessions` / `useParliamentSpeeches`, so their caches are one), with one addition: they wait
 * while the chosen person's mandates are still being read (`enabled`), so a list never shows everyone's rows under
 * a speaker's chip.
 */

/** The sittings' key, for the hook and for the server's first page (`parliament-list-ssr.ts`). */
export function stenogrameSittingsKey(filter: ParliamentStenogramSessionsFilterInput | undefined, q: string | undefined) {
  return [...PARLIAMENT_QUERY_KEY, 'stenogram-sessions', filter ?? null, q ?? null] as const
}

export function useStenogrameSittings(filter: ParliamentStenogramSessionsFilterInput | undefined, q: string | undefined, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: stenogrameSittingsKey(filter, q),
    queryFn: ({ pageParam }) => fetchParliamentStenogramSessions(pageParam, filter, q),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => (lastPage.hasNextPage && lastPage.endCursor ? lastPage.endCursor : undefined),
    meta: AUTH_SCOPED_META,
    enabled,
  })
}

export function useStenogrameSpeeches(filter: ParliamentSpeechesFilterInput | undefined, q: string | undefined, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: [...PARLIAMENT_QUERY_KEY, 'speeches', filter ?? null, q ?? null],
    queryFn: ({ pageParam }) => fetchParliamentSpeeches(pageParam, filter, q),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => (lastPage.hasNextPage && lastPage.endCursor ? lastPage.endCursor : undefined),
    meta: AUTH_SCOPED_META,
    enabled,
  })
}

/** The ranked search over every speech. When it is off, the list falls back at once to its own search: no retry. */
export function useStenogrameSpeechSearch(filter: ParliamentStenogramSessionsFilterInput | undefined, q: string | undefined, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: [...PARLIAMENT_QUERY_KEY, 'speech-search', filter ?? null, q ?? null],
    queryFn: ({ pageParam }) => fetchParliamentSpeechSearch(q ?? '', pageParam, filter),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => (lastPage.hasNextPage && lastPage.endCursor ? lastPage.endCursor : undefined),
    meta: AUTH_SCOPED_META,
    enabled: enabled && q !== undefined,
    retry: (failures, error) => !isSearchUnavailable(error) && shouldRetryQuery(failures, error),
  })
}

/** The person in `persoana`: their name and every mandate. */
export function useStenogramePerson(personId: string | undefined) {
  return useQuery({
    queryKey: [...PARLIAMENT_QUERY_KEY, 'stenograme-person', personId ?? null],
    queryFn: () => fetchStenogramePerson(personId ?? ''),
    enabled: Boolean(personId),
    staleTime: 60 * 60 * 1000,
  })
}

/** The people a typed name finds (two characters at least), with their mandates. */
export function useStenogrameSpeakerSearch(term: string) {
  return useQuery({
    queryKey: [...PARLIAMENT_QUERY_KEY, 'stenograme-speaker-search', term],
    queryFn: () => searchStenogrameSpeakers(term),
    enabled: term.length >= 2,
    staleTime: 10 * 60 * 1000,
    // The matches stay while the next word is read, so the list does not blink empty between two keys.
    placeholderData: keepPreviousData,
  })
}
