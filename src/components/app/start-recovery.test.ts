import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RELOAD_STATE_KEY, RESET_AFTER_MS } from '@/lib/chunk-recovery'
import { startRecoveryScript } from './start-recovery'

/** The document's own script, run as the browser runs it: each case is one page load, with its listener taken away after. */
describe('startRecoveryScript', () => {
  const replace = vi.fn()
  const reload = vi.fn()
  let stop: () => void = () => undefined

  function load(href: string) {
    vi.stubGlobal('location', { href, replace, reload })
    const add = vi.spyOn(window, 'addEventListener')
    window.eval(startRecoveryScript({ message: 'Pagina nu s-a încărcat complet.', reload: 'Reîncarcă pagina' }))
    const [type, listener, capture] = add.mock.calls[0]!
    add.mockRestore()
    stop = () => window.removeEventListener(type, listener as EventListener, capture as boolean)
  }
  function fail(type = 'module') {
    const script = document.createElement('script')
    script.type = type
    script.setAttribute('src', '/assets/index-X.js')
    document.body.append(script)
    script.dispatchEvent(new Event('error'))
  }

  beforeEach(() => {
    sessionStorage.clear()
    replace.mockClear()
    reload.mockClear()
    document.body.innerHTML = ''
  })
  afterEach(() => {
    stop()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('opens the address once more when the start script fails, and says so when it fails again', () => {
    load('https://transparenta.eu/companies/1?lang=en#bani')
    fail()
    expect(replace).toHaveBeenCalledOnce()
    const next = String(replace.mock.calls[0]![0])
    expect(next).toMatch(/^https:\/\/transparenta\.eu\/companies\/1\?lang=en&__reload=\d+#bani$/u)
    expect(document.querySelector('[role=alert]')).toBeNull()

    stop()
    load(next)
    fail()
    expect(replace).toHaveBeenCalledOnce()
    expect(document.querySelector('[role=alert]')?.textContent).toBe('Pagina nu s-a încărcat complet. Reîncarcă pagina')
    document.querySelector<HTMLButtonElement>('[role=alert] button')!.click()
    expect(reload).toHaveBeenCalledOnce()
  })

  it('shares the limit of the site’s other reload: none within five minutes of the last, one after', () => {
    sessionStorage.setItem(RELOAD_STATE_KEY, JSON.stringify({ count: 1, lastAttempt: Date.now() - RESET_AFTER_MS / 2 }))
    load('https://transparenta.eu/')
    fail()
    expect(replace).not.toHaveBeenCalled()
    expect(document.querySelector('[role=alert]')).not.toBeNull()

    sessionStorage.setItem(RELOAD_STATE_KEY, JSON.stringify({ count: 1, lastAttempt: Date.now() - RESET_AFTER_MS - 1 }))
    fail()
    expect(replace).toHaveBeenCalledOnce()
  })

  it('does not reload offline, nor for a script that is not the page’s own start', () => {
    load('https://transparenta.eu/')
    fail('text/javascript')
    expect(document.querySelector('[role=alert]')).toBeNull()
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    fail()
    expect(replace).not.toHaveBeenCalled()
    expect(document.querySelector('[role=alert]')).not.toBeNull()
  })
})
