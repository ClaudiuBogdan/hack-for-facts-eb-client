import { afterEach, expect, it, vi } from 'vitest'
import { authStore, resetAuthStoreForTests } from '@/lib/auth/auth-store'
import { fetchApi } from '@/lib/api/request-credentials'
import { createAgentTransport } from './agent-transport'

vi.mock('@/config/env', () => ({ getApiBaseUrl: () => 'https://api.example.test' }))
vi.mock('@/lib/api/request-credentials', () => ({ fetchApi: vi.fn() }))

afterEach(resetAuthStoreForTests)

it('binds a streaming request to its initiating owner and aborts it on an account change', async () => {
  authStore.publishClerk({ isLoaded: true, isSignedIn: true, user: { id: 'one' } }, { signOut: async () => {} })
  const owner = authStore.getOwner()!
  vi.mocked(fetchApi).mockImplementation((_url, init) => new Promise((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(new DOMException('Session ended', 'AbortError')))
  }))

  const chat = createAgentTransport(owner)
  const pending = chat.sendMessages({
    trigger: 'submit-message', chatId: 'thread', messageId: undefined, messages: [],
    abortSignal: new AbortController().signal,
  })
  const finished = expect(pending).rejects.toMatchObject({ name: 'AbortError' })
  await vi.waitFor(() => expect(fetchApi).toHaveBeenCalledWith(
    expect.stringContaining('/api/v1/agent/chat'), expect.objectContaining({ method: 'POST' }), { required: true, owner },
  ))
  authStore.publishClerk({ isLoaded: true, isSignedIn: true, user: { id: 'two' } }, { signOut: async () => {} })
  await finished
})
