import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

// Every read stays pending: what the hook returns on its first render can only come from the seeded cache.
vi.mock('../api/parliament-api', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>()
  const pending = () => new Promise(() => undefined)
  return Object.fromEntries(Object.keys(actual).map((name) => [name, name.startsWith('fetch') ? vi.fn(pending) : actual[name]]))
})

const {
  parliamentAgendaQuery,
  parliamentBillQuery,
  parliamentCommitteeQuery,
  parliamentGroupQuery,
  parliamentMemberQuery,
  parliamentSpeechContextQuery,
  parliamentSpeechQuery,
  parliamentTranscriptQuery,
  parliamentVoteQuery,
} = await import('./parliament-record-queries')
const hooks = await import('./use-parliament-data')

/**
 * The server seeds each detail page's record under the factory's key (`../seo/parliament-record-loader.ts`); the page
 * renders it only if its hook asks for the very same key. A drift would send the generic shell to crawlers again.
 */
describe('parliament record queries: one key for the server seed and the page hook', () => {
  const cases: readonly { readonly name: string; readonly queryKey: readonly unknown[]; readonly read: () => { data: unknown } }[] = [
    { name: 'bill', queryKey: parliamentBillQuery('23604').queryKey, read: () => hooks.useParliamentBillDetail('23604') },
    { name: 'vote', queryKey: parliamentVoteQuery('camera', 'cdep:37477').queryKey, read: () => hooks.useParliamentVoteDetail('camera', 'cdep:37477') },
    { name: 'member', queryKey: parliamentMemberQuery('2:2024:302').queryKey, read: () => hooks.useParliamentMember('2:2024:302') },
    { name: 'transcript', queryKey: parliamentTranscriptQuery('cdep:8980').queryKey, read: () => hooks.useParliamentTranscript('cdep:8980') },
    { name: 'speech context', queryKey: parliamentSpeechContextQuery('cdep:1').queryKey, read: () => hooks.useParliamentSpeechContext('cdep:1') },
    { name: 'speech', queryKey: parliamentSpeechQuery('cdep:1').queryKey, read: () => hooks.useParliamentSpeechDetail('cdep:1') },
    { name: 'committee', queryKey: parliamentCommitteeQuery('cdep:2024:1').queryKey, read: () => hooks.useParliamentCommittee('cdep:2024:1') },
    { name: 'group (latest term)', queryKey: parliamentGroupQuery('psd').queryKey, read: () => hooks.useParliamentGroup('psd') },
    { name: 'agenda', queryKey: parliamentAgendaQuery('cdep:2026-12-01').queryKey, read: () => hooks.useParliamentAgenda('cdep:2026-12-01') },
  ]

  for (const { name, queryKey, read } of cases) {
    it(`renders a seeded ${name} on the first render`, () => {
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
      const record = { seeded: name }
      client.setQueryData(queryKey, record)
      const wrapper = ({ children }: { readonly children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
      const { result } = renderHook(read, { wrapper })
      expect(result.current.data).toBe(record)
    })
  }
})
