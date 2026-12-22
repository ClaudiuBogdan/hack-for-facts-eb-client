import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { ZodError } from 'zod'
import { createTestQueryClient, render, screen, waitFor } from '@/test/test-utils'
import { useIssueDescriptions } from './use-issue-descriptions'
import recorded from './issue-descriptions.recorded.json'

const locale = vi.hoisted(() => ({ current: 'ro' }))
vi.mock('@lingui/react', async original => ({
  ...await original<typeof import('@lingui/react')>(),
  useLingui: () => ({ i18n: { locale: locale.current, _: (message: string) => message.startsWith('Lipsesc date') ? 'Missing data.' : message } }),
}))

const graphqlQuery = vi.hoisted(() => vi.fn())
vi.mock('@/lib/graphql/graphql-client', () => ({ graphqlQuery }))
const logged = vi.hoisted(() => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn(), verbose: vi.fn() }))
vi.mock('@/lib/logger', () => ({ createLogger: () => logged }))

afterEach(() => {
  locale.current = 'ro'
})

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

  it('reports a dictionary of the wrong shape once per failure, and leaves transport errors to the client (review, 13 December 2026)', async () => {
    logged.error.mockClear()
    graphqlQuery.mockReset().mockResolvedValueOnce({ electionIssueDescriptions: [{ code: 'EXAMPLE', text: 'Descriere.' }] })
      .mockResolvedValueOnce({ electionIssueDescriptions: [{ code: 'EXAMPLE', description: 'Descriere.' }] })
    const queryClient = createTestQueryClient()
    const { rerender } = render(<Notes />, { queryClient })
    await waitFor(() => expect(queryClient.getQueryState(['elections', 'issue-descriptions'])?.status).toBe('error'))
    expect(screen.getByText('EXAMPLE / UNKNOWN')).toBeVisible()
    expect(logged.error).toHaveBeenCalledTimes(1)
    expect(logged.error).toHaveBeenCalledWith('Invalid issue dictionary', {}, expect.any(ZodError))
    // The error is rethrown, so a later read retries and recovers.
    rerender(<Notes codes={[]} />)
    rerender(<Notes />)
    expect(await screen.findByText('Descriere. / UNKNOWN')).toBeVisible()
    expect(logged.error).toHaveBeenCalledTimes(1)
    // `graphqlQuery` logs its own transport, HTTP and GraphQL errors.
    logged.error.mockClear()
    graphqlQuery.mockReset().mockRejectedValue(new Error('Unavailable'))
    const offline = createTestQueryClient()
    render(<Notes />, { queryClient: offline })
    await waitFor(() => expect(offline.getQueryState(['elections', 'issue-descriptions'])?.status).toBe('error'))
    expect(logged.error).not.toHaveBeenCalled()
  })

  it('shows the English text without the dictionary, keeping the scope; Romanian keeps the code (review, 13 December 2026)', async () => {
    graphqlQuery.mockReset().mockRejectedValue(new Error('Unavailable'))
    const codes = ['MISSING_SCOPE:county:CT', 'UNKNOWN']
    const queryClient = createTestQueryClient()
    const { rerender } = render(<Notes codes={codes} />, { queryClient })
    await waitFor(() => expect(queryClient.getQueryState(['elections', 'issue-descriptions'])?.status).toBe('error'))
    expect(screen.getByText('MISSING_SCOPE:county:CT / UNKNOWN')).toBeVisible()
    locale.current = 'en'
    rerender(<Notes codes={codes} />)
    expect(screen.getByText('Missing data. (county:CT) / UNKNOWN')).toBeVisible()
    locale.current = 'ro'
  })

  it('shows the English text for a code the server dictionary lacks', async () => {
    locale.current = 'en'
    graphqlQuery.mockReset().mockResolvedValue({ electionIssueDescriptions: [{ code: 'EXAMPLE', description: 'Descriere.' }] })
    render(<Notes codes={['MISSING_SCOPE', 'EXAMPLE']} />, { queryClient: createTestQueryClient() })
    expect(await screen.findByText('Descriere. / Missing data.')).toBeVisible()
    locale.current = 'ro'
  })
})

it('keeps the void envelopes in the English postal-envelopes text (review, 13 December 2026)', () => {
  const catalog = readFileSync(resolve(process.cwd(), 'src/locales/en/messages.po'), 'utf8')
  const entry = catalog.split('\n\n').find((block) => /^msgid "Cifra de prezență include plicurile exterioare/m.test(block))
  expect(entry).toMatch(/^msgstr ".*late or void envelopes/m)
})

// The English texts translate a client copy of the server's Romanian dictionary. Re-record the fixture from the API
// (`electionIssueDescriptions`) when the server's wording changes: this test then names every code to update (BR-B M3).
it('keeps the client issue texts identical to the recorded server dictionary', () => {
  const hook = readFileSync(resolve(process.cwd(), 'src/features/elections/hooks/use-issue-descriptions.ts'), 'utf8')
  const client = Object.fromEntries([...hook.matchAll(/\['([A-Z0-9_]+)', msg`([^`]*)`\]/gu)].map(([, code, text]) => [code, text]))
  const server = Object.fromEntries(recorded.electionIssueDescriptions.map(({ code, description }) => [code, description]))
  expect(Object.keys(client)).toHaveLength(21)
  expect(client).toEqual(server)
})
