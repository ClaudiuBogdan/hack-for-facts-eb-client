import { useQuery } from '@tanstack/react-query'
import { isAnafSecondaryLinksEnabled } from '@/config/env'
import { withDeadline } from '@/lib/ssr/deadline-signal'
import { findAnafEvidence, type AnafEvidence } from '../api/anaf-secondary'
import { useDocumentBootstrap } from './use-document-bootstrap'

export function useAnafEvidence(cui: string, enabled: boolean, seed?: AnafEvidence | 'failed') {
  const initialData = useDocumentBootstrap(seed)
  return useQuery<AnafEvidence | 'failed' | null>({
    queryKey: ['anaf-secondary', cui],
    queryFn: ({ signal }) => findAnafEvidence(cui, withDeadline(signal, 10_000)),
    enabled: enabled && isAnafSecondaryLinksEnabled() && typeof window !== 'undefined',
    initialData,
    refetchOnMount: initialData === undefined,
    retry: false,
    gcTime: 0,
    staleTime: 0,
  })
}
