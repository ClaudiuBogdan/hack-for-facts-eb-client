import { beforeEach, describe, expect, it, vi } from 'vitest'

const log = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }))
vi.mock('@/lib/logger', () => ({ createLogger: vi.fn(() => log) }))
vi.mock('@/config/env', () => ({ getApiBaseUrl: vi.fn(() => 'https://api.example.com') }))

import { configureBrowserApi } from '@/lib/api/request-credentials'
import { getSentryErrorContext } from '@/lib/sentry-error-context'
import { RECORD_ID } from '../lib/contract-award.fixture'
import { fetchContractAward } from './procurement-contract-award-api'

/** The API's 200 answer refusing the one award field. */
const answer = (extensions: Record<string, unknown>) => ({
  ok: true,
  status: 200,
  statusText: 'OK',
  text: async () => JSON.stringify({ data: null, errors: [{ message: 'refused', path: ['award'], extensions }] }),
})

/** Sentry noise (A-SENTRY): an award that is not there, or not published yet, is the read's own answer, not a fault. */
describe('fetchContractAward and the error log', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    configureBrowserApi()
    vi.stubGlobal('fetch', fetchMock)
  })

  it('says „missing" for NOT_FOUND and leaves only a breadcrumb', async () => {
    fetchMock.mockResolvedValue(answer({ code: 'NOT_FOUND' }))
    await expect(fetchContractAward(RECORD_ID)).resolves.toEqual({ kind: 'missing' })
    expect(log.error).not.toHaveBeenCalled()
    expect(log.info).toHaveBeenCalledWith('GraphQL expected error', { label: 'ProcurementContractAward' })
  })

  it('says „outside" for an award before the published window, with only a breadcrumb', async () => {
    fetchMock.mockResolvedValue(answer({ code: 'NOT_FOUND', reason: 'OUTSIDE_PUBLISHED_WINDOW', floor: '2018-01-01' }))
    await expect(fetchContractAward(RECORD_ID)).resolves.toEqual({ kind: 'outside', floor: '2018-01-01' })
    expect(log.error).not.toHaveBeenCalled()
  })

  it('still reports any other error, tagged with the award read', async () => {
    fetchMock.mockResolvedValue(answer({ code: 'INTERNAL_SERVER_ERROR' }))
    await expect(fetchContractAward(RECORD_ID)).rejects.toThrow()
    expect(log.error).toHaveBeenCalledOnce()
    const [message, , error] = log.error.mock.calls[0]!
    expect(message).toBe('GraphQL errors')
    expect(getSentryErrorContext(error)).toEqual({ error_code: 'graphql_response_error', operation: 'ProcurementContractAward', http_status: undefined })
  })
})
