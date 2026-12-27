import { useQuery } from '@tanstack/react-query'
import { fetchTranscriptReach } from '../api/transcript-reach-api'
import { transcriptDueDay, transcriptGap, type TranscriptGap } from '../lib/transcript-gap'
import { PARLIAMENT_QUERY_KEY } from './parliament-hub-queries'

export function transcriptReachQuery(due: string) {
  return {
    queryKey: [...PARLIAMENT_QUERY_KEY, 'transcript-reach', due] as const,
    queryFn: () => fetchTranscriptReach(due),
    staleTime: 60 * 60 * 1000,
  }
}

/**
 * The chambers whose transcripts have stopped while they go on voting. None while it is read, nor when the read fails.
 * `due` is `transcriptDueDay` of today; a page the server rendered passes the day it was rendered by.
 */
export function useTranscriptGaps(enabled = true, due = transcriptDueDay(new Date())): readonly TranscriptGap[] {
  const { data } = useQuery({ ...transcriptReachQuery(due), enabled })
  // A read that is off still answers from the cache another page has filled.
  if (!enabled || !data) return []
  return (['camera', 'senat'] as const).flatMap((chamber) => transcriptGap(chamber, data[chamber]) ?? [])
}
