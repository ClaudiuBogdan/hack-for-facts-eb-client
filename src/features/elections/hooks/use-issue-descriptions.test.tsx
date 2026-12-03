import { describe, expect, it, vi } from 'vitest'
import { createTestQueryClient, render, screen, waitFor } from '@/test/test-utils'
import { useIssueDescriptions } from './use-issue-descriptions'

const graphqlQuery = vi.hoisted(() => vi.fn())
vi.mock('@/lib/graphql/graphql-client', () => ({ graphqlQuery }))

function Notes({ codes = ['UNKNOWN', 'EXAMPLE', 'EXAMPLE'] }: { readonly codes?: readonly string[] }) {
  const notes = useIssueDescriptions(codes)
  return <p>{notes.join(' / ')}</p>
}

describe('public issue descriptions', () => {
  it('shares one browser read across pages, resolving each code once', async () => {
    graphqlQuery.mockResolvedValue({ electionIssueDescriptions: [{ code: 'EXAMPLE', description: 'Descriere exemplu.' }] })
    const queryClient = createTestQueryClient()
    render(<Notes />, { queryClient }).unmount()
    render(<Notes />, { queryClient })
    expect(await screen.findByText('Descriere exemplu. / UNKNOWN')).toBeInTheDocument()
    expect(graphqlQuery).toHaveBeenCalledTimes(1)
  })
  it('keeps the codes and the empty dictionary when the same observer is disabled and enabled again', async () => {
    graphqlQuery.mockReset().mockRejectedValue(new Error('Unavailable'))
    const queryClient = createTestQueryClient()
    const { rerender } = render(<Notes />, { queryClient })
    const key = ['elections', 'issue-descriptions']
    await waitFor(() => expect(queryClient.getQueryState(key)?.fetchStatus).toBe('idle'))
    rerender(<Notes codes={[]} />)
    rerender(<Notes />)
    await waitFor(() => expect(queryClient.getQueryState(key)?.fetchStatus).toBe('idle'))
    expect(graphqlQuery).toHaveBeenCalledTimes(1)
    expect(queryClient.getQueryData(key)).toEqual({})
    expect(screen.getByText('EXAMPLE / UNKNOWN')).toBeInTheDocument()
  })
})
