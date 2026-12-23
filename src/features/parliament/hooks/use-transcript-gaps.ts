import { useQuery } from '@tanstack/react-query'
import { fetchTranscriptReach } from '../api/transcript-reach-api'
import { transcriptDueDay, transcriptGap, type TranscriptGap } from '../lib/transcript-gap'
import { PARLIAMENT_QUERY_KEY } from './parliament-hub-queries'

/** The chambers whose transcripts have stopped while they go on voting. None while it is read, nor when the read fails. */
export function useTranscriptGaps(enabled = true): readonly TranscriptGap[] {
  const due = transcriptDueDay(new Date())
  const { data } = useQuery({
    queryKey: [...PARLIAMENT_QUERY_KEY, 'transcript-reach', due],
    queryFn: () => fetchTranscriptReach(due),
    enabled,
    staleTime: 60 * 60 * 1000,
  })
  // A read that is off still answers from the cache another page has filled.
  if (!enabled || !data) return []
  return (['camera', 'senat'] as const).flatMap((chamber) => transcriptGap(chamber, data[chamber]) ?? [])
}
