import { createEntityPageSsrDeadline, MAX_ENTITY_PAGE_SSR_DEADLINE_MS, type EntityPageSsrDeadline } from '@/features/entities/page-core/bootstrap/entity-page-ssr-deadline'
import { createLogger } from '@/lib/logger'

/**
 * How long a server render of `/legislation/acts/$actId` waits for the act
 * (docs/superpowers/specs/2026-12-08-legislation-act-ssr-deadline-design.md): the entity pages' deadline helpers, under
 * the act page's own limit.
 *
 * The limit is `LEGAL_ACT_SSR_DEADLINE_MS` when it holds a valid value, else `LEGAL_ACT_SSR_DEADLINE_DEFAULT_MS`
 * (4000 ms). The entity pages' `ENTITY_PAGE_SSR_DEADLINE_MS` is never read here, so neither switch shadows the other
 * and the code's default is what runs while the act variable is unset or blank. `0` turns the act limit off. A value
 * that is not a plain number of milliseconds within Node's timer range is ignored, with a warning that names the act
 * variable, and the default applies.
 *
 * Loaded with the route's loader on a server render only, never by the route tree.
 */
export const LEGAL_ACT_SSR_DEADLINE_ENV_KEY = 'LEGAL_ACT_SSR_DEADLINE_MS'

/** The largest acts' reads take up to ~2 s on every request (measured on dev, 9 Dec 2026): the limit only cuts a hung read. */
export const LEGAL_ACT_SSR_DEADLINE_DEFAULT_MS = 4000

const logger = createLogger('legal-act-ssr-deadline')

type EnvSource = Readonly<Record<string, string | undefined>>

function readProcessEnv(): EnvSource {
  if (typeof process === 'undefined') return {}
  return process.env ?? {}
}

/** The deadline in milliseconds, or `undefined` when the act variable turns it off (see the module's note). */
export function resolveLegalActSsrDeadlineMs(env: EnvSource = readProcessEnv()): number | undefined {
  const raw = env[LEGAL_ACT_SSR_DEADLINE_ENV_KEY]?.trim()
  if (raw === undefined || raw === '') return LEGAL_ACT_SSR_DEADLINE_DEFAULT_MS

  const parsed = /^\d+$/u.test(raw) ? Number(raw) : Number.NaN
  if (Number.isNaN(parsed)) {
    logger.warn('Ignoring non-numeric SSR deadline; the default applies', {
      variable: LEGAL_ACT_SSR_DEADLINE_ENV_KEY,
      value: raw,
      defaultMs: LEGAL_ACT_SSR_DEADLINE_DEFAULT_MS,
    })
    return LEGAL_ACT_SSR_DEADLINE_DEFAULT_MS
  }
  if (parsed === 0) return undefined
  if (parsed > MAX_ENTITY_PAGE_SSR_DEADLINE_MS) {
    logger.warn('SSR deadline exceeds the timer range; the default applies', {
      variable: LEGAL_ACT_SSR_DEADLINE_ENV_KEY,
      value: raw,
      maxMs: MAX_ENTITY_PAGE_SSR_DEADLINE_MS,
      defaultMs: LEGAL_ACT_SSR_DEADLINE_DEFAULT_MS,
    })
    return LEGAL_ACT_SSR_DEADLINE_DEFAULT_MS
  }
  return parsed
}

/**
 * How long a server render waits for the act's access signal (client-seo-ssr, 9 Dec 2026): the act's own limit, one
 * knob for both reads, which start together, so the render's worst case stays the act limit. The signal always has a
 * cutoff, the default when the act limit is off: it may never hold or fail the page, and a signal that misses it
 * closes the page to indexing.
 */
export function resolveLegalActAccessCutoffMs(env: EnvSource = readProcessEnv()): number {
  return resolveLegalActSsrDeadlineMs(env) ?? LEGAL_ACT_SSR_DEADLINE_DEFAULT_MS
}

/**
 * The act page's deadline, on the server only. A limit turned off is `undefined` here, never handed on as
 * `deadlineMs: undefined`: the entity helper would read that as "use the entity variable".
 */
export function createLegalActSsrDeadline(
  params: { readonly env?: EnvSource; readonly isServer?: boolean; readonly now?: () => number } = {},
): EntityPageSsrDeadline | undefined {
  const deadlineMs = resolveLegalActSsrDeadlineMs(params.env)
  if (deadlineMs === undefined) return undefined
  return createEntityPageSsrDeadline({
    deadlineMs,
    ...(params.isServer !== undefined && { isServer: params.isServer }),
    ...(params.now !== undefined && { now: params.now }),
  })
}

/**
 * A late act read, logged and traced: its id only, never the request or the read's answer. In a production build the
 * logger writes nothing on the server, so one structured line also goes to the server's stderr, in the style of
 * `src/server/http-error-log.ts`: `{"event":"transparenta.legal.act_ssr_late","actId":"<id>"}`. Nothing is written
 * where there is no `process.stderr` (a browser), and a failed write never fails the render.
 */
export function warnLegalActPastDeadline(actId: string): void {
  logger.warn('Legal act read passed the SSR deadline', { actId })
  try {
    const stderr = typeof process === 'undefined' ? undefined : process.stderr
    if (typeof stderr?.write !== 'function') return
    stderr.write(`${JSON.stringify({ event: 'transparenta.legal.act_ssr_late', actId })}\n`)
  } catch {
    // A trace is never worth a failed render.
  }
}
