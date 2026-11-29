import { describe, expect, it, vi } from 'vitest'

/**
 * Telemetry off (owner, 29 November 2026, via root) until TEL-001's telemetryAddress ships: with every switch the
 * environment can turn on, and every consent given, neither PostHog nor Sentry starts.
 */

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
  init: vi.fn(),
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
vi.mock('@/lib/consent', () => ({ hasAnalyticsConsent: () => true, hasSentryConsent: () => true }))

const { TELEMETRY_OFF } = await import('./telemetry-switch')
const { Analytics, isAnalyticsEnabled } = await import('./analytics')
const sentrySdk = await import('./sentry-sdk')
const sentryLoader = await import('./sentry')

describe('telemetry off (TEL-001)', () => {
  it('is off', () => {
    expect(TELEMETRY_OFF).toBe(true)
  })

  it('starts no PostHog, whatever the environment and the consent say', async () => {
    expect(isAnalyticsEnabled()).toBe(false)
    Analytics.capturePageview({ pathname: '/procurement/suppliers/14837428' })
    // The SDK would be imported on first use: give it the chance.
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(posthogMock.init).not.toHaveBeenCalled()
    expect(posthogMock.capture).not.toHaveBeenCalled()
  })

  it('starts no Sentry, from the loader or the SDK setup', async () => {
    sentryLoader.initSentry(null)
    sentrySdk.initSentry(null)
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(sentryMock.init).not.toHaveBeenCalled()
  })
})
