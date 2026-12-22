import { useQuery } from '@tanstack/react-query'
import { isAnafSecondaryLinksEnabled } from '@/config/env'
import { withDeadline } from '@/lib/ssr/deadline-signal'
import { findAnafEvidence, type AnafEvidence } from '../api/anaf-secondary'
import { useDocumentBootstrap } from './use-document-bootstrap'

type Options = {
  readonly enabled: boolean
  /** Whether a code absent from the latest lists is looked up in the earlier ones. */
  readonly lookBack: boolean
  readonly seed?: AnafEvidence | 'failed'
}

export function useAnafEvidence(cui: string, { enabled, lookBack, seed }: Options) {
  const initialData = useDocumentBootstrap(seed)
  return useQuery<AnafEvidence | 'failed' | null>({
    queryKey: ['anaf-secondary', cui, lookBack],
    queryFn: ({ signal }) => findAnafEvidence(cui, withDeadline(signal, 10_000), lookBack),
    enabled: enabled && isAnafSecondaryLinksEnabled() && typeof window !== 'undefined',
    initialData,
    refetchOnMount: initialData === undefined,
    retry: false,
    gcTime: 0,
    staleTime: 0,
  })
}
