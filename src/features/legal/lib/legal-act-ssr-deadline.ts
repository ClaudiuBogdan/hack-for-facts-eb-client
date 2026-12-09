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

type LimitParams = { readonly env?: EnvSource; readonly isServer?: boolean; readonly now?: () => number }

export type LegalActSsrLimits = {
  /** The act read's deadline; `undefined` when the act limit is off (or off the server). */
  readonly deadline: EntityPageSsrDeadline | undefined
  /**
   * The access signal's cutoff (client-seo-ssr, 9 Dec 2026): the act's own limit, one knob for both reads, which start
   * together, so the render's worst case stays the act limit. Always set, the default when the act limit is off: the
   * signal may never hold or fail the page, and a signal that misses it closes the page to indexing.
   */
  readonly accessCutoffMs: number
}

/**
 * A server render's limits, from one reading of the act variable (an invalid value warns once per render). A limit
 * turned off is a `deadline` of `undefined`, never handed on as `deadlineMs: undefined`: the entity helper would read
 * that as "use the entity variable".
 */
export function resolveLegalActSsrLimits(params: LimitParams = {}): LegalActSsrLimits {
  const deadlineMs = resolveLegalActSsrDeadlineMs(params.env)
  return {
    deadline:
      deadlineMs === undefined
        ? undefined
        : createEntityPageSsrDeadline({
            deadlineMs,
            ...(params.isServer !== undefined && { isServer: params.isServer }),
            ...(params.now !== undefined && { now: params.now }),
          }),
    accessCutoffMs: deadlineMs ?? LEGAL_ACT_SSR_DEADLINE_DEFAULT_MS,
  }
}

/** The act read's deadline alone (see `resolveLegalActSsrLimits`). */
export function createLegalActSsrDeadline(params: LimitParams = {}): EntityPageSsrDeadline | undefined {
  return resolveLegalActSsrLimits(params).deadline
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
