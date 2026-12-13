import { describe, expect, it, vi } from 'vitest'
import type { ErrorEvent, EventEnvelope } from '@sentry/core'
import { markSentryError } from './sentry-error-context'

const posthogMock = vi.hoisted(() => ({ init: vi.fn(), register: vi.fn(), capture: vi.fn(), _send_request: vi.fn() }))
vi.mock('posthog-js', () => ({ default: posthogMock }))

const sentryMock = vi.hoisted(() => ({
  on: vi.fn(),
  browserTracingIntegration: vi.fn(),
  captureConsoleIntegration: vi.fn(() => ({ name: 'console' })),
  extraErrorDataIntegration: vi.fn(() => ({ name: 'extra' })),
  feedbackIntegration: vi.fn(() => ({ name: 'Feedback' })),
  getClient: vi.fn(() => undefined),
  getFeedback: vi.fn(() => undefined),
  init: vi.fn<(options: Parameters<typeof import('@sentry/react').init>[0]) => void>(),
  makeFetchTransport: vi.fn(() => ({ send: vi.fn(async () => ({ statusCode: 200 })), flush: vi.fn() })),
  reactErrorHandler: vi.fn(() => vi.fn()),
  setUser: vi.fn(),
}))
vi.mock('@sentry/react', () => sentryMock)

vi.mock('@/config/env', () => ({
  env: {
    VITE_POSTHOG_ENABLED: true,
    VITE_POSTHOG_API_KEY: 'posthog-test-key',
    VITE_POSTHOG_HOST: 'https://posthog.test',
    VITE_SENTRY_ENABLED: true,
    VITE_SENTRY_DSN: 'https://public@example.com/1',
    VITE_SENTRY_TRACES_SAMPLE_RATE: '0',
    VITE_SENTRY_FEEDBACK_ENABLED: true,
    VITE_APP_VERSION: 'test',
    VITE_APP_NAME: 'Transparenta.eu',
    VITE_APP_ENVIRONMENT: 'test',
  },
}))
const consent = vi.hoisted(() => ({ sentry: false, analytics: false }))
vi.mock('@/lib/consent', () => ({ hasAnalyticsConsent: () => consent.analytics, hasSentryConsent: () => consent.sentry }))

const { TELEMETRY_OFF } = await import('./telemetry-switch')
const { Analytics, isAnalyticsEnabled } = await import('./analytics')
const sentrySdk = await import('./sentry-sdk')
const sentryLoader = await import('./sentry')

describe('telemetry switch (TEL-001: PostHog back on, owner 11 December 2026)', () => {
  it('is on: route templates are built and reviewed', () => {
    expect(TELEMETRY_OFF).toBe(false)
  })

  it('starts no PostHog without analytics consent, whatever the environment says', async () => {
    consent.analytics = false
    expect(isAnalyticsEnabled()).toBe(false)
    Analytics.capturePageview({ pathname: '/procurement/suppliers/14837428' })
    // The SDK would be imported on first use: give it the chance.
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(posthogMock.init).not.toHaveBeenCalled()
    expect(posthogMock.capture).not.toHaveBeenCalled()
  })

  it('starts PostHog with consent and its environment, and sends a page as its template, never its code', async () => {
    consent.analytics = true
    expect(isAnalyticsEnabled()).toBe(true)
    Analytics.capturePageview({ pathname: '/procurement/suppliers/14837428' })
    await vi.waitFor(() => expect(posthogMock.capture).toHaveBeenCalled())
    expect(posthogMock.init).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(posthogMock.capture.mock.calls)).not.toContain('14837428')
    consent.analytics = false
  })

  it('starts no Sentry before Sentry consent, from the loader or the SDK setup', async () => {
    sentryLoader.initSentry(null)
    sentrySdk.initSentry(null)
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(sentryMock.init).not.toHaveBeenCalled()
  })

  it('starts Sentry with feedback when the visitor grants consent', () => {
    consent.sentry = true
    try {
      sentrySdk.initSentry(null)
      expect(sentryMock.init).toHaveBeenCalledOnce()
      expect(sentryMock.feedbackIntegration).toHaveBeenCalledWith(
        expect.objectContaining({ enableScreenshot: false, useSentryUser: false }),
      )
    } finally {
      consent.sentry = false
    }
  })

  it('sends only the matched route template and classified error while consent remains active', async () => {
    consent.sentry = true
    try {
      sentrySdk.initSentry({
        routesById: { '/entities/$cui': { fullPath: '/entities/$cui' } },
        state: { matches: [{ routeId: '/entities/$cui', pathname: '/entities/14837428', params: { cui: '14837428' } }] },
      })
      sentrySdk.initSentry(undefined)
      const options = sentryMock.init.mock.lastCall?.[0]
      const transport = options?.transport?.({ url: 'https://example.test/1', fetchOptions: {}, recordDroppedEvent: vi.fn() })
      expect(transport).toBeDefined()
      if (!transport) throw new Error('Sentry transport was not configured')
      const id = 'a'.repeat(32)
      const event: ErrorEvent = {
        type: undefined,
        event_id: id,
        tags: { operation: 'PnrrProject', arbitrary: '14837428' },
        exception: { values: [{
          type: 'Error',
          stacktrace: { frames: [{ filename: `${window.location.origin}/assets/entry-A1b2c3d4.js`, lineno: 1, colno: 1 }] },
        }] },
      }
      const originalException = markSentryError(new Error('14837428'), {
        error_code: 'graphql_network_error',
        operation: 'GetEntityMetadata',
      })
      const prepared = await options?.beforeSend?.(event, { originalException })
      expect(prepared).toBeTruthy()
      if (!prepared) throw new Error('Sentry error was refused after consent')
      const envelope: EventEnvelope = [
        { event_id: id, sent_at: new Date().toISOString() },
        [[{ type: 'event' }, prepared]],
      ]
      await transport.send(envelope)
      const underlying = sentryMock.makeFetchTransport.mock.results[0]?.value
      expect(underlying?.send).toHaveBeenCalledOnce()
      const transmitted = (underlying?.send.mock.calls as unknown[][] | undefined)?.[0]?.[0]
      expect(transmitted).toMatchObject([{}, [[{}, { tags: {
        route_template: '/entities/$cui', operation: 'GetEntityMetadata', error_code: 'graphql_network_error',
      } }]]])
      expect(JSON.stringify(transmitted)).not.toContain('14837428')
      expect(JSON.stringify(transmitted)).not.toContain('PnrrProject')
      consent.sentry = false
      expect(await options?.beforeSend?.(event, { originalException })).toBeNull()
      await transport.send(envelope)
      expect(underlying?.send).toHaveBeenCalledOnce()
    } finally {
      consent.sentry = false
    }
  })
})
