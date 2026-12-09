import {
  createEntityPageSsrDeadline,
  MAX_ENTITY_PAGE_SSR_DEADLINE_MS,
  resolveEntityPageSsrDeadlineMs,
  type EntityPageSsrDeadline,
} from '@/features/entities/page-core/bootstrap/entity-page-ssr-deadline'
import { createLogger } from '@/lib/logger'

/**
 * How long a server render of `/legislation/acts/$actId` waits for the act
 * (docs/superpowers/specs/2026-12-08-legislation-act-ssr-deadline-design.md): the entity pages' deadline and helpers,
 * under the act page's own runtime switch (SEO owner, 8 December 2026).
 *
 * `LEGAL_ACT_SSR_DEADLINE_MS` is read first; unset or blank, the entity pages' `ENTITY_PAGE_SSR_DEADLINE_MS` decides,
 * and with neither set the default is 2000 ms. The act variable is parsed as the entity one is: `0` disables the
 * deadline, and a value that is not a plain number of milliseconds within Node's timer range disables it with a
 * warning. (The entity parser reads its own variable only, and its warning names that variable, so the act's is
 * parsed here by the same rules.)
 *
 * Loaded with the route's loader, never by the route tree.
 */
export const LEGAL_ACT_SSR_DEADLINE_ENV_KEY = 'LEGAL_ACT_SSR_DEADLINE_MS'

const logger = createLogger('legal-act-ssr-deadline')

type EnvSource = Readonly<Record<string, string | undefined>>

function readProcessEnv(): EnvSource {
  if (typeof process === 'undefined') return {}
  return process.env ?? {}
}

/** The deadline in milliseconds, or `undefined` for none (see the module's note). */
export function resolveLegalActSsrDeadlineMs(env: EnvSource = readProcessEnv()): number | undefined {
  const raw = env[LEGAL_ACT_SSR_DEADLINE_ENV_KEY]?.trim()
  if (raw === undefined || raw === '') return resolveEntityPageSsrDeadlineMs(env)

  const parsed = /^\d+$/u.test(raw) ? Number(raw) : Number.NaN
  if (Number.isNaN(parsed)) {
    logger.warn('Ignoring non-numeric SSR deadline; the deadline is disabled', { variable: LEGAL_ACT_SSR_DEADLINE_ENV_KEY, value: raw })
    return undefined
  }
  if (parsed === 0) return undefined
  if (parsed > MAX_ENTITY_PAGE_SSR_DEADLINE_MS) {
    logger.warn('SSR deadline exceeds the timer range; the deadline is disabled', {
      variable: LEGAL_ACT_SSR_DEADLINE_ENV_KEY,
      value: raw,
      maxMs: MAX_ENTITY_PAGE_SSR_DEADLINE_MS,
    })
    return undefined
  }
  return parsed
}

/**
 * The act page's deadline, on the server only. A disabled deadline is `undefined` here, never handed on as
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
