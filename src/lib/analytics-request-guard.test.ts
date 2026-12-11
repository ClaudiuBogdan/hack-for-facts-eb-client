import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { PostHog } from 'posthog-js'
import { guardPostHogRequests, posthogInitOptions } from './analytics'
import { getRouter } from '@/router'

// The guard checks consent again before each request (TEL-001): a page-leave on unload after consent was withdrawn is not sent.
const consent = vi.hoisted(() => ({ analytics: true }))
vi.mock('@/lib/consent', () => ({ hasAnalyticsConsent: () => consent.analytics }))

/**
 * TEL-001: every request PostHog sends is scrubbed at its request layer, not
 * only what meets `before_send` (its logs and conversations widget carry the
 * page URL past it). Against the installed posthog-js, with no `before_send`:
 * the request layer alone must hold.
 */

const CODE = '14837428'
const INSTITUTION = '4267117'

// The browser router registers the route matcher the templates are read from.
beforeAll(() => {
  getRouter()
})

afterEach(() => {
  consent.analytics = true
  window.history.replaceState(null, '', '/')
})

type Sent = { url?: string; data?: unknown }

/** The real SDK, its request layer below the guard recording what would go to the network. */
function realPostHog(options: { pageleave?: boolean } = {}): { posthog: PostHog; sent: Sent[] } {
  // The SDK keeps its session properties (entry page, referrer) in the browser's storage even with memory persistence: a fresh session each time.
  window.sessionStorage.clear()
  window.localStorage.clear()
  const posthog = new PostHog()
  const sent: Sent[] = []
  ;(posthog as unknown as { _send_request: (request: Sent) => void })._send_request = (request) => sent.push(request)
  guardPostHogRequests(posthog)
  // The app's own init options, so the SDK runs as it does in production (persistence, everything remote off). Three
  // overrides: no before_send, so the request layer is shown to hold alone; unbatched sends, so a test reads them at once;
  // page-leave only where a test asks for it.
  posthog.init('phc_test', {
    ...posthogInitOptions('https://ph.example'),
    before_send: undefined,
    request_batching: false,
    capture_pageleave: options.pageleave ?? false,
  })
  return { posthog, sent }
}

/** Each event in what was sent, with its properties and person properties. */
function eventsOf(sent: Sent[]): { event: string; properties: Record<string, unknown>; $set_once?: Record<string, unknown> }[] {
  return sent.flatMap((request) => (Array.isArray(request.data) ? request.data : [request.data])) as never
}

function withReferrer<T>(referrer: string, run: () => Promise<T>): Promise<T> {
  const original = Object.getOwnPropertyDescriptor(Document.prototype, 'referrer')
  Object.defineProperty(document, 'referrer', { configurable: true, get: () => referrer })
  return run().finally(() => {
    delete (document as { referrer?: string }).referrer
    if (original) Object.defineProperty(Document.prototype, 'referrer', original)
  })
}

describe('the PostHog request guard (TEL-001)', () => {
  it('scrubs what PostHog sends with no before_send at all, through the real SDK', async () => {
    window.history.replaceState(null, '', `/procurement/suppliers/${CODE}?tip=directe&furnizor=${CODE}`)
    const posthog = new PostHog()
    // What would go to the network, as the SDK's own request layer receives it: below the guard, no network.
    const sent: unknown[] = []
    ;(posthog as unknown as { _send_request: (options: unknown) => void })._send_request = (options) => sent.push(options)
    guardPostHogRequests(posthog)
    posthog.init('phc_test', {
      api_host: 'https://ph.example',
      autocapture: false,
      capture_pageview: false,
      capture_pageleave: false,
      disable_session_recording: true,
      advanced_disable_flags: true,
      request_batching: false,
      disable_surveys: true,
      persistence: 'memory',
    })
    posthog.capture('page_viewed', { at: `https://transparenta.eu/Companies/${CODE}`, title: `Example SRL (CUI ${CODE})` })
    await vi.waitFor(() => expect(JSON.stringify(sent)).toContain('page_viewed'))
    // The SDK's own properties ($current_url, $pathname) and the event's: none carries the code.
    expect(JSON.stringify(sent)).toContain('$current_url')
    expect(JSON.stringify(sent)).not.toContain(CODE)
  })

  it('sends no search term from a search link or a search engine’s referrer, through the real SDK (docs/design/landing-search-query-param.md)', async () => {
    window.history.replaceState(null, '', '/?q=Consiliul%0APopescu')
    const referrer = Object.getOwnPropertyDescriptor(Document.prototype, 'referrer')
    Object.defineProperty(document, 'referrer', { configurable: true, get: () => 'https://www.bing.com/search?q=Cluj+Nord' })
    try {
      const posthog = new PostHog()
      const sent: unknown[] = []
      ;(posthog as unknown as { _send_request: (options: unknown) => void })._send_request = (options) => sent.push(options)
      guardPostHogRequests(posthog)
      posthog.init('phc_test', {
        api_host: 'https://ph.example',
        autocapture: false,
        capture_pageview: false,
        capture_pageleave: false,
        disable_session_recording: true,
        advanced_disable_flags: true,
        request_batching: false,
        disable_surveys: true,
        persistence: 'memory',
      })
      posthog.capture('$pageview')
      await vi.waitFor(() => expect(JSON.stringify(sent)).toContain('$pageview'))
      // The SDK copied the engine's keyword under three names; none of it, nor the link's term, leaves.
      // The SDK copies the engine's keyword (`ph_keyword`); it is dropped whole (TEL-001, owner 11 December 2026).
      expect(JSON.stringify(sent)).not.toContain('ph_keyword')
      expect(JSON.stringify(sent)).not.toMatch(/Cluj|Nord|Consiliul|Popescu/u)
    } finally {
      delete (document as { referrer?: string }).referrer
      if (referrer) Object.defineProperty(Document.prototype, 'referrer', referrer)
    }
  })

  it('sends no search from a campaign parameter PostHog stores decoded, through the real SDK', async () => {
    window.history.replaceState(null, '', '/?utm_content=%2F%3Fq%3D%2BPopescu&gad_source=%2F%3Fq%3DPrimaria%2BCluj&utm_source=newsletter')
    const posthog = new PostHog()
    const sent: unknown[] = []
    ;(posthog as unknown as { _send_request: (options: unknown) => void })._send_request = (options) => sent.push(options)
    guardPostHogRequests(posthog)
    posthog.init('phc_test', {
      api_host: 'https://ph.example',
      autocapture: false,
      capture_pageview: false,
      capture_pageleave: false,
      disable_session_recording: true,
      advanced_disable_flags: true,
      request_batching: false,
      disable_surveys: true,
      persistence: 'memory',
    })
    posthog.capture('$pageview')
    await vi.waitFor(() => expect(JSON.stringify(sent)).toContain('$pageview'))
    // Of the campaign fields only the three tags leave (owner, 11 December 2026).
    expect(JSON.stringify(sent)).not.toContain('utm_content')
    expect(JSON.stringify(sent)).toContain('newsletter')
    expect(JSON.stringify(sent)).not.toMatch(/Primaria|Popescu|Cluj/u)
  })

  it('scrubs a request\'s URL and body, and drops one it cannot read', () => {
    const send = vi.fn()
    const posthog = { _send_request: send } as never
    guardPostHogRequests(posthog)
    const guarded = (posthog as { _send_request: (options: unknown) => void })._send_request
    // The logs endpoint is not used by the app: dropped whole (TEL-001 review A).
    guarded({ url: `https://ph.example/i/v1/logs?u=%2Fprocurement%2Fsuppliers%2F${CODE}`, data: { context: { currentUrl: `https://transparenta.eu/procurement/suppliers/${CODE}` } } })
    guarded({ url: `https://ph.example/i/v0/e/?u=%2Fprocurement%2Fsuppliers%2F${CODE}`, data: { context: { currentUrl: `${window.location.origin}/procurement/suppliers/${CODE}` } } })
    guarded({ url: 'https://ph.example/api/conversations/v1/widget/message', data: { current_url: `${window.location.origin}/companies/${CODE}`, big: 10n } })
    expect(send).toHaveBeenCalledTimes(2)
    expect(JSON.stringify(send.mock.calls)).not.toContain(CODE)
    // The page's address never goes as `Referer`: origin only.
    expect(send.mock.calls.every(([options]) => (options as { fetchOptions?: { referrerPolicy?: string } }).fetchOptions?.referrerPolicy === 'strict-origin')).toBe(true)
    const cyclic: Record<string, unknown> = {}
    cyclic.self = cyclic
    const callback = vi.fn()
    guarded({ url: 'https://ph.example/e/', data: cyclic, fireCallbackOnDrop: true, callback })
    expect(send).toHaveBeenCalledTimes(2)
    expect(callback).toHaveBeenCalledWith({ statusCode: 0 })
  })

  it('sends nothing to the logs and metrics endpoints, which the app does not use (review A, finding 2)', () => {
    const send = vi.fn()
    const posthog = { _send_request: send } as never
    guardPostHogRequests(posthog)
    const guarded = (posthog as { _send_request: (options: unknown) => void })._send_request
    const origin = window.location.origin
    const otlp = { resourceLogs: [{ scopeLogs: [{ logRecords: [{ body: { stringValue: `[app] failed at ${origin}/ngos/${CODE}` }, attributes: [{ key: 'url.full', value: { stringValue: `${origin}/ngos/${CODE}` } }] }] }] }] }
    const callback = vi.fn()
    guarded({ url: 'https://ph.example/i/v1/logs', data: otlp, fireCallbackOnDrop: true, callback })
    guarded({ url: 'https://ph.example/i/v1/metrics', data: otlp })
    expect(send).not.toHaveBeenCalled()
    expect(callback).toHaveBeenCalledWith({ statusCode: 0 })
    // The same shape on any other endpoint: no code, wherever the address sits.
    guarded({ url: 'https://ph.example/e/', data: otlp })
    expect(send).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(send.mock.calls)).not.toContain(CODE)
  })

  it('reads a body PostHog sends as text like one it sends as an object, and drops one it cannot read (review B, finding 4)', () => {
    const send = vi.fn()
    const posthog = { _send_request: send } as never
    guardPostHogRequests(posthog)
    const guarded = (posthog as { _send_request: (options: unknown) => void })._send_request
    guarded({ url: 'https://ph.example/e/', data: JSON.stringify({ properties: { $current_url: `https://transparenta.eu/pnrr/organizatii/${CODE}` } }) })
    const callback = vi.fn()
    guarded({ url: 'https://ph.example/e/', data: `not json ${CODE}`, fireCallbackOnDrop: true, callback })
    expect(send).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(send.mock.calls)).not.toContain(CODE)
    expect(callback).toHaveBeenCalledWith({ statusCode: 0 })
  })

  it('sends no landing search text, whatever shape the address takes (docs/design/landing-search-query-param.md)', () => {
    const send = vi.fn()
    const posthog = { _send_request: send } as never
    guardPostHogRequests(posthog)
    const guarded = (posthog as { _send_request: (options: unknown) => void })._send_request
    guarded({
      url: 'https://ph.example/e/',
      data: {
        properties: {
          $current_url: 'https://transparenta.eu/?%71=Cluj',
          $referrer: 'https://transparenta.eu/?q=first&q=second',
          $initial_current_url: 'https://transparenta.eu/?redirect=%2F%3Fq%3DIasi&q=Napoca',
          link: '//transparenta.eu/?q=Brasov',
          html: '<a href="/?harta=venituri&amp;q=Arad">',
          filtered: 'https://transparenta.eu/?furnizor=14837428&q=River%20Town',
          parenthesised: 'https://transparenta.eu/?q=(CJ)%20Popescu',
          entity: '<a href="/?q=O&#x27;Brien">',
          ph_keyword: 'Cluj Nord',
        },
        $set_once: { $initial_ph_keyword: 'Cluj Nord' },
      },
    })
    expect(send).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(send.mock.calls)).not.toMatch(/Cluj|first|second|Iasi|Napoca|Brasov|Arad|River|Town|Popescu|Brien/u)
  })

  it('without the SDK\'s request layer, PostHog is not started at all', () => {
    expect(() => guardPostHogRequests({} as never)).toThrow('analytics stays off')
  })
})

describe('route templates through the real SDK (TEL-001, owner 11 December 2026)', () => {
  it('sends a hostile address and referrer as templates, with only the three tags: no code in any campaign or click field', async () => {
    const origin = window.location.origin
    const clickIds = ['gclid', 'fbclid', 'msclkid', 'gad_source', 'mc_cid', 'utm_content', 'utm_term'].map((key) => `${key}=${CODE}`).join('&')
    window.history.replaceState(null, '', `/procurement/suppliers/${CODE}?furnizor=${CODE}&utm_source=newsletter&utm_medium=${CODE}&utm_campaign=winter2026&${clickIds}`)
    await withReferrer(`https://www.google.com/search?q=SRL+${CODE}&gclid=${CODE}`, async () => {
      const { posthog, sent } = realPostHog()
      posthog.capture('$pageview')
      await vi.waitFor(() => expect(JSON.stringify(sent)).toContain('$pageview'))
      const [event] = eventsOf(sent).filter((item) => item.event === '$pageview')
      expect(JSON.stringify(sent)).not.toContain(CODE)
      expect(event?.properties.$current_url).toBe(`${origin}/procurement/suppliers/$cui?utm_source=newsletter&utm_campaign=winter2026`)
      expect(event?.properties.$pathname).toBe('/procurement/suppliers/$cui')
      // Under jsdom the SDK may record no referrer ('$direct'); when it does, only its origin leaves (the mapping: telemetry-address.test.ts).
      expect(['$direct', 'https://www.google.com']).toContain(event?.properties.$referrer)
      expect(event?.properties.utm_source).toBe('newsletter')
      expect(event?.properties.utm_campaign).toBe('winter2026')
      expect(JSON.stringify(sent)).not.toMatch(/ph_keyword|"title"|utm_medium|utm_content|utm_term|gclid|fbclid|msclkid|gad_source|mc_cid/u)
      // Every property name the SDK sent is one this guard was checked against: an upgrade that adds a field fails here first.
      const names = [...Object.keys(event?.properties ?? {}), ...Object.keys(event?.$set_once ?? {})].filter((name) => !KNOWN_PROPERTY_NAMES.has(name))
      expect(names).toEqual([])
    })
  })

  it('keeps a public institution’s code through the guard: the free-text scrub never runs over a template', async () => {
    window.history.replaceState(null, '', `/entities/${INSTITUTION}?utm_campaign=winter2026`)
    const { posthog, sent } = realPostHog()
    posthog.capture('$pageview')
    await vi.waitFor(() => expect(JSON.stringify(sent)).toContain('$pageview'))
    const [event] = eventsOf(sent).filter((item) => item.event === '$pageview')
    expect(event?.properties.$current_url).toBe(`${window.location.origin}/entities/${INSTITUTION}?utm_campaign=winter2026`)
    expect(event?.properties.$pathname).toBe(`/entities/${INSTITUTION}`)
  })

  it('sends a consented page-leave as templates', async () => {
    window.history.replaceState(null, '', `/companies/${CODE}`)
    const { posthog, sent } = realPostHog({ pageleave: true })
    posthog.capture('$pageview')
    await vi.waitFor(() => expect(JSON.stringify(sent)).toContain('$pageview'))
    window.dispatchEvent(new Event('pagehide'))
    window.dispatchEvent(new Event('unload'))
    await vi.waitFor(() => expect(JSON.stringify(sent)).toContain('$pageleave'))
    const [leave] = eventsOf(sent).filter((item) => item.event === '$pageleave')
    expect(leave?.properties.$current_url).toBe(`${window.location.origin}/companies/$cui`)
    expect(JSON.stringify(sent)).not.toContain(CODE)
  })

  it('sends nothing once consent is withdrawn, the page-leave on unload included', async () => {
    window.history.replaceState(null, '', '/companies/analytics')
    const { posthog, sent } = realPostHog({ pageleave: true })
    posthog.capture('$pageview')
    await vi.waitFor(() => expect(JSON.stringify(sent)).toContain('$pageview'))
    const before = sent.length
    consent.analytics = false
    posthog.capture('chart_opened')
    window.dispatchEvent(new Event('pagehide'))
    window.dispatchEvent(new Event('unload'))
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(sent.length).toBe(before)
  })
})

/** The property names posthog-js 1.408 sends on a page view here, once the guard has passed them (see the first test above). */
const KNOWN_PROPERTY_NAMES: ReadonlySet<string> = new Set([
  '$os', '$browser', '$device_type', '$timezone', '$timezone_offset', '$current_url', '$host', '$pathname', '$raw_user_agent',
  '$browser_version', '$browser_language', '$browser_language_prefix', '$screen_height', '$screen_width', '$viewport_height',
  '$viewport_width', '$lib', '$lib_version', '$insert_id', '$time', '$sdk_dist_channel', '$initialization_time',
  '$configured_session_timeout_ms', '$sdk_debug_extensions_init_method', '$sdk_debug_extensions_init_time_ms', 'distinct_id',
  '$device_id', '$search_engine', 'utm_source', 'utm_campaign', '$referrer', '$referring_domain', 'token', '$config_defaults',
  '$session_id', '$window_id', '$session_entry_referrer', '$session_entry_referring_domain', '$session_entry_url',
  '$session_entry_host', '$session_entry_pathname', '$session_entry_utm_source', '$session_entry_utm_campaign',
  '$session_entry_search_engine', '$recording_status', '$sdk_debug_retry_queue_size', '$lib_custom_api_host', '$pageview_id',
  '$is_identified', '$process_person_profile', '$lib_rate_limit_remaining_tokens',
])
