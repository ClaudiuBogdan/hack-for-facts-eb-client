import { useCallback, useEffect, useState } from 'react'
import { produce } from 'immer'
import { AlertSchema, type Alert } from '@/schemas/alerts'
import { authStore, type AuthOwner } from '@/lib/auth/auth-store'

const PREFIX = 'private-alert-draft:'

// Scope changes can happen after leaving the editor. Forget this tab's drafts on account changes.
function forgetDrafts() {
  try {
    for (let i = window.sessionStorage.length - 1; i >= 0; i--) {
      const key = window.sessionStorage.key(i)
      if (key?.startsWith(PREFIX)) window.sessionStorage.removeItem(key)
    }
  } catch {
    // Browsers that disable session storage still support in-memory editing.
  }
}
function loadDraft(key: string | null): Alert | undefined {
  if (!key) return undefined
  try {
    const raw = window.sessionStorage.getItem(key)
    if (!raw) return undefined
    const parsed = AlertSchema.safeParse(JSON.parse(raw))
    return parsed.success ? parsed.data : undefined
  } catch {
    return undefined
  }
}

/** Recover a private draft on refresh in the same account and tab history entry. */
export function useAlertEditorDraft(source: Alert | undefined, owner: AuthOwner | null, entry?: string) {
  const key = owner && entry ? PREFIX + JSON.stringify([owner.userId, entry]) : null
  const [draft, setDraft] = useState<Alert | undefined>(() => loadDraft(key))
  const alert = draft ?? source

  useEffect(() => {
    if (!key || !owner || authStore.getOwner() !== owner || authStore.isReplacingSession()) return
    // Keep the listener for the document if the user leaves this route before switching accounts.
    authStore.getDocumentSessionSignal().addEventListener('abort', forgetDrafts, { once: true })
    try {
      if (draft) window.sessionStorage.setItem(key, JSON.stringify(draft))
      else window.sessionStorage.removeItem(key)
    } catch {
      // The live editor remains usable when storage is disabled or full.
    }
  }, [draft, key, owner])

  const updateAlert = useCallback((update: Partial<Alert> | ((draft: Alert) => void)) => {
    setDraft((previous) => {
      const current = previous ?? source
      if (!current) return undefined
      const next = typeof update === 'function' ? produce(current, update) : { ...current, ...update }
      return AlertSchema.parse(next)
    })
  }, [source])
  const clearDraft = useCallback(() => {
    // Successful creation may navigate away before the next effect.
    if (key && owner === authStore.getOwner()) {
      try { window.sessionStorage.removeItem(key) } catch { /* Storage is optional. */ }
    }
    setDraft(undefined)
  }, [key, owner])
  return { alert, updateAlert, clearDraft }
}
