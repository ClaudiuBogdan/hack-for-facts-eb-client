import { beforeEach, describe, expect, it, vi } from 'vitest'

const graphqlQuery = vi.fn()
vi.mock('@/lib/graphql/graphql-client', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/graphql/graphql-client')>()), graphqlQuery: (...args: unknown[]) => graphqlQuery(...args) }))
const { GraphQLRequestError } = await import('@/lib/graphql/graphql-client')

const { forgetProcurementCutoff, readCutoffOutcome, readProcurementCutoff, untilAborted } = await import('./procurement-cutoff')

const series = (points: Record<string, string>, buildId = '13', caAwardDayFrom?: string | null) => [
  { points: Object.entries(points).map(([bucket, value]) => ({ bucket, value })), meta: { buildId, ...(caAwardDayFrom === undefined ? {} : { caAwardDayFrom }) } },
]
const months = (year: number, count: string, through = 12) =>
  Object.fromEntries(Array.from({ length: through }, (_, index) => [`${year}-${String(index + 1).padStart(2, '0')}`, count]))

/** The national months: a full year, then the year after through `through` and a trickle past it. */
function national(latest: number, through: number, builds: readonly [string, string] = ['13', '13'], floor?: string | null) {
  return {
    nationalDirectMonths: series({ ...months(latest, '150000'), ...months(latest + 1, '150000', through), [`${latest + 1}-${String(through + 1).padStart(2, '0')}`]: '600' }, builds[0]),
    nationalAwardMonths: series({ ...months(latest, '3000'), ...months(latest + 1, '3000', through) }, builds[1], floor),
  }
}

beforeEach(() => {
  graphqlQuery.mockReset()
})

describe('readProcurementCutoff', () => {
  it('dates each population by its last full month, past the trickle after it', async () => {
    graphqlQuery.mockResolvedValue(national(1980, 5))
    expect(await readProcurementCutoff(1980, 0)).toEqual({ direct: '1981-05', contract: '1981-05', builds: { direct: '13', contract: '13' }, build: '13', contractFloor: null })
    expect(graphqlQuery.mock.calls[0]?.[2]).toMatchObject({ operationName: 'ProcurementCutoff' })
    // The build the months come from rides with them: a page pins its reads to it.
    expect(graphqlQuery.mock.calls[0]?.[0]).toContain('meta { buildId }')
  })

  it('reads the national months once for ten minutes, and forgets a failed read', async () => {
    graphqlQuery.mockResolvedValue(national(1990, 12))
    await readProcurementCutoff(1990, 0)
    await readProcurementCutoff(1990, 60_000)
    expect(graphqlQuery).toHaveBeenCalledTimes(1)
    await readProcurementCutoff(1990, 11 * 60_000)
    expect(graphqlQuery).toHaveBeenCalledTimes(2)
    graphqlQuery.mockRejectedValue(new Error('down'))
    await expect(readProcurementCutoff(1991, 0)).rejects.toThrow('down')
    graphqlQuery.mockResolvedValue(national(1991, 3))
    await expect(readProcurementCutoff(1991, 1)).resolves.toEqual({ direct: '1992-03', contract: '1992-03', builds: { direct: '13', contract: '13' }, build: '13', contractFloor: null })
  })

  it('reads the contract figures’ floor with their build, and reads once more without it from an API that does not know it', async () => {
    graphqlQuery.mockResolvedValue(national(1960, 6, ['13', '1320180101'], '2018-01-01'))
    await expect(readProcurementCutoff(1960, 0)).resolves.toMatchObject({ contractFloor: '2018-01-01' })
    // The outcome a page reads carries it too (a buyer's first year, owner 1 December 2026).
    await expect(readCutoffOutcome(1960)).resolves.toMatchObject({ contractFloor: '2018-01-01', failed: false })
    expect(graphqlQuery.mock.calls[0]?.[0]).toContain('meta { buildId caAwardDayFrom }')
    graphqlQuery.mockReset()
    graphqlQuery
      .mockRejectedValueOnce(new GraphQLRequestError('refused', { graphQLErrors: [{ message: 'Cannot query field "caAwardDayFrom" on type "ProcurementAnalysisMeta".' }] }))
      .mockResolvedValueOnce(national(1961, 6))
    await expect(readProcurementCutoff(1961, 0)).resolves.toMatchObject({ contract: '1962-06', contractFloor: null })
    expect(graphqlQuery).toHaveBeenCalledTimes(2)
    expect(graphqlQuery.mock.calls[1]?.[0]).not.toContain('caAwardDayFrom')
    // A resolver's error naming the field is a failure, not an old schema: never read again without it.
    graphqlQuery.mockReset()
    graphqlQuery.mockRejectedValueOnce(new GraphQLRequestError('failed', { graphQLErrors: [{ message: 'Failed to resolve caAwardDayFrom', extensions: { code: 'INTERNAL_SERVER_ERROR' } }] }))
    await expect(readProcurementCutoff(1963, 0)).rejects.toBeInstanceOf(GraphQLRequestError)
    expect(graphqlQuery).toHaveBeenCalledTimes(1)
    // Any other refusal fails the read, once.
    graphqlQuery.mockReset()
    graphqlQuery.mockRejectedValueOnce(new GraphQLRequestError('busy', { graphQLErrors: [{ message: 'busy', extensions: { code: 'SERVICE_UNAVAILABLE' } }] }))
    await expect(readProcurementCutoff(1962, 0)).rejects.toBeInstanceOf(GraphQLRequestError)
    expect(graphqlQuery).toHaveBeenCalledTimes(1)
  })

  it('keeps each population’s build — direct acquisitions release 1 publishes on its own clock — and reads again once forgotten', async () => {
    graphqlQuery.mockResolvedValue(national(1970, 6, ['1795000000000000', '13']))
    await expect(readProcurementCutoff(1970, 0)).resolves.toMatchObject({ builds: { direct: '1795000000000000', contract: '13' }, build: '1795000000000000|13' })
    graphqlQuery.mockResolvedValue(national(1971, 6, ['13', '13']))
    await readProcurementCutoff(1971, 0)
    forgetProcurementCutoff(1971)
    graphqlQuery.mockResolvedValue(national(1971, 6, ['14', '14']))
    await expect(readProcurementCutoff(1971, 1)).resolves.toMatchObject({ build: '14' })
  })

  it('answers a failed read as no cutoff, said', async () => {
    graphqlQuery.mockRejectedValue(new Error('down'))
    expect(await readCutoffOutcome(1995)).toEqual({ cutoff: { direct: null, contract: null }, build: null, contractFloor: null, failed: true })
  })
})

describe('untilAborted', () => {
  it('waits for a shared read, but not past the reader leaving', async () => {
    const controller = new AbortController()
    const waiting = untilAborted(new Promise(() => undefined), controller.signal)
    controller.abort(new Error('left'))
    await expect(waiting).rejects.toThrow('left')
    await expect(untilAborted(Promise.resolve(3), new AbortController().signal)).resolves.toBe(3)
  })
})
