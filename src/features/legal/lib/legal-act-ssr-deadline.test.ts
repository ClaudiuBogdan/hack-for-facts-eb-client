import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const log = vi.hoisted(() => ({ verbose: vi.fn(), debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }))
vi.mock('@/lib/logger', () => ({ createLogger: () => log, logger: log }))

import {
  createLegalActSsrDeadline,
  LEGAL_ACT_SSR_DEADLINE_DEFAULT_MS,
  LEGAL_ACT_SSR_DEADLINE_ENV_KEY,
  resolveLegalActSsrDeadlineMs,
  resolveLegalActSsrLimits,
  warnLegalActPastDeadline,
} from './legal-act-ssr-deadline'

const ENTITY = 'ENTITY_PAGE_SSR_DEADLINE_MS'

beforeEach(() => {
  log.warn.mockReset()
})

/**
 * The act page's own limit (9 Dec 2026): `LEGAL_ACT_SSR_DEADLINE_MS` when it holds a valid value, else 4000 ms. The
 * entity pages' `ENTITY_PAGE_SSR_DEADLINE_MS` is never read for acts. `0` turns the limit off; a value that is not a
 * plain number of milliseconds within the timer range is ignored, with a warning, for the 4000 ms default.
 */
describe('the act page SSR deadline', () => {
  it('is 4000 ms when the act variable is unset or blank', () => {
    expect(LEGAL_ACT_SSR_DEADLINE_ENV_KEY).toBe('LEGAL_ACT_SSR_DEADLINE_MS')
    expect(LEGAL_ACT_SSR_DEADLINE_DEFAULT_MS).toBe(4000)
    expect(resolveLegalActSsrDeadlineMs({})).toBe(4000)
    expect(resolveLegalActSsrDeadlineMs({ LEGAL_ACT_SSR_DEADLINE_MS: '  ' })).toBe(4000)
    expect(log.warn).not.toHaveBeenCalled()
  })

  it('never reads the entity pages’ variable: still 4000 ms when only it is set', () => {
    expect(resolveLegalActSsrDeadlineMs({ [ENTITY]: '1500' })).toBe(4000)
    expect(resolveLegalActSsrDeadlineMs({ LEGAL_ACT_SSR_DEADLINE_MS: '', [ENTITY]: '1500' })).toBe(4000)
    expect(resolveLegalActSsrDeadlineMs({ [ENTITY]: '0' })).toBe(4000)
  })

  it('reads the act variable when it is set', () => {
    expect(resolveLegalActSsrDeadlineMs({ LEGAL_ACT_SSR_DEADLINE_MS: '3500', [ENTITY]: '1500' })).toBe(3500)
    expect(resolveLegalActSsrDeadlineMs({ LEGAL_ACT_SSR_DEADLINE_MS: ' 2500 ' })).toBe(2500)
  })

  it('is off when the act variable is 0, whatever the entity variable says', () => {
    const env = { LEGAL_ACT_SSR_DEADLINE_MS: '0', [ENTITY]: '1500' }
    expect(resolveLegalActSsrDeadlineMs(env)).toBeUndefined()
    expect(createLegalActSsrDeadline({ env, isServer: true })).toBeUndefined()
    expect(log.warn).not.toHaveBeenCalled()
  })

  it('falls back to 4000 ms, with a warning naming the act variable, on a non-numeric or out-of-range value', () => {
    for (const value of ['abc', '2s', '-1', '1.5', '2147483648']) {
      log.warn.mockReset()
      expect(resolveLegalActSsrDeadlineMs({ LEGAL_ACT_SSR_DEADLINE_MS: value, [ENTITY]: '1500' }), value).toBe(4000)
      expect(log.warn, value).toHaveBeenCalledTimes(1)
      expect(log.warn.mock.calls[0]?.[1], value).toMatchObject({ variable: 'LEGAL_ACT_SSR_DEADLINE_MS', value })
    }
  })

  it('makes a deadline on the server only, with the resolved milliseconds', () => {
    const now = () => 1234
    expect(createLegalActSsrDeadline({ env: { LEGAL_ACT_SSR_DEADLINE_MS: '3500' }, isServer: true, now })).toEqual({ deadlineMs: 3500, startedAt: 1234, now })
    expect(createLegalActSsrDeadline({ env: { [ENTITY]: '1500' }, isServer: true, now })).toEqual({ deadlineMs: 4000, startedAt: 1234, now })
    expect(createLegalActSsrDeadline({ env: { LEGAL_ACT_SSR_DEADLINE_MS: '3500' }, isServer: false })).toBeUndefined()
  })
})

/**
 * The access signal's cutoff on a server render (client-seo-ssr, 9 Dec 2026): the same knob as the act's limit, so the
 * largest acts' 1.4–2.0 s signal is not cut at a second, shorter literal. It always has one: with the act limit off, the
 * default (the signal may never hold or fail the page).
 */
describe('the act page limits on a server render, resolved once', () => {
  const now = () => 1234

  it('gives the act and its access signal the act limit: the default when unset, the act variable when set', () => {
    expect(resolveLegalActSsrLimits({ env: {}, isServer: true, now })).toEqual({ deadline: { deadlineMs: 4000, startedAt: 1234, now }, accessCutoffMs: 4000 })
    expect(resolveLegalActSsrLimits({ env: { LEGAL_ACT_SSR_DEADLINE_MS: '3500' }, isServer: true, now })).toEqual({
      deadline: { deadlineMs: 3500, startedAt: 1234, now },
      accessCutoffMs: 3500,
    })
    expect(resolveLegalActSsrLimits({ env: { [ENTITY]: '1500' }, isServer: true, now }).accessCutoffMs).toBe(4000)
  })

  it('with the act limit off (0): no deadline for the act (the entity variable never stands in), the default for the signal', () => {
    expect(resolveLegalActSsrLimits({ env: { LEGAL_ACT_SSR_DEADLINE_MS: '0', [ENTITY]: '1500' }, isServer: true, now })).toEqual({
      deadline: undefined,
      accessCutoffMs: LEGAL_ACT_SSR_DEADLINE_DEFAULT_MS,
    })
  })

  it('warns exactly once for an invalid value, and both reads get the default', () => {
    expect(resolveLegalActSsrLimits({ env: { LEGAL_ACT_SSR_DEADLINE_MS: 'abc' }, isServer: true, now })).toEqual({
      deadline: { deadlineMs: 4000, startedAt: 1234, now },
      accessCutoffMs: 4000,
    })
    expect(log.warn).toHaveBeenCalledTimes(1)
  })
})

/**
 * A late act render leaves a trace on the server (review of 3e8eeb866): `createLogger` writes nothing in a production
 * build, so one structured line goes to stderr, as `src/server/http-error-log.ts` writes its 5xx line. The act id is
 * its only request-specific field.
 */
describe('the trace of a late act read', () => {
  const stderrDescriptor = Object.getOwnPropertyDescriptor(process, 'stderr')

  afterEach(() => {
    vi.restoreAllMocks()
    if (stderrDescriptor) Object.defineProperty(process, 'stderr', stderrDescriptor)
  })

  it('writes exactly one structured line to the server’s stderr, and still logs', () => {
    const write = vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
    warnLegalActPastDeadline('103524')
    expect(write).toHaveBeenCalledExactlyOnceWith('{"event":"transparenta.legal.act_ssr_late","actId":"103524"}\n')
    expect(log.warn).toHaveBeenCalledTimes(1)
    expect(log.warn.mock.calls[0]?.[1]).toEqual({ actId: '103524' })
  })

  it('writes nothing, and does not throw, without process.stderr (a browser)', () => {
    const write = vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
    Object.defineProperty(process, 'stderr', { value: undefined, configurable: true })
    expect(() => warnLegalActPastDeadline('103524')).not.toThrow()
    expect(write).not.toHaveBeenCalled()
    expect(log.warn).toHaveBeenCalledTimes(1)
  })

  it('never throws when the write fails', () => {
    vi.spyOn(process.stderr, 'write').mockImplementation(() => {
      throw new Error('EPIPE')
    })
    expect(() => warnLegalActPastDeadline('103524')).not.toThrow()
  })
})
