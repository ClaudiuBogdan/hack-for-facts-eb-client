import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { graphqlQuery } from '@/lib/graphql/graphql-client'

const QUERY = 'query ElectionsIssueDescriptions { electionIssueDescriptions { code description } }'
const responseSchema = z.object({ electionIssueDescriptions: z.array(z.object({ code: z.string(), description: z.string() })) })

/** One shared browser dictionary. A missing entry or an unavailable dictionary leaves the public code readable. */
export function useIssueDescriptionMap(codes: readonly string[]): ReadonlyMap<string, string> {
  const { data } = useQuery({
    queryKey: ['elections', 'issue-descriptions'],
    queryFn: async (): Promise<Record<string, string>> => {
      try {
        const raw = await graphqlQuery<unknown>(QUERY, {}, { operationName: 'ElectionsIssueDescriptions', auth: 'none' })
        return Object.fromEntries(responseSchema.parse(raw).electionIssueDescriptions.map(row => [row.code, row.description]))
      } catch {
        return {}
      }
    },
    enabled: typeof window !== 'undefined' && codes.length > 0,
    staleTime: Infinity,
    gcTime: Infinity,
  })
  return new Map([...new Set(codes)].sort().map(code => {
    const [base, ...scope] = code.split(':')
    const description = data?.[base]
    return [code, description && scope.length ? `${description} (${scope.join(':')})` : description ?? code]
  }))
}

export function useIssueDescriptions(codes: readonly string[]): readonly string[] {
  return [...useIssueDescriptionMap(codes).values()]
}
