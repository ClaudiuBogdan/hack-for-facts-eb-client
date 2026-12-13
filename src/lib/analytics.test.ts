import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
// The scrubbing under test runs once telemetry is back on (TEL-001); while it is off nothing starts (`telemetry-switch.test.ts`).
vi.mock('@/lib/telemetry-switch', () => ({ TELEMETRY_OFF: false }))
import { Analytics, sanitizePostHogEvent } from './analytics'
import { getRouter } from '@/router'
import { telemetryPath } from '@/lib/privacy/telemetry-address'

const posthogMock = vi.hoisted(() => ({
  init: vi.fn(),
  register: vi.fn(),
  capture: vi.fn(),
  // The SDK's request layer, which TEL-001 wraps; without it PostHog is not started.
  _send_request: vi.fn(),
}))

vi.mock('posthog-js', () => ({
  default: posthogMock,
}))

vi.mock('@/config/env', () => ({
  env: {
    VITE_POSTHOG_ENABLED: true,
    VITE_POSTHOG_API_KEY: 'posthog-test-key',
    VITE_POSTHOG_HOST: 'https://posthog.test',
    VITE_APP_VERSION: 'test',
    VITE_APP_NAME: 'Transparenta.eu',
    VITE_APP_ENVIRONMENT: 'test',
  },
}))

vi.mock('@/lib/consent', () => ({
  hasAnalyticsConsent: () => true,
}))

// The browser router registers the route matcher the templates are read from (TEL-001).
beforeAll(() => {
  getRouter()
})

describe('analytics privacy sanitization', () => {
  beforeEach(() => {
    posthogMock.init.mockClear()
    posthogMock.register.mockClear()
    posthogMock.capture.mockClear()
    window.history.pushState({}, '', '/')
  })

  it('maps what the SDK adds itself to route templates, drops the title, and makes no person profiles by default', async () => {
    const origin = window.location.origin
    // A cookie the old default persistence wrote (`$initial_person_info` with the raw first address): dropped once PostHog starts,
    // since localStorage persistence never reads or removes it (delta review, root, 11 December 2026).
    document.cookie = 'ph_posthog-test-key_posthog=%7B%22u%22%3A%22%2Fcompanies%2F14837428%22%7D; path=/'
    document.cookie = 'theme=dark; path=/'
    expect(document.cookie).toContain('ph_posthog-test-key_posthog')
    Analytics.capturePageview({ pathname: '/justice' })
    // The SDK is imported on first use: init runs once it has resolved.
    await vi.waitFor(() => expect(posthogMock.init).toHaveBeenCalled())
    expect(document.cookie).not.toContain('ph_')
    // Only PostHog's own: the site's other cookies stay.
    expect(document.cookie).toContain('theme=dark')
    const init = posthogMock.init.mock.calls[0]?.[1] as Record<string, unknown> | undefined
    expect(init?.before_send).toBe(sanitizePostHogEvent)
    // No VITE_POSTHOG_PERSON_PROFILES (prod sets none): the app never identifies anyone, so no profile is made.
    expect(init?.person_profiles).toBe('identified_only')
    // The SDK's state stays in the reader's browser, never in a cookie that travels with every request (review B, finding 1);
    // and nothing the PostHog project could switch on remotely (console logs, surveys, tours, conversations, web vitals) loads.
    expect(init).toMatchObject({
      persistence: 'localStorage',
      disable_external_dependency_loading: true,
      disable_surveys: true,
      disable_product_tours: true,
      disable_conversations: true,
      capture_performance: false,
    })

    const caseTemplate = telemetryPath('/justice/cases/TribunalulCLUJ/1234/117/2024*')
    expect(caseTemplate).not.toMatch(/1234|TribunalulCLUJ/u)
    const event = sanitizePostHogEvent({
      event: '$pageleave',
      properties: {
        $current_url: `${origin}/justice/cases/TribunalulCLUJ/1234/117/2024*?an=2025`,
        $pathname: '/justice/cases/TribunalulCLUJ/1234/117/2024*',
        $prev_pageview_pathname: '/justice/cases/TribunalulCLUJ/99/117/2023',
        $referrer: `${origin}/justice/cases/TribunalulCLUJ/5/117/2022`,
        title: 'Dosarul 1234/117/2024* — Tribunalul Cluj — Justiție — Transparenta.eu',
        $session_entry_url: `${origin}/justice/cases/TribunalulCLUJ/1234/117/2024`,
        $session_entry_pathname: '/justice/cases/TribunalulCLUJ/1234/117/2024',
        $browser: 'Chrome',
      },
      $set_once: { $initial_current_url: `${origin}/justice/cases/TribunalulCLUJ/1234/117/2024` },
    })
    expect(event).toEqual({
      event: '$pageleave',
      properties: {
        $current_url: `${origin}${caseTemplate}`,
        $pathname: caseTemplate,
        $prev_pageview_pathname: caseTemplate,
        $referrer: `${origin}${caseTemplate}`,
        $session_entry_url: `${origin}${caseTemplate}`,
        $session_entry_pathname: caseTemplate,
        $browser: 'Chrome',
      },
      $set_once: { $initial_current_url: `${origin}${caseTemplate}` },
    })
    expect(sanitizePostHogEvent(null)).toBeNull()
  })

  it('keeps the landing’s search text out of the pageview and of what the SDK adds: no query but the campaign tags', async () => {
    const origin = window.location.origin
    Analytics.capturePageview({ pathname: '/', search: '?harta=venituri&q=primaria%20cluj&utm_source=newsletter' })
    await vi.waitFor(() =>
      expect(posthogMock.capture).toHaveBeenCalledWith('$pageview', {
        $current_url: `${origin}/?utm_source=newsletter`,
        $pathname: '/',
        $host: window.location.host,
      }),
    )
    expect(
      sanitizePostHogEvent({
        event: '$pageleave',
        properties: {
          $current_url: `${origin}/entities/1`,
          $referrer: `${origin}/?q=primaria+cluj`,
          $prev_pageview_pathname: '/',
        },
        $set_once: { $initial_current_url: `${origin}/?q=2816464`, $initial_referrer: '$direct' },
      }),
    ).toEqual({
      event: '$pageleave',
      properties: {
        // A public institution's page keeps its code (owner, 11 December 2026).
        $current_url: `${origin}/entities/1`,
        $referrer: `${origin}/`,
        $prev_pageview_pathname: '/',
      },
      $set_once: { $initial_current_url: `${origin}/`, $initial_referrer: '$direct' },
    })
  })

  it('sends a justice case page as its template, with no case id or query', async () => {
    const path = '/justitie/dosare/portal-just-bucuresti-2024-001'
    Analytics.capturePageview({ pathname: path, search: '?caseNumber=1234/3/2024&partyKey=sc-secret&court=TB-BUCURESTI' })
    const template = telemetryPath(path)
    expect(template).not.toContain('portal-just')
    await vi.waitFor(() =>
      expect(posthogMock.capture).toHaveBeenCalledWith('$pageview', {
        $current_url: `${window.location.origin}${template}`,
        $pathname: template,
        $host: window.location.host,
      }),
    )
  })

  it('maps addresses in custom event properties and keeps scrubbing keyed identifiers', async () => {
    const origin = window.location.origin
    Analytics.capture(Analytics.EVENTS.ErrorOccurred, {
      url: `${origin}/justitie/dosare/portal-just-bucuresti-2024-001?caseNumber=1234/3/2024`,
      caseNumber: '1234/3/2024',
      context: {
        partyKey: 'sc-secret',
        companyUrl: '/companies/14399840?tab=summary&partyKey=sc-secret&caseNumber=1234/3/2024',
      },
      safeMetric: 2,
    })

    await vi.waitFor(() =>
      expect(posthogMock.capture).toHaveBeenCalledWith('error_occurred', {
        url: `${origin}${telemetryPath('/justitie/dosare/portal-just-bucuresti-2024-001')}`,
        caseNumber: '[scrubbed]',
        context: {
          partyKey: '[scrubbed]',
          companyUrl: '/companies/$cui',
        },
        safeMetric: 2,
      }),
    )
  })
})

describe('what no captured event carries (TEL-001, owner 11 December 2026)', () => {
  it('sends no chart id, series id or filter hash, whatever a call site passes: only action names and counts', async () => {
    Analytics.capture(Analytics.EVENTS.ChartUpdated, { chart_id: '1a2b3c4d', new_chart_id: 'x', series_id: '9e8d7c6b', filter_hash: 'deadbeef', action: 'bulk_filter_replace', occurrences: 2 })
    await vi.waitFor(() => expect(posthogMock.capture).toHaveBeenCalledWith('chart_updated', { action: 'bulk_filter_replace', occurrences: 2 }))
    expect(sanitizePostHogEvent({ event: 'chart_deleted', properties: { chart_id: '1a2b3c4d', series_id: 'x', filter_hash: 'y', $os: 'Linux' } })?.properties).toEqual({ $os: 'Linux' })
  })
})

describe('the PostHog payload (D6, root; TEL-001)', () => {
  it('sends no procurement party code in any URL property the SDK adds, on any event', () => {
    const origin = window.location.origin
    const event = sanitizePostHogEvent({
      event: '$pageleave',
      properties: {
        $current_url: `${origin}/procurement/suppliers/14837428?year=2025`,
        $pathname: '/procurement/suppliers/14837428',
        $prev_pageview_pathname: '/procurement/institutions/4267117',
        $referrer: `${origin}/procurement/analytics?tip=directe&furnizor=14837428`,
        $initial_current_url: `${origin}/Procurement/Analytics?tip=directe&furnizor=14837428`,
        $title: 'Example SRL (CUI 14837428) — Transparenta.eu',
        title: 'The company with tax ID 4267117',
      },
    })
    expect(JSON.stringify(event)).not.toContain('14837428')
    expect(event?.properties).toEqual({
      $current_url: `${origin}/procurement/suppliers/$cui`,
      $pathname: '/procurement/suppliers/$cui',
      $prev_pageview_pathname: '/procurement/institutions/$cui',
      $referrer: `${origin}/procurement/analytics`,
      $initial_current_url: `${origin}${telemetryPath('/Procurement/Analytics')}`,
    })
  })
})
