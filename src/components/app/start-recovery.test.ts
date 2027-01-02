import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RELOAD_STATE_KEY, RESET_AFTER_MS } from '@/lib/chunk-recovery'
import { START_RECOVERY_SCRIPT } from './start-recovery'

/** The document's own script, run as the browser runs it: each case is one page load, with its listener taken away after. */
describe('the start recovery script', () => {
  const replace = vi.fn()
  const reload = vi.fn()
  let stop: () => void = () => undefined

  function load(href: string) {
    vi.stubGlobal('location', { href, origin: new URL(href).origin, replace, reload })
    // A relative address is read against the page, as in the browser.
    document.head.innerHTML = `<base href="${href}">`
    document.body.innerHTML = '<main>as the server wrote it</main>'
    const add = vi.spyOn(window, 'addEventListener')
    window.eval(START_RECOVERY_SCRIPT)
    const [type, listener, capture] = add.mock.calls[0]!
    add.mockRestore()
    stop = () => window.removeEventListener(type, listener as EventListener, capture as boolean)
  }
  function fail(type = 'module', src: string | null = '/assets/index-X.js') {
    const script = document.createElement('script')
    script.type = type
    if (src !== null) script.setAttribute('src', src)
    document.head.append(script)
    script.dispatchEvent(new Event('error'))
    script.remove()
  }
  /** Nothing added, nothing taken away. */
  const expectPageUntouched = () => expect(document.body.innerHTML).toBe('<main>as the server wrote it</main>')

  beforeEach(() => {
    sessionStorage.clear()
    replace.mockClear()
    reload.mockClear()
  })
  afterEach(() => {
    stop()
    document.head.innerHTML = ''
    document.body.innerHTML = ''
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('opens the address once more when the start script fails, and leaves the page as it is when it fails again', () => {
    load('https://transparenta.eu/companies/1?lang=en#bani')
    fail()
    expect(replace).toHaveBeenCalledOnce()
    const next = String(replace.mock.calls[0]![0])
    expect(next).toMatch(/^https:\/\/transparenta\.eu\/companies\/1\?lang=en&__reload=\d+#bani$/u)
    expectPageUntouched()

    stop()
    load(next)
    fail()
    expect(replace).toHaveBeenCalledOnce()
    expect(reload).not.toHaveBeenCalled()
    expect(document.querySelector('[role=alert]')).toBeNull()
    expectPageUntouched()
  })

  it('shares the limit of the site’s other reload: none within five minutes of the last, one after', () => {
    sessionStorage.setItem(RELOAD_STATE_KEY, JSON.stringify({ count: 1, lastAttempt: Date.now() - RESET_AFTER_MS / 2 }))
    load('https://transparenta.eu/')
    fail()
    expect(replace).not.toHaveBeenCalled()
    expectPageUntouched()

    sessionStorage.setItem(RELOAD_STATE_KEY, JSON.stringify({ count: 1, lastAttempt: Date.now() - RESET_AFTER_MS - 1 }))
    fail()
    expect(replace).toHaveBeenCalledOnce()
  })

  it.each([
    ['from another address', 'module', 'https://example.org/assets/index-X.js'],
    ['from an address that only begins like ours', 'module', 'https://transparenta.eu.example.org/assets/index-X.js'],
    ['of this address, outside /assets/', 'module', '/other/index-X.js'],
    ['written into the page', 'module', null],
    ['that is no module', 'text/javascript', '/assets/index-X.js'],
  ])('does nothing for a script %s', (_what, type, src) => {
    load('https://transparenta.eu/')
    fail(type, src)
    expect(replace).not.toHaveBeenCalled()
    expectPageUntouched()
    // The page's one reload is still there for a start file.
    fail()
    expect(replace).toHaveBeenCalledOnce()
  })

  it('does nothing offline', () => {
    load('https://transparenta.eu/')
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    fail()
    expect(replace).not.toHaveBeenCalled()
    expectPageUntouched()
  })
})
