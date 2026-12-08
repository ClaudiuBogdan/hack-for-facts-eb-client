import { beforeEach, describe, expect, it, vi } from 'vitest'

const log = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }))
vi.mock('@/lib/logger', () => ({ createLogger: vi.fn(() => log) }))
vi.mock('@/config/env', () => ({ getApiBaseUrl: vi.fn(() => 'https://api.example.com') }))

import { configureBrowserApi } from '@/lib/api/request-credentials'
import { getSentryErrorContext } from '@/lib/sentry-error-context'
import { fetchWinnerContractAwards } from './procurement-contract-award-api'

/** A code with no published awards: the API answers 200 with NOT_FOUND on both winner fields. */
const CODE = '11054529'
const REQUEST = { code: CODE, year: null, sort: 'amountDesc', page: 1 } as const

const answer = (code: string) => ({
  ok: true,
  status: 200,
  statusText: 'OK',
  text: async () => JSON.stringify({ data: null, errors: ['summary', 'records'].map((field) => ({ message: 'not found', path: [field], extensions: { code } })) }),
})

/** Sentry noise (A-SENTRY): a winner's „none" is the read's own answer, not a fault to report. */
describe('fetchWinnerContractAwards and the error log', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    configureBrowserApi()
    vi.stubGlobal('fetch', fetchMock)
  })

  it('says „none" for NOT_FOUND and leaves only a breadcrumb', async () => {
    fetchMock.mockResolvedValue(answer('NOT_FOUND'))
    await expect(fetchWinnerContractAwards(REQUEST)).resolves.toEqual({ kind: 'missing' })
    expect(log.error).not.toHaveBeenCalled()
    expect(log.info).toHaveBeenCalledWith('GraphQL expected error', { label: 'ProcurementWinnerContractAwards' })
  })

  it('still reports any other error, tagged with the winner read', async () => {
    fetchMock.mockResolvedValue(answer('INTERNAL_SERVER_ERROR'))
    await expect(fetchWinnerContractAwards(REQUEST)).rejects.toThrow()
    expect(log.error).toHaveBeenCalledOnce()
    const [message, , error] = log.error.mock.calls[0]!
    expect(message).toBe('GraphQL errors')
    expect(getSentryErrorContext(error)).toEqual({ error_code: 'graphql_response_error', operation: 'ProcurementWinnerContractAwards', http_status: undefined })
  })
})
