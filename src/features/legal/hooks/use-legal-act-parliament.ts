import { useQuery } from '@tanstack/react-query'
import { fetchLegalActParliament } from '../api/legal-act-parliament-api'

/** A law's bills and final votes, read in the browser after the act has drawn: a slow or failed read never holds the page. */
export function useLegalActParliament(actId: string) {
  return useQuery({
    queryKey: ['legal', 'act-parliament', actId],
    queryFn: ({ signal }) => fetchLegalActParliament(actId, signal),
    staleTime: 30 * 60 * 1000,
    retry: false,
  })
}
