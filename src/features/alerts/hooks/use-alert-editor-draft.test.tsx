import { act, renderHook } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { createEmptyAlert } from '@/schemas/alerts'
import { authStore, resetAuthStoreForTests } from '@/lib/auth/auth-store'
import { useAlertEditorDraft } from './use-alert-editor-draft'

afterEach(() => {
  resetAuthStoreForTests()
  sessionStorage.clear()
})

it('recovers unsaved edits for the same account and history entry, then forgets them at a switch', () => {
  authStore.publishClerk({ isLoaded: true, isSignedIn: true, user: { id: 'one' } }, { signOut: async () => {} })
  const owner = authStore.getOwner()
  const source = createEmptyAlert({ title: 'Saved' })
  const first = renderHook(() => useAlertEditorDraft(source, owner, 'entry'))
  act(() => first.result.current.updateAlert({ title: 'Unfinished edits' }))
  first.unmount()

  const reopened = renderHook(() => useAlertEditorDraft(source, owner, 'entry'))
  expect(reopened.result.current.alert?.title).toBe('Unfinished edits')
  reopened.unmount()
  const separate = renderHook(() => useAlertEditorDraft(source, owner, 'other-entry'))
  expect(separate.result.current.alert?.title).toBe('Saved')
  separate.unmount()

  authStore.publishClerk({ isLoaded: true, isSignedIn: true, user: { id: 'two' } }, { signOut: async () => {} })
  expect(sessionStorage.length).toBe(0)
  const next = renderHook(() => useAlertEditorDraft(source, authStore.getOwner(), 'entry'))
  expect(next.result.current.alert?.title).toBe('Saved')
})
