import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableBrowserSessionProxy } from '@/lib/api/request-credentials'
import { authStore, resetAuthStoreForTests } from '@/lib/auth/auth-store'
import { fetchLearningProgress, syncLearningProgressEvents } from './progress'
import type { LearningProgressEvent } from '../types'

vi.mock('@/config/env', () => ({
  getApiBaseUrl: () => 'https://api.example.com',
}))

function signIn(userId: string) {
  authStore.publishClerk({ isLoaded: true, isSignedIn: true, user: { id: userId } }, { signOut: vi.fn() })
  const owner = authStore.getOwner()
  if (!owner) throw new Error('Expected owner')
  return owner
}

describe('learning progress API', () => {
  beforeEach(() => {
    resetAuthStoreForTests()
    enableBrowserSessionProxy({ getBearer: async () => 'token-1' })
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          ok: true,
          data: {
            newEventsCount: 1,
            failedEvents: [],
          },
        }),
      }),
    )
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('rejects reads and writes for an account whose credentials changed', async () => {
    const owner = signIn('user-1')
    signIn('user-2')
    await expect(fetchLearningProgress({ owner })).rejects.toMatchObject({ code: 'AUTH_REQUIRED' })
    await expect(syncLearningProgressEvents({ owner, clientUpdatedAt: '2026-03-31T10:00:00Z', events: [] }))
      .resolves.toMatchObject({ ok: false })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('does not transmit client-generated system audit events during public sync', async () => {
    const event: LearningProgressEvent = {
      eventId: 'event-1',
      occurredAt: '2026-03-31T10:00:00.000Z',
      clientId: 'client-1',
      type: 'interactive.updated',
      payload: {
        record: {
          key: 'quiz-1::global',
          interactionId: 'quiz-1',
          lessonId: 'lesson-1',
          kind: 'quiz',
          scope: { type: 'global' },
          completionRule: { type: 'outcome', outcome: 'correct' },
          phase: 'resolved',
          value: {
            kind: 'choice',
            choice: { selectedId: 'b' },
          },
          result: {
            outcome: 'correct',
            score: 100,
            evaluatedAt: '2026-03-31T10:00:00.000Z',
          },
          updatedAt: '2026-03-31T10:00:00.000Z',
          submittedAt: '2026-03-31T10:00:00.000Z',
        },
        auditEvents: [
          {
            id: 'audit-submitted',
            recordKey: 'quiz-1::global',
            lessonId: 'lesson-1',
            interactionId: 'quiz-1',
            type: 'submitted',
            at: '2026-03-31T10:00:00.000Z',
            actor: 'user',
            value: {
              kind: 'choice',
              choice: { selectedId: 'b' },
            },
          },
          {
            id: 'audit-evaluated',
            recordKey: 'quiz-1::global',
            lessonId: 'lesson-1',
            interactionId: 'quiz-1',
            type: 'evaluated',
            at: '2026-03-31T10:00:00.000Z',
            actor: 'system',
            phase: 'resolved',
            result: {
              outcome: 'correct',
              score: 100,
              evaluatedAt: '2026-03-31T10:00:00.000Z',
            },
          },
        ],
      },
    }

    await syncLearningProgressEvents({
      owner: signIn('user-1'),
      clientUpdatedAt: '2026-03-31T10:00:00.000Z',
      events: [event],
    })

    const fetchMock = vi.mocked(fetch)
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    const body = JSON.parse(String(init.body)) as {
      events: Array<{
        payload: {
          auditEvents?: Array<{ type: string; actor: string }>
        }
      }>
    }

    expect(body.events[0]?.payload.auditEvents).toEqual([
      {
        id: 'audit-submitted',
        recordKey: 'quiz-1::global',
        lessonId: 'lesson-1',
        interactionId: 'quiz-1',
        type: 'submitted',
        at: '2026-03-31T10:00:00.000Z',
        actor: 'user',
        value: {
          kind: 'choice',
          choice: { selectedId: 'b' },
        },
      },
    ])
  })
})
