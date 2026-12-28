import { useQuery } from '@tanstack/react-query'
import { reportsQuery } from '@/features/court-audits/api/reports'

export function useEntityAuditReports(cui: string) {
  const query = useQuery({ ...reportsQuery({ entityCui: cui }), enabled: Boolean(cui) })
  if (query.isPending) return { kind: 'loading' } as const
  if (query.isError) return { kind: 'error', retry: () => void query.refetch() } as const
  return { kind: query.data.items.length ? 'ready' : 'none', data: query.data } as const
}
