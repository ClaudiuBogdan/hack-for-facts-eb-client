export type PilotPurpose = 'pages' | 'features'
export type PilotChoices = Readonly<{ version: 1; pages: boolean; features: boolean }>

export function isUmamiDev(): boolean {
  return typeof window !== 'undefined' && window.location.origin === 'https://dev.transparenta.eu'
}

export function readPilot(input: unknown): PilotChoices | undefined {
  if (!input || typeof input !== 'object') return undefined
  const p = input as Partial<PilotChoices>
  if (p.version !== 1 || typeof p.pages !== 'boolean' || typeof p.features !== 'boolean') return undefined
  return { version: 1, pages: p.pages, features: p.features }
}

export type CookieCategory = 'essential' | 'analytics'

export type ConsentPreferences = {
  readonly version: 1
  readonly essential: true
  readonly umamiPilot?: PilotChoices
  analytics: boolean
  /**
   * Explicit permission for enhanced error reporting (Sentry).
   * When false, only minimal anonymous error telemetry may be sent
   * under essential cookies to keep the service reliable.
   */
  sentry: boolean
  updatedAt: string
}

const CONSENT_STORAGE_KEY = 'cookie-consent'
let writeFailed = false

/**
 * The stored decision, or null when there is none this schema version can
 * honour. Validation lives here alone so the banner gate
 * (`hasStoredConsentDecision`) and the value gate (`getConsent`) can never
 * drift: a blob written by a different consent schema carries different
 * semantics, so it is not a decision — and must not keep analytics or Sentry
 * enabled while the banner is asking the user again.
 */
function readStoredConsent(): ConsentPreferences | null {
  if (typeof window === 'undefined' || writeFailed) return null

  try {
    const stored = window.localStorage.getItem(CONSENT_STORAGE_KEY)
    if (!stored) return null

    const parsed = JSON.parse(stored) as Partial<ConsentPreferences>
    if (parsed?.version !== 1 || typeof parsed.updatedAt !== 'string') {
      return null
    }

    return {
      version: 1,
      essential: true,
      ...(isUmamiDev() && readPilot(parsed.umamiPilot) ? { umamiPilot: readPilot(parsed.umamiPilot) } : {}),
      analytics: parsed.analytics === true,
      sentry: parsed.sentry === true,
      updatedAt: parsed.updatedAt,
    }
  } catch {
    return null
  }
}

export function hasStoredConsentDecision(): boolean {
  return readStoredConsent() !== null
}

export function getDefaultConsent(): ConsentPreferences {
  return {
    version: 1,
    essential: true,
    analytics: false,
    sentry: false,
    updatedAt: new Date().toISOString(),
  }
}

/**
 * The effective preferences. Falls back to the privacy-safe defaults (analytics
 * and Sentry off) whenever there is no readable v1 decision — consent is never
 * inferred from an unreadable or foreign-version blob.
 */
export function getConsent(): ConsentPreferences {
  return readStoredConsent() ?? getDefaultConsent()
}

export function setConsent(next: ConsentPreferences): boolean {
  if (typeof window === 'undefined') return false
  const payload: ConsentPreferences = {
    analytics: next.analytics === true,
    sentry: next.sentry === true,
    ...(isUmamiDev() && readPilot(next.umamiPilot) ? { umamiPilot: readPilot(next.umamiPilot) } : {}),
    version: 1,
    essential: true,
    updatedAt: new Date().toISOString(),
  }
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(payload))
    writeFailed = false
  } catch {
    writeFailed = true
    try {
      window.localStorage.removeItem(CONSENT_STORAGE_KEY)
    } catch {
      // Storage may be fully blocked. Keep optional telemetry off in this tab.
    }
  }

  window.dispatchEvent(new CustomEvent('consent:changed', { detail: writeFailed ? getDefaultConsent() : payload }))
  return !writeFailed
}

export function acceptAll(): boolean {
  const current = getConsent()
  return setConsent({ ...current, analytics: true, sentry: true })
}

export function declineAll(): boolean {
  const current = getConsent()
  return setConsent({ ...current, analytics: false, sentry: false, umamiPilot: undefined })
}

export function hasAnalyticsConsent(): boolean {
  return getConsent().analytics === true
}

export function hasSentryConsent(): boolean {
  return getConsent().sentry === true
}

export function onConsentChange(handler: (prefs: ConsentPreferences) => void): () => void {
  const listener = (e: Event) => {
    const custom = e as CustomEvent<ConsentPreferences>
    handler(custom.detail ?? getConsent())
  }
  window.addEventListener('consent:changed', listener)
  const sync = (event: StorageEvent) => {
    if (event.key === null || event.key === CONSENT_STORAGE_KEY) handler(getConsent())
  }
  if (isUmamiDev()) window.addEventListener('storage', sync)
  return () => {
    window.removeEventListener('consent:changed', listener)
    window.removeEventListener('storage', sync)
  }
}

