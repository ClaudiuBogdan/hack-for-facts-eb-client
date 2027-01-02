import { getConsent, isUmamiDev, type PilotPurpose } from '@/lib/consent'

// No secret in the client. Only the isolated browser harness supplies the
// short-lived collector proof at the transport boundary, outside page JS.
export function isSyntheticBrowser(): boolean {
  return isUmamiDev() && Reflect.get(window, '__TRANSPARENTA_UMAMI_FIXTURE__') === true
}

export function sendFixture(purpose: PilotPurpose): void {
  if (!isSyntheticBrowser() || window.location.pathname !== '/cookies') return
  if (purpose !== 'pages' && purpose !== 'features') return
  const allowed = () => isSyntheticBrowser() && window.location.pathname === '/cookies' &&
    getConsent().umamiPilot?.[purpose] === true
  if (!allowed()) return

  const controller = new AbortController()
  const cancel = () => controller.abort()
  const check = () => { if (!allowed()) cancel() }
  const done = () => {
    window.clearTimeout(timer)
    window.removeEventListener('storage', check)
    window.removeEventListener('consent:changed', check)
    window.removeEventListener('pagehide', cancel)
  }
  window.addEventListener('storage', check)
  window.addEventListener('consent:changed', check)
  window.addEventListener('pagehide', cancel)
  const timer = window.setTimeout(cancel, 3000)
  try {
    if (!allowed()) return done()
    void fetch('/measure/v1', {
      method: 'POST',
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      mode: 'same-origin',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ v: 1, event: purpose === 'pages' ? 'demo_opened' : 'demo_next_clicked' }),
    }).then(done, done)
  } catch {
    done()
  }
}
