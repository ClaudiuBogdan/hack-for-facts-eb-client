import { DefaultChatTransport } from 'ai'

import { getApiBaseUrl } from '@/config/env'
import { API_FETCH_REFERRER_POLICY } from '@/lib/api/fetch-options'
import { authStore, type AuthOwner } from '@/lib/auth/auth-store'
import { fetchApi } from '@/lib/api/request-credentials'

/** Chat transport for the agent's streamed UI messages. */
export function createAgentTransport(owner: AuthOwner) {
  const endpoint = `${getApiBaseUrl()}/api/v1/agent/chat`
  return new DefaultChatTransport({
    api: endpoint,
    fetch: (input, init) => {
      const sessionEnd = authStore.getDocumentSessionSignal()
      const signal = init?.signal ? AbortSignal.any([init.signal, sessionEnd]) : sessionEnd
      return fetchApi(String(input), { referrerPolicy: API_FETCH_REFERRER_POLICY, ...init, signal }, { required: true, owner })
    },
  })
}
