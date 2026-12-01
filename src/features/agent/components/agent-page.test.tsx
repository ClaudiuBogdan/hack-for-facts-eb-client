import { describe, expect, it, vi } from 'vitest'
import type { ComponentProps } from 'react'
import { createTestQueryClient, fireEvent, render, screen } from '@/test/test-utils'
import type { AuthOwner } from '@/lib/auth/auth-store'
import type { AgentChat } from './agent-chat'
import { AgentPage } from './agent-page'

let owner: AuthOwner = { userId: 'one', generation: 1 }
let chat: ComponentProps<typeof AgentChat>

vi.mock('@lingui/react/macro', async (importOriginal) => ({
  ...await importOriginal<typeof import('@lingui/react/macro')>(),
  useLingui: () => ({ t: (strings: TemplateStringsArray) => strings.join('') }),
}))
vi.mock('@/lib/auth', () => ({
  useAuth: () => ({ isLoaded: true, isSignedIn: true }),
  useAuthOwner: () => owner,
}))
vi.mock('@/lib/auth/auth-store', () => ({ authStore: { getOwner: () => owner } }))
vi.mock('../api/conversations', () => ({
  listAgentConversations: async (account: AuthOwner) => [
    { id: 'existing', title: `Thread for ${account.userId}` },
  ],
}))
vi.mock('./agent-chat', () => ({
  AgentChat: (props: ComponentProps<typeof AgentChat>) => {
    chat = props
    return <input aria-label="Draft" />
  },
}))

describe('agent account isolation', () => {
  it('discards the prior draft, conversation list and late stream callback on an account switch', async () => {
    const queryClient = createTestQueryClient()
    const { rerender } = render(<AgentPage />, { queryClient })
    await screen.findByText('Thread for one')
    const firstChat = chat
    fireEvent.change(screen.getByLabelText('Draft'), { target: { value: 'private draft' } })
    owner = { userId: 'two', generation: 2 }
    rerender(<AgentPage />)
    expect(screen.queryByText('Thread for one')).toBeNull()
    expect(screen.getByLabelText('Draft')).toHaveValue('')
    expect(chat.conversationId).not.toBe(firstChat.conversationId)
    await screen.findByText('Thread for two')
    firstChat.onExchangeFinish?.([{ id: 'private', role: 'user', parts: [{ type: 'text', text: 'one' }] }])
    const keys = queryClient.getQueryCache().getAll().map(query => query.state.data)
    expect(JSON.stringify(keys)).not.toContain('private')
  })
})
