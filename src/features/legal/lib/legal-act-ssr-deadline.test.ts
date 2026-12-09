import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const log = vi.hoisted(() => ({ verbose: vi.fn(), debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }))
vi.mock('@/lib/logger', () => ({ createLogger: () => log, logger: log }))

import { createLegalActSsrDeadline, LEGAL_ACT_SSR_DEADLINE_ENV_KEY, resolveLegalActSsrDeadlineMs, warnLegalActPastDeadline } from './legal-act-ssr-deadline'

const ENTITY = 'ENTITY_PAGE_SSR_DEADLINE_MS'

beforeEach(() => {
  log.warn.mockReset()
})

/**
 * The act page's own runtime switch (SEO owner, 8 Dec 2026): `LEGAL_ACT_SSR_DEADLINE_MS`, else the entity pages'
 * `ENTITY_PAGE_SSR_DEADLINE_MS`, else 2000 ms; parsed as the entity variable is (`0` disables; a value that is not a
 * plain number of milliseconds within the timer range disables, with a warning).
 */
describe('the act page SSR deadline', () => {
  it('reads the act variable when it is set, before the entity variable', () => {
    expect(LEGAL_ACT_SSR_DEADLINE_ENV_KEY).toBe('LEGAL_ACT_SSR_DEADLINE_MS')
    expect(resolveLegalActSsrDeadlineMs({ LEGAL_ACT_SSR_DEADLINE_MS: '3500', [ENTITY]: '1500' })).toBe(3500)
    expect(resolveLegalActSsrDeadlineMs({ LEGAL_ACT_SSR_DEADLINE_MS: ' 3500 ' })).toBe(3500)
  })

  it('falls back to the entity variable when only it is set', () => {
    expect(resolveLegalActSsrDeadlineMs({ [ENTITY]: '1500' })).toBe(1500)
    // A blank act variable is an unset one.
    expect(resolveLegalActSsrDeadlineMs({ LEGAL_ACT_SSR_DEADLINE_MS: '  ', [ENTITY]: '1500' })).toBe(1500)
    expect(resolveLegalActSsrDeadlineMs({ [ENTITY]: '0' })).toBeUndefined()
  })

  it('keeps the 2000 ms default when neither is set', () => {
    expect(resolveLegalActSsrDeadlineMs({})).toBe(2000)
  })

  it('is disabled by the act variable 0, even when the entity variable is set', () => {
    const env = { LEGAL_ACT_SSR_DEADLINE_MS: '0', [ENTITY]: '1500' }
    expect(resolveLegalActSsrDeadlineMs(env)).toBeUndefined()
    expect(createLegalActSsrDeadline({ env, isServer: true })).toBeUndefined()
    expect(log.warn).not.toHaveBeenCalled()
  })

  it('is disabled, with a warning naming the act variable, by a non-numeric or out-of-range value', () => {
    for (const value of ['abc', '2s', '-1', '1.5', '2147483648']) {
      log.warn.mockReset()
      expect(resolveLegalActSsrDeadlineMs({ LEGAL_ACT_SSR_DEADLINE_MS: value, [ENTITY]: '1500' }), value).toBeUndefined()
      expect(log.warn, value).toHaveBeenCalledTimes(1)
      expect(log.warn.mock.calls[0]?.[1], value).toMatchObject({ variable: 'LEGAL_ACT_SSR_DEADLINE_MS', value })
    }
  })

  it('makes a deadline on the server only, with the resolved milliseconds', () => {
    const now = () => 1234
    expect(createLegalActSsrDeadline({ env: { LEGAL_ACT_SSR_DEADLINE_MS: '3500' }, isServer: true, now })).toEqual({ deadlineMs: 3500, startedAt: 1234, now })
    expect(createLegalActSsrDeadline({ env: {}, isServer: true, now })).toEqual({ deadlineMs: 2000, startedAt: 1234, now })
    expect(createLegalActSsrDeadline({ env: { LEGAL_ACT_SSR_DEADLINE_MS: '3500' }, isServer: false })).toBeUndefined()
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
