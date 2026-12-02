import { fetchApi } from '@/lib/api/request-credentials'
import { authStore, type AuthOwner } from '@/lib/auth/auth-store'
import { ApiAuthRequiredError } from '@/lib/api/auth-required'
import { getApiBaseUrl } from '@/config/env'
import { API_FETCH_REFERRER_POLICY } from '@/lib/api/fetch-options'
import type { UIMessage } from 'ai'

export interface AgentConversationSummary {
  id: string
  title: string | null
  createdAt: string
  updatedAt: string
}

export interface AgentConversationDetail extends AgentConversationSummary {
  messages: UIMessage[]
}

export interface AgentQuota {
  usedTokens: number
  budgetTokens: number
  remainingTokens: number
  unlimited: boolean
}

async function agentRequest(
  owner: AuthOwner | null,
  path: string,
  init?: RequestInit,
): Promise<Response> {
  if (!owner) throw new ApiAuthRequiredError()

  const response = await fetchApi(`${getApiBaseUrl()}/api/v1/agent${path}`, {
    ...init,
    referrerPolicy: API_FETCH_REFERRER_POLICY,
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
  }, { required: true, owner })
  if (response.status === 401) throw new ApiAuthRequiredError()
  if (!response.ok) {
    throw new Error(`Agent API ${path} failed: ${response.status}`)
  }
  return response
}

/**
 * For endpoints that answer with a body. A 204 used to be cast through as
 * `undefined as T` — a lie the compiler had to accept, and one that surfaced
 * as `Cannot read properties of undefined` at the caller rather than here.
 * Callers that expect no body use `agentRequest` directly.
 */
async function agentFetch<T>(owner: AuthOwner | null, path: string, signal?: AbortSignal): Promise<T> {
  const response = await agentRequest(owner, path, { signal })
  if (response.status === 204) {
    throw new Error(`Agent API ${path} returned no content`)
  }
  return (await response.json()) as T
}

export async function listAgentConversations(owner = authStore.getOwner(), signal?: AbortSignal): Promise<AgentConversationSummary[]> {
  const result = await agentFetch<{ conversations?: AgentConversationSummary[] }>(owner, '/conversations', signal)
  return result.conversations ?? []
}

export function getAgentConversation(id: string, owner = authStore.getOwner(), signal?: AbortSignal): Promise<AgentConversationDetail> {
  return agentFetch<AgentConversationDetail>(owner, `/conversations/${encodeURIComponent(id)}`, signal)
}

export async function deleteAgentConversation(id: string, owner = authStore.getOwner()): Promise<void> {
  await agentRequest(owner, `/conversations/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export function getAgentQuota(owner = authStore.getOwner()): Promise<AgentQuota> {
  return agentFetch<AgentQuota>(owner, '/quota')
}
