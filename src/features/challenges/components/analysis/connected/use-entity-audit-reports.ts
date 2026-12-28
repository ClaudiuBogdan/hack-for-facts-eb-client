import { useQuery } from '@tanstack/react-query'
import { reportsQuery, type AuditPage } from '@/features/court-audits/api/reports'

export type EntityAuditPage = AuditPage & { readonly catalogueReadOn: string }

export function useEntityAuditReports(cui: string) {
  const query = useQuery({ ...reportsQuery({ entityCui: cui }), enabled: Boolean(cui) })
  if (query.isPending) return { kind: 'loading' } as const
  if (query.isError || !query.data.catalogueReadOn) return { kind: 'error', retry: () => void query.refetch() } as const
  const data: EntityAuditPage = { ...query.data, catalogueReadOn: query.data.catalogueReadOn }
  return { kind: data.items.length ? 'ready' : 'none', data } as const
}
