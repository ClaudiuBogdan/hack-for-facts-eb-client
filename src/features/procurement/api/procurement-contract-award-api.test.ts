import { beforeEach, describe, expect, it, vi } from 'vitest'

const graphqlQuery = vi.hoisted(() => vi.fn())
vi.mock('@/lib/graphql/graphql-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/graphql/graphql-client')>()),
  graphqlQuery: (...args: unknown[]) => graphqlQuery(...args),
}))

const { GraphQLRequestError } = await import('@/lib/graphql/graphql-client')
const { CaReadSpentError, CaRecordsOffError, CaSnapshotMismatchError, CaTotalsOffError, fetchBuyerContractAwards, fetchBuyerContractAwardTotals, fetchContractAward, fetchWinnerContractAwards } = await import('./procurement-contract-award-api')
const { rawAward, rawAwards, rawTotals, rawWinnerAwards, RECORD_ID, WINNER_CODE } = await import('../lib/contract-award.fixture')

const refused = (code: string, reason?: string, message: string = code) =>
  new GraphQLRequestError(`GraphQL errors: ${message}`, { graphQLErrors: [{ message, path: ['award'], extensions: { code, ...(reason ? { reason } : {}) } }] })
const REPUBLISHED = 'contract-award data was republished during this request; repeat the request'


const REQUEST = { cui: '4364446', from: '2024-01-01', to: '2024-12-31', sort: 'amountDesc', page: 2 } as const

/** PROC-KB0Z step 1: a buyer's contract awards and one award, as the API answers them. */
describe('fetchBuyerContractAwards', () => {
  beforeEach(() => graphqlQuery.mockReset())

  it('asks for the counts and one page in one request, twenty a page', async () => {
    graphqlQuery.mockResolvedValueOnce(rawAwards())
    const read = await fetchBuyerContractAwards(REQUEST)
    expect(read.recordCount).toBe(3)
    expect(graphqlQuery).toHaveBeenCalledTimes(1)
    expect(graphqlQuery.mock.calls[0]?.[1]).toEqual({ buyerFiscalCode: '4364446', from: '2024-01-01', to: '2024-12-31', sort: 'amountDesc', page: 2, pageSize: 20 })
  })

  it('reads the pair again when its two halves stood on different snapshots, and fails on a second mismatch', async () => {
    const split = rawAwards({ records: { dataAsOf: '2026-11-25T02:00:00Z' } })
    graphqlQuery.mockResolvedValueOnce(split).mockResolvedValueOnce(rawAwards())
    await expect(fetchBuyerContractAwards(REQUEST)).resolves.toMatchObject({ dataAsOf: '2026-11-25T01:00:00Z' })
    expect(graphqlQuery).toHaveBeenCalledTimes(2)
    graphqlQuery.mockReset()
    graphqlQuery.mockResolvedValue(split)
    await expect(fetchBuyerContractAwards(REQUEST)).rejects.toBeInstanceOf(CaSnapshotMismatchError)
    expect(graphqlQuery).toHaveBeenCalledTimes(2)
  })

  it('reads again at once when the data was republished under the read, which is not the switch off', async () => {
    graphqlQuery.mockRejectedValueOnce(refused('SERVICE_UNAVAILABLE', undefined, REPUBLISHED)).mockResolvedValueOnce(rawAwards())
    await expect(fetchBuyerContractAwards(REQUEST)).resolves.toMatchObject({ recordCount: 3 })
    graphqlQuery.mockReset()
    graphqlQuery.mockRejectedValue(refused('SERVICE_UNAVAILABLE', undefined, REPUBLISHED))
    // Republished twice: the read is spent (no third read anywhere), and never said as the switch off.
    const failed = fetchBuyerContractAwards(REQUEST)
    await expect(failed).rejects.toBeInstanceOf(CaReadSpentError)
    await expect(failed).rejects.not.toBeInstanceOf(CaRecordsOffError)
    expect(graphqlQuery).toHaveBeenCalledTimes(2)
    graphqlQuery.mockReset()
    graphqlQuery.mockRejectedValueOnce(refused('SERVICE_UNAVAILABLE', undefined, REPUBLISHED)).mockResolvedValueOnce(rawAward())
    await expect(fetchContractAward(RECORD_ID)).resolves.toMatchObject({ kind: 'found' })
  })

  it('makes no third read: a failure after its own second read is spent, and the switch off still said as such', async () => {
    const timeout = new GraphQLRequestError('GraphQL request timed out', { timedOut: true })
    graphqlQuery.mockRejectedValueOnce(refused('SERVICE_UNAVAILABLE', undefined, REPUBLISHED)).mockRejectedValueOnce(timeout)
    await expect(fetchBuyerContractAwards(REQUEST)).rejects.toBeInstanceOf(CaReadSpentError)
    graphqlQuery.mockReset()
    graphqlQuery.mockResolvedValueOnce(rawAwards({ records: { dataAsOf: '2026-11-25T02:00:00Z' } })).mockRejectedValueOnce(timeout)
    await expect(fetchBuyerContractAwards(REQUEST)).rejects.toBeInstanceOf(CaReadSpentError)
    graphqlQuery.mockReset()
    graphqlQuery.mockResolvedValueOnce(rawAwards({ records: { dataAsOf: '2026-11-25T02:00:00Z' } })).mockRejectedValueOnce(refused('SERVICE_UNAVAILABLE'))
    await expect(fetchBuyerContractAwards(REQUEST)).rejects.toBeInstanceOf(CaRecordsOffError)
    expect(graphqlQuery).toHaveBeenCalledTimes(2)
    graphqlQuery.mockReset()
    graphqlQuery.mockRejectedValueOnce(refused('SERVICE_UNAVAILABLE', undefined, REPUBLISHED)).mockRejectedValueOnce(timeout)
    await expect(fetchContractAward(RECORD_ID)).rejects.toBeInstanceOf(CaReadSpentError)
  })

  it('says the switch off as such, and lets any other failure through', async () => {
    graphqlQuery.mockRejectedValueOnce(refused('SERVICE_UNAVAILABLE'))
    await expect(fetchBuyerContractAwards(REQUEST)).rejects.toBeInstanceOf(CaRecordsOffError)
    graphqlQuery.mockRejectedValueOnce(refused('INTERNAL_ERROR'))
    await expect(fetchBuyerContractAwards(REQUEST)).rejects.toBeInstanceOf(GraphQLRequestError)
  })
})

describe('fetchContractAward', () => {
  beforeEach(() => graphqlQuery.mockReset())

  it('names the day the award data is from, never the day of the API’s last write', async () => {
    graphqlQuery.mockResolvedValueOnce(rawAward())
    await expect(fetchContractAward(RECORD_ID)).resolves.toMatchObject({ kind: 'found', award: { awardsAsOf: '2026-11-20' } })
    expect((graphqlQuery.mock.calls[0]?.[0] as string).replace(/\s+/gu, ' ')).toContain('award: procurementContractAward(recordId: $recordId) { awardsAsOf ')
  })

  it('asks which winners are only partners of a joint win, and reads an answer without that field too', async () => {
    for (const [groupPartner, shown] of [[true, { kind: 'unidentified', partner: true }], [false, { kind: 'unidentified' }], [null, { kind: 'unidentified' }], [undefined, { kind: 'unidentified' }]] as const) {
      const winner = { order: 1, displayKind: 'unidentified', fiscalCode: null, name: null, disclosed: null, ...(groupPartner === undefined ? {} : { groupPartner }) }
      graphqlQuery.mockResolvedValueOnce(rawAward({ record: { winners: [winner] } }))
      const read = await fetchContractAward(RECORD_ID)
      expect(read.kind === 'found' && read.award.winners.map((entry) => entry.shown)).toEqual([shown])
    }
    expect(graphqlQuery.mock.calls[0]?.[0]).toMatch(/winners \{[^}]*\bgroupPartner\b/u)
  })

  it('reads an award, and says when the API resolved an earlier build’s id', async () => {
    graphqlQuery.mockResolvedValueOnce(rawAward())
    await expect(fetchContractAward(RECORD_ID)).resolves.toMatchObject({ kind: 'found', reanchored: false, award: { recordId: RECORD_ID } })
    graphqlQuery.mockResolvedValueOnce(rawAward({ reanchored: true }))
    const old = 'e_licitatie:ca:99:11'
    await expect(fetchContractAward(old)).resolves.toMatchObject({ kind: 'found', reanchored: true, award: { recordId: RECORD_ID } })
  })

  it('says an award gone or before the floor also when the data was republished under the first read', async () => {
    const republished = () => refused('SERVICE_UNAVAILABLE', undefined, REPUBLISHED)
    graphqlQuery.mockRejectedValueOnce(republished()).mockRejectedValueOnce(refused('NOT_FOUND', 'OUTSIDE_PUBLISHED_WINDOW'))
    await expect(fetchContractAward(RECORD_ID)).resolves.toMatchObject({ kind: 'outside' })
    for (const code of ['NOT_FOUND', 'INVALID_INPUT']) {
      graphqlQuery.mockRejectedValueOnce(republished()).mockRejectedValueOnce(refused(code))
      await expect(fetchContractAward(RECORD_ID)).resolves.toEqual({ kind: 'missing' })
    }
    // Beside another error it is a failed read: nobody knows yet that the award is gone.
    graphqlQuery.mockRejectedValueOnce(republished()).mockRejectedValueOnce(new GraphQLRequestError('GraphQL errors', { graphQLErrors: ['INTERNAL_SERVER_ERROR', 'NOT_FOUND'].map((code) => ({ message: code, path: ['award'], extensions: { code } })) }))
    await expect(fetchContractAward(RECORD_ID)).rejects.toBeInstanceOf(CaReadSpentError)
  })

  it('keeps an award before the floor, a missing one and the switch off apart', async () => {
    graphqlQuery.mockRejectedValueOnce(refused('NOT_FOUND', 'OUTSIDE_PUBLISHED_WINDOW'))
    await expect(fetchContractAward(RECORD_ID)).resolves.toEqual({ kind: 'outside', floor: null })
    // The floor the refusal names (procurement-da-api, `extensions.floor`); anything but a calendar day is none.
    for (const [floor, read] of [['2018-01-01', '2018-01-01'], ['2018', null], [20180101, null], ['2018-13-01', null], ['2018-02-30', null]] as const) {
      graphqlQuery.mockRejectedValueOnce(
        new GraphQLRequestError('GraphQL errors: outside', { graphQLErrors: [{ message: 'outside', path: ['award'], extensions: { code: 'NOT_FOUND', reason: 'OUTSIDE_PUBLISHED_WINDOW', floor } }] }),
      )
      await expect(fetchContractAward(RECORD_ID)).resolves.toEqual({ kind: 'outside', floor: read })
    }
    graphqlQuery.mockRejectedValueOnce(refused('NOT_FOUND'))
    await expect(fetchContractAward(RECORD_ID)).resolves.toEqual({ kind: 'missing' })
    graphqlQuery.mockRejectedValueOnce(refused('INVALID_INPUT'))
    await expect(fetchContractAward(RECORD_ID)).resolves.toEqual({ kind: 'missing' })
    graphqlQuery.mockRejectedValueOnce(refused('SERVICE_UNAVAILABLE'))
    await expect(fetchContractAward(RECORD_ID)).rejects.toBeInstanceOf(CaRecordsOffError)
  })

  it('asks once for the official names of the award’s category and of its untitled lots’, by the code without its check digit (PROC-008)', async () => {
    const lot = rawAward().award.lots[0]!
    const raw = rawAward({ record: { cpvCode: '66113000-5' }, lots: [{ ...lot, title: null, cpvCode: '43325000-7' }, { ...lot, lotOrder: 2, title: null, cpvCode: '66113000-5' }, { ...lot, lotOrder: 3, cpvCode: '45214200-2' }] })
    graphqlQuery.mockResolvedValueOnce(raw).mockResolvedValueOnce({ names: [{ cpvCode: '66113000', labelRo: 'Servicii de acordare de credit', labelEn: 'Credit granting services' }] })
    await expect(fetchContractAward(RECORD_ID)).resolves.toMatchObject({
      award: { cpvName: { ro: 'Servicii de acordare de credit', en: 'Credit granting services' }, lots: [{ cpvName: null }, { cpvName: { ro: 'Servicii de acordare de credit' } }, { cpvName: null }] },
    })
    expect(graphqlQuery).toHaveBeenCalledTimes(2)
    expect(graphqlQuery.mock.calls[1]?.[1]).toEqual({ codes: ['66113000', '43325000'] })
  })

  it('shows the award without its category’s name when the names cannot be read, and gives up with its reader', async () => {
    graphqlQuery.mockResolvedValueOnce(rawAward()).mockRejectedValueOnce(refused('INTERNAL_ERROR'))
    await expect(fetchContractAward(RECORD_ID)).resolves.toMatchObject({ kind: 'found', award: { cpvName: null } })
    const reader = new AbortController()
    graphqlQuery.mockResolvedValueOnce(rawAward()).mockImplementationOnce(() => {
      reader.abort()
      return Promise.reject(new DOMException('left', 'AbortError'))
    })
    await expect(fetchContractAward(RECORD_ID, reader.signal)).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('asks nothing for an id that is no award’s', async () => {
    await expect(fetchContractAward('123456')).resolves.toEqual({ kind: 'missing' })
    expect(graphqlQuery).not.toHaveBeenCalled()
  })
})

describe('fetchBuyerContractAwardTotals', () => {
  beforeEach(() => graphqlQuery.mockReset())
  const WINDOW = { cui: '4364446', from: '2025-01-01', to: '2025-12-31' }

  it('asks the money build for the buyer’s contract awards in the window, one figure per kind, and keeps them apart', async () => {
    graphqlQuery.mockResolvedValueOnce(rawTotals())
    const read = await fetchBuyerContractAwardTotals(WINDOW)
    expect(graphqlQuery.mock.calls[0]?.[1]).toEqual({
      requests: [
        {
          id: 'buyer-contract-awards',
          filters: { procurementKinds: ['contract_award'], buyerCode: '4364446', from: '2025-01-01', to: '2025-12-31' },
          valueKinds: ['awarded', 'modification_change', 'framework_ceiling'],
        },
      ],
    })
    // In the band's order, whatever order the API answered in; no figure sums another.
    expect(read.figures.map((figure) => [figure.valueKind, figure.sumLei, figure.label.ro])).toEqual([
      ['awarded', 12345678.9, 'Valoare atribuită'],
      ['modification_change', -350000, 'Modificări de preț'],
      ['framework_ceiling', 45000000, 'Plafoane ale acordurilor-cadru'],
    ])
    expect(read.explanation.ro).toBe('Include contractele atribuite din 2025; 3 fără dată sunt lăsate deoparte.')
  })

  it('leaves out a kind the answer lacks rather than say it as zero', async () => {
    graphqlQuery.mockResolvedValueOnce(rawTotals({ totals: [{ valueKind: 'awarded', sumLei: '100.00', recordCount: '1' }] }))
    await expect(fetchBuyerContractAwardTotals(WINDOW)).resolves.toMatchObject({ figures: [{ valueKind: 'awarded', sumLei: 100 }] })
  })

  it('says the money unavailable when totals are off, the field is null, or the answer is for no request of ours', async () => {
    graphqlQuery.mockRejectedValueOnce(refused('SERVICE_UNAVAILABLE', undefined, 'procurement totals v2 is not enabled on this server'))
    await expect(fetchBuyerContractAwardTotals(WINDOW)).rejects.toBeInstanceOf(CaTotalsOffError)
    graphqlQuery.mockResolvedValueOnce({ totals: null })
    await expect(fetchBuyerContractAwardTotals(WINDOW)).rejects.toBeInstanceOf(CaTotalsOffError)
    graphqlQuery.mockResolvedValueOnce(rawTotals({ id: 'other' }))
    await expect(fetchBuyerContractAwardTotals(WINDOW)).rejects.toBeInstanceOf(CaTotalsOffError)
    // Any other failure stays itself: not the switch.
    graphqlQuery.mockRejectedValueOnce(refused('INTERNAL_ERROR'))
    await expect(fetchBuyerContractAwardTotals(WINDOW)).rejects.not.toBeInstanceOf(CaTotalsOffError)
  })
})

describe('the totals read’s document', () => {
  beforeEach(() => graphqlQuery.mockReset())

  it('selects the figures, labels and explanation under one aliased root, and passes the read’s signal on', async () => {
    const { PROCUREMENT_CONTRACT_AWARD_TOTALS_QUERY } = await import('./graphql/procurement-contract-award-queries')
    graphqlQuery.mockResolvedValueOnce(rawTotals())
    const signal = new AbortController().signal
    await fetchBuyerContractAwardTotals({ cui: '4364446', from: '2025-01-01', to: '2025-12-31' }, signal)
    const [document, , options] = graphqlQuery.mock.calls[0] as [string, unknown, { readonly signal?: AbortSignal; readonly operationName?: string }]
    expect(document).toBe(PROCUREMENT_CONTRACT_AWARD_TOTALS_QUERY)
    const compact = document.replace(/\s+/gu, ' ')
    expect(compact).toContain('query ProcurementContractAwardTotals($requests: [ProcurementTotalRequestInput!]!)')
    expect(compact).toContain('totals: procurementTotals(requests: $requests)')
    expect(compact).toContain('totals { valueKind sumLei recordCount }')
    expect(compact).toContain('included { valueKinds { key labelRo labelEn } }')
    expect(compact).toContain('explanation { textRo textEn }')
    expect(options).toMatchObject({ operationName: 'ProcurementContractAwardTotals', signal })
  })
})

describe('fetchWinnerContractAwards', () => {
  beforeEach(() => graphqlQuery.mockReset())
  const ALL = { code: WINNER_CODE, year: null, sort: 'awardDayDesc', page: 1 } as const

  it('asks both winner fields in one request: every year published with no dates, one year with its own', async () => {
    graphqlQuery.mockResolvedValueOnce(rawWinnerAwards())
    const read = await fetchWinnerContractAwards(ALL)
    expect(graphqlQuery.mock.calls[0]?.[1]).toEqual({ winnerFiscalCode: WINNER_CODE, sort: 'awardDayDesc', page: 1, pageSize: 20 })
    expect(read).toMatchObject({ kind: 'found', awards: { recordCount: 2, winner: { disclosed: false, shown: { kind: 'company', name: 'CONSTRUCT TEST SRL' } } } })
    expect(read.kind === 'found' ? read.awards.rows.map((row) => row.buyer?.kind) : []).toEqual(['company', 'masked'])
    graphqlQuery.mockResolvedValueOnce(rawWinnerAwards())
    await fetchWinnerContractAwards({ ...ALL, year: 2024, sort: 'amountDesc', page: 3 })
    expect(graphqlQuery.mock.calls[1]?.[1]).toEqual({ winnerFiscalCode: WINNER_CODE, from: '2024-01-01', to: '2024-12-31', sort: 'amountDesc', page: 3, pageSize: 20 })
    const document = graphqlQuery.mock.calls[0]?.[0] as string
    expect(document.replace(/\s+/gu, ' ')).toContain('summary: procurementContractAwardWinnerSummary(winnerFiscalCode: $winnerFiscalCode, from: $from, to: $to) { dataAsOf awardsAsOf ')
    expect(document.replace(/\s+/gu, ' ')).toContain('records: procurementContractAwardsByWinner(winnerFiscalCode: $winnerFiscalCode, from: $from, to: $to, sort: $sort, page: $page, pageSize: $pageSize)')
  })

  it('says every refusal as one and the same „none", and asks nothing for a code the API does not take', async () => {
    graphqlQuery.mockRejectedValueOnce(refused('NOT_FOUND'))
    await expect(fetchWinnerContractAwards(ALL)).resolves.toEqual({ kind: 'missing' })
    graphqlQuery.mockRejectedValueOnce(refused('INVALID_INPUT'))
    await expect(fetchWinnerContractAwards(ALL)).resolves.toEqual({ kind: 'missing' })
    expect(graphqlQuery).toHaveBeenCalledTimes(2)
    for (const code of ['0123', '7', '12345678901', '1850101123456', 'RO123', '']) {
      await expect(fetchWinnerContractAwards({ ...ALL, code })).resolves.toEqual({ kind: 'missing' })
    }
    expect(graphqlQuery).toHaveBeenCalledTimes(2)
    graphqlQuery.mockRejectedValueOnce(refused('SERVICE_UNAVAILABLE'))
    await expect(fetchWinnerContractAwards(ALL)).rejects.toBeInstanceOf(CaRecordsOffError)
  })

  it('makes two reads at most: a republish then a mismatch fails the read, never a third request', async () => {
    const split = rawWinnerAwards({ records: { dataAsOf: '2026-11-25T02:00:00Z' } })
    graphqlQuery.mockRejectedValueOnce(refused('SERVICE_UNAVAILABLE', undefined, REPUBLISHED)).mockResolvedValueOnce(split).mockResolvedValue(rawWinnerAwards())
    await expect(fetchWinnerContractAwards(ALL)).rejects.toBeInstanceOf(CaSnapshotMismatchError)
    expect(graphqlQuery).toHaveBeenCalledTimes(2)
    graphqlQuery.mockReset()
    graphqlQuery.mockRejectedValueOnce(refused('SERVICE_UNAVAILABLE', undefined, REPUBLISHED)).mockResolvedValueOnce(rawAwards({ records: { dataAsOf: '2026-11-25T02:00:00Z' } })).mockResolvedValue(rawAwards())
    await expect(fetchBuyerContractAwards(REQUEST)).rejects.toBeInstanceOf(CaSnapshotMismatchError)
    expect(graphqlQuery).toHaveBeenCalledTimes(2)
  })

  it('reads the pair again on a snapshot mismatch, and says „none" when the second read refuses the code', async () => {
    const split = rawWinnerAwards({ records: { dataAsOf: '2026-11-25T02:00:00Z' } })
    graphqlQuery.mockResolvedValueOnce(split).mockResolvedValueOnce(rawWinnerAwards())
    await expect(fetchWinnerContractAwards(ALL)).resolves.toMatchObject({ kind: 'found' })
    graphqlQuery.mockReset()
    graphqlQuery.mockResolvedValueOnce(split).mockRejectedValueOnce(refused('NOT_FOUND'))
    // The gate moved between the reads: none, never the first read's half.
    await expect(fetchWinnerContractAwards(ALL)).resolves.toEqual({ kind: 'missing' })
    graphqlQuery.mockReset()
    graphqlQuery.mockResolvedValue(split)
    await expect(fetchWinnerContractAwards(ALL)).rejects.toBeInstanceOf(CaSnapshotMismatchError)
  })
})
