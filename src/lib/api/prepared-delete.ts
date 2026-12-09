import { authStore } from '@/lib/auth/auth-store'
import { ApiAuthRequiredError } from './auth-required'
import { API_FETCH_REFERRER_POLICY } from './fetch-options'
import { resolveApiRequest } from './request-credentials'

/**
 * A DELETE resolved when an undoable delete starts to wait (bearer included),
 * so that `send()` can start it in the same task: from a `pagehide` handler or
 * a route change the page may be gone before an `await` would come back.
 * `keepalive` lets it outlive the page; it has no body, so the 64 KB keepalive
 * limit does not apply. A 404 resolves: the item is already gone. A 401 is
 * signed again and sent once more; network and abort failures reject as they are.
 */
export interface PreparedDelete {
  readonly send: () => Promise<void>
}

function parseJsonSafely(rawText: string): unknown {
  if (rawText.trim().length === 0) return null
  try {
    return JSON.parse(rawText) as unknown
  } catch {
    return null
  }
}

export async function prepareDelete(input: {
  readonly url: string
  readonly toError: (status: number, payload: unknown, rawText: string) => Error
}): Promise<PreparedDelete> {
  const owner = authStore.getOwner()
  // As `fetchApi` does for the owner's paths: private work belongs to the document's first signed-in account.
  if (!owner || authStore.isReplacingSession()) throw new ApiAuthRequiredError()
  const resolve = () => resolveApiRequest(input.url, { method: 'DELETE', referrerPolicy: API_FETCH_REFERRER_POLICY }, { required: true, owner })
  const request = await resolve()
  let sent: Promise<void> | null = null

  async function settle(pending: Promise<Response>): Promise<void> {
    let response = await pending
    if (response.status === 401) {
      // The bearer is as old as the hold, which has no ceiling (a notice waits while hovered or hidden): sign again, once.
      if (authStore.getOwner() !== owner || authStore.isReplacingSession()) throw new ApiAuthRequiredError()
      const again = await resolve()
      response = await fetch(again.url, { ...again.init, keepalive: true })
    }
    if (response.status === 404) return
    const rawText = await response.text()
    if (!response.ok) throw input.toError(response.status, parseJsonSafely(rawText), rawText)
  }

  return {
    send() {
      if (sent) return sent
      if (authStore.getOwner() !== owner) {
        sent = Promise.reject(new ApiAuthRequiredError())
        return sent
      }
      sent = settle(fetch(request.url, { ...request.init, keepalive: true }))
      return sent
    },
  }
}
