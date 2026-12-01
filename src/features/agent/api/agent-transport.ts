import { DefaultChatTransport } from 'ai'

import { getApiBaseUrl } from '@/config/env'
import { API_FETCH_REFERRER_POLICY } from '@/lib/api/fetch-options'
import { fetchApi } from '@/lib/api/request-credentials'

/** Chat transport for the agent's streamed UI messages. */
export function createAgentTransport() {
  const endpoint = `${getApiBaseUrl()}/api/v1/agent/chat`
  return new DefaultChatTransport({
    api: endpoint,
    fetch: (input, init) => fetchApi(String(input), { referrerPolicy: API_FETCH_REFERRER_POLICY, ...init }),
  })
}
