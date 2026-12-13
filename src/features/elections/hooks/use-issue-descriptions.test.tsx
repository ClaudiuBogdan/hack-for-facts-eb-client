import { describe, expect, it, vi } from 'vitest'
import { createTestQueryClient, render, screen, waitFor } from '@/test/test-utils'
import { useIssueDescriptions } from './use-issue-descriptions'

const locale = vi.hoisted(() => ({ current: 'ro' }))
vi.mock('@lingui/react', async original => ({
  ...await original<typeof import('@lingui/react')>(),
  useLingui: () => ({ i18n: { locale: locale.current, _: (message: string) => message.startsWith('Lipsesc date') ? 'Missing data.' : message } }),
}))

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

  it('recovers after a failed dictionary read and keeps codes until retry', async () => {
    graphqlQuery.mockReset().mockRejectedValueOnce(new Error('Unavailable'))
      .mockResolvedValueOnce({ electionIssueDescriptions: [{ code: 'EXAMPLE', description: 'Descriere.' }] })
    const queryClient = createTestQueryClient()
    const { rerender } = render(<Notes />, { queryClient })
    await waitFor(() => expect(queryClient.getQueryState(['elections', 'issue-descriptions'])?.status).toBe('error'))
    expect(screen.getByText('EXAMPLE / UNKNOWN')).toBeVisible()
    rerender(<Notes codes={[]} />)
    rerender(<Notes />)
    expect(await screen.findByText('Descriere. / UNKNOWN')).toBeVisible()
    expect(graphqlQuery).toHaveBeenCalledTimes(2)
  })

  it('translates known codes on locale change without refetching or losing scope', async () => {
    graphqlQuery.mockReset().mockResolvedValue({ electionIssueDescriptions: [{ code: 'MISSING_SCOPE', description: 'Lipsesc date.' }] })
    const codes = ['MISSING_SCOPE:county:CT', 'UNKNOWN']
    const { rerender } = render(<Notes codes={codes} />, { queryClient: createTestQueryClient() })
    expect(await screen.findByText('Lipsesc date. (county:CT) / UNKNOWN')).toBeVisible()
    locale.current = 'en'
    rerender(<Notes codes={codes} />)
    expect(screen.getByText('Missing data. (county:CT) / UNKNOWN')).toBeVisible()
    expect(graphqlQuery).toHaveBeenCalledTimes(1)
    locale.current = 'ro'
  })
})
