// @vitest-environment-options {"url":"https://dev.transparenta.eu/cookies"}
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import userEvent from '@testing-library/user-event'
import { act, render, screen } from '@/test/test-utils'
import { acceptAll, declineAll, getConsent, getDefaultConsent, setConsent } from '@/lib/consent'
import { sendFixture } from '../lib/umami-pilot'
import { CookieSettingsPage } from './cookie-settings-page'
import { ConsentCard } from './consent-card'

vi.mock('@tanstack/react-router', async importOriginal => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  Link: () => null,
  useMatches: () => false,
  useLocation: () => ({ pathname: '/cookies', searchStr: '' }),
}))

const key = '__TRANSPARENTA_UMAMI_FIXTURE__'
const submit = vi.fn(() => Promise.resolve())
const allow = () => setConsent({ ...getDefaultConsent(), umamiPilot: { version: 1, pages: true, features: false } })

describe('isolated dev consent', () => {
  beforeEach(() => {
    localStorage.clear()
    history.replaceState(null, '', '/cookies?redirect=SECRET')
    vi.stubGlobal('fetch', submit.mockClear())
    Reflect.set(window, key, true)
  })
  afterEach(() => {
    Reflect.deleteProperty(window, key)
    localStorage.clear()
  })

  it('does not translate all-on, invalid or legacy choices into pilot permissions', () => {
    acceptAll()
    sendFixture('pages')
    localStorage.setItem('cookie-consent', JSON.stringify({ ...getConsent(), umamiPilot: { pages: true } }))
    sendFixture('pages')
    expect(submit).not.toHaveBeenCalled()
  })

  it('never sends outside the synthetic profile or the approved route', () => {
    allow()
    Reflect.deleteProperty(window, key)
    sendFixture('pages')
    history.replaceState(null, '', '/justitie')
    Reflect.set(window, key, true)
    sendFixture('pages')
    expect(submit).not.toHaveBeenCalled()
  })

  it('allows only the selected fixture and leaves no replay choice enabled by default', async () => {
    const user = userEvent.setup()
    render(<CookieSettingsPage onReturn={vi.fn()} />)
    const page = await screen.findByRole('switch', { name: /Pagini vizitate/ })
    expect(page).toHaveAttribute('aria-checked', 'false')
    await user.click(page)
    expect(getConsent().umamiPilot).toBeUndefined()
    await user.click(screen.getByRole('button', { name: 'Salvează alegerea' }))
    expect(submit).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Simulează o vizită' }))
    expect(screen.getByRole('button', { name: 'Simulează o acțiune' })).toBeDisabled()
    expect(submit).toHaveBeenCalledExactlyOnceWith('/measure/v1', expect.objectContaining({
      body: '{"v":1,"event":"demo_opened"}', credentials: 'omit', referrerPolicy: 'no-referrer',
      redirect: 'error', headers: { 'Content-Type': 'application/json' },
    }))
    expect(getConsent()).toMatchObject({ analytics: false, sentry: false })
    act(() => {
      localStorage.clear()
      window.dispatchEvent(new StorageEvent('storage', { key: null }))
    })
    expect(page).toHaveAttribute('aria-checked', 'false')
    sendFixture('pages')
    expect(submit).toHaveBeenCalledTimes(1)
  })

  it('lets the card grant feature consent without a page grant', async () => {
    const user = userEvent.setup()
    render(<ConsentCard onGone={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: 'Alege ce pornești' }))
    await user.click(await screen.findByRole('switch', { name: /Funcții folosite/ }))
    await user.click(screen.getByRole('button', { name: 'Salvează alegerea' }))
    expect(getConsent().umamiPilot).toEqual({ version: 1, pages: false, features: true })
    sendFixture('pages')
    sendFixture('features')
    expect(submit).toHaveBeenCalledExactlyOnceWith('/measure/v1', expect.objectContaining({
      body: '{"v":1,"event":"demo_next_clicked"}',
    }))
  })

  it('aborts in-flight delivery on withdrawal and does not retry', () => {
    allow()
    const fetch = vi.fn((_url: string, _init: RequestInit) => new Promise(() => {}))
    vi.stubGlobal('fetch', fetch)
    sendFixture('pages')
    declineAll()
    expect(fetch.mock.calls[0][1].signal?.aborted).toBe(true)
    sendFixture('pages')
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('gives an ordinary dev browser no pilot control, grant or request', async () => {
    Reflect.deleteProperty(window, key)
    const user = userEvent.setup()
    render(<CookieSettingsPage onReturn={vi.fn()} />)
    expect(await screen.findByRole('switch', { name: /Pagini vizitate/ })).toBeDisabled()
    expect(screen.getByRole('switch', { name: /Funcții folosite/ })).toBeDisabled()
    expect(screen.queryByRole('button', { name: /^Simulează/ })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Acceptă tot' }))
    await user.click(screen.getByRole('button', { name: 'Salvează alegerea' }))
    expect(getConsent()).toMatchObject({ analytics: true, sentry: true })
    expect(getConsent().umamiPilot).toBeUndefined()
    expect(submit).not.toHaveBeenCalled()
  })

  it.each([['the string "true"', 'true'], ['the number 1', 1], ['an object', {}]])(
    'does not take %s for the synthetic marker',
    (_label, marker) => {
      allow()
      Reflect.set(window, key, marker)
      sendFixture('pages')
      expect(submit).not.toHaveBeenCalled()
      Reflect.set(window, key, true)
      sendFixture('pages')
      expect(submit).toHaveBeenCalledTimes(1)
    },
  )

  it.each([
    'https://transparenta.eu',
    'http://dev.transparenta.eu',
    'https://dev.transparenta.eu:8443',
    'https://dev.transparenta.eu.example.com',
    'http://localhost:3000',
  ])('neither reads, writes nor uses a pilot grant on %s', origin => {
    allow()
    sendFixture('pages')
    expect(submit).toHaveBeenCalledTimes(1)

    // The dev grant is still in storage and the marker is still set.
    vi.stubGlobal('location', new URL('/cookies', origin))
    expect(getConsent().umamiPilot).toBeUndefined()
    sendFixture('pages')
    allow()
    expect(JSON.parse(localStorage.getItem('cookie-consent') ?? '{}')).not.toHaveProperty('umamiPilot')
    sendFixture('pages')
    expect(submit).toHaveBeenCalledTimes(1)
  })

  it('keeps the pilot off the public settings page', async () => {
    allow()
    vi.stubGlobal('location', new URL('https://transparenta.eu/cookies'))
    render(<CookieSettingsPage onReturn={vi.fn()} />)
    // Storage has been read, so the pilot is absent rather than not yet drawn.
    expect(await screen.findByText(/Ultima alegere/)).toBeInTheDocument()
    expect(screen.queryByRole('switch', { name: /Pagini vizitate|Funcții folosite/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Simulează/ })).not.toBeInTheDocument()
  })

  describe('with an invalid stored grant', () => {
    const pilot = { version: 1, pages: true, features: true }
    const stored = (over: Record<string, unknown> = {}) => JSON.stringify({
      version: 1, essential: true, analytics: false, sentry: false,
      updatedAt: '2026-12-31T10:00:00.000Z', umamiPilot: pilot, ...over,
    })

    it.each([
      ['another pilot version', stored({ umamiPilot: { ...pilot, version: 2 } })],
      ['a text pilot version', stored({ umamiPilot: { ...pilot, version: '1' } })],
      ['a text permission', stored({ umamiPilot: { ...pilot, pages: 'true' } })],
      ['a missing permission', stored({ umamiPilot: { version: 1, pages: true } })],
      ['a bare true', stored({ umamiPilot: true })],
      ['another consent version', stored({ version: 2 })],
      ['no decision date', stored({ updatedAt: undefined })],
      ['malformed JSON', `${stored()}{`],
    ])('sends nothing for %s', (_label, blob) => {
      localStorage.setItem('cookie-consent', stored())
      sendFixture('pages')
      expect(submit).toHaveBeenCalledTimes(1)

      localStorage.setItem('cookie-consent', blob)
      sendFixture('pages')
      sendFixture('features')
      expect(submit).toHaveBeenCalledTimes(1)
    })
  })

  it('checks the route and the marker again at the click, not only when drawn', async () => {
    allow()
    const user = userEvent.setup()
    render(<CookieSettingsPage onReturn={vi.fn()} />)
    const visit = await screen.findByRole('button', { name: 'Simulează o vizită' })
    expect(visit).toBeEnabled()

    for (const path of ['/cookie-policy', '/cookies/detalii']) {
      history.replaceState(null, '', path)
      await user.click(visit)
    }
    history.replaceState(null, '', '/cookies')
    Reflect.deleteProperty(window, key)
    await user.click(visit)
    expect(submit).not.toHaveBeenCalled()

    Reflect.set(window, key, true)
    await user.click(visit)
    expect(submit).toHaveBeenCalledTimes(1)
  })

  describe('withdrawal while a request is in flight', () => {
    /** Never answers, and rejects on abort as a real fetch does. */
    const holdRequests = () => {
      const fetch = vi.fn((_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
      }))
      vi.stubGlobal('fetch', fetch)
      return fetch
    }

    it('follows a withdrawal made in another tab, and does not replay when consent returns', async () => {
      allow()
      const fetch = holdRequests()
      sendFixture('pages')
      expect(fetch.mock.calls[0][1].signal?.aborted).toBe(false)

      // Another tab writes storage; this one only hears the storage event.
      localStorage.setItem('cookie-consent', JSON.stringify({ ...getConsent(), umamiPilot: undefined }))
      window.dispatchEvent(new StorageEvent('storage', { key: 'cookie-consent' }))
      expect(fetch.mock.calls[0][1].signal?.aborted).toBe(true)

      allow()
      await new Promise(resolve => setTimeout(resolve, 0))
      expect(fetch).toHaveBeenCalledTimes(1)
    })

    it('stops only the purpose that was withdrawn', () => {
      setConsent({ ...getDefaultConsent(), umamiPilot: { version: 1, pages: true, features: true } })
      const fetch = holdRequests()
      sendFixture('pages')
      sendFixture('features')

      setConsent({ ...getConsent(), umamiPilot: { version: 1, pages: false, features: true } })
      expect(fetch.mock.calls.map(([, init]) => init.signal?.aborted)).toEqual([true, false])
      sendFixture('pages')
      expect(fetch).toHaveBeenCalledTimes(2)

      declineAll()
      expect(fetch.mock.calls[1][1].signal?.aborted).toBe(true)
    })

    it('stops even when the withdrawal cannot be saved', () => {
      allow()
      const fetch = holdRequests()
      sendFixture('pages')
      const setItem = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
        throw new DOMException('Storage blocked', 'QuotaExceededError')
      })
      try {
        expect(declineAll()).toBe(false)
        expect(fetch.mock.calls[0][1].signal?.aborted).toBe(true)
        sendFixture('pages')
        expect(fetch).toHaveBeenCalledTimes(1)
      } finally {
        setItem.mockRestore()
        // A successful save clears the store's "last write failed" state.
        declineAll()
      }
    })
  })
})
