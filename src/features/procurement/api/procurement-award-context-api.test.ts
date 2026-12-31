import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mapContractAward } from '../lib/contract-award-model'
import { rawAward, RECORD_ID } from '../lib/contract-award.fixture'

const graphqlQuery = vi.hoisted(() => vi.fn())
vi.mock('@/lib/graphql/graphql-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/graphql/graphql-client')>()),
  graphqlQuery: (...args: unknown[]) => graphqlQuery(...args),
}))

const { fetchAwardPairs, fetchAwardYear, fetchCategoryPlace } = await import('./procurement-award-context-api')

const award = (record: NonNullable<Parameters<typeof rawAward>[0]>['record'] = {}) => mapContractAward(rawAward({ record }).award)
const variables = () => graphqlQuery.mock.calls[0]![1]
const row = (id: string, valueRon: string | null) => ({ id, date: '2024-03-08', title: id, valueRon })
const series = (points: Record<string, string>, answerability = 'answerable') => [
  { points: Object.entries(points).map(([bucket, value]) => ({ bucket, value })), meta: { answerability } },
]

/** What is read around one contract award: which population, and what an answer without figures means. */
describe('the reads around a contract award', () => {
  beforeEach(() => {
    graphqlQuery.mockReset()
  })

  it('reads the institution’s contracts of the award’s year, and a framework agreement among frameworks', async () => {
    graphqlQuery.mockResolvedValue({ marks: { total: '2', items: [row('a', '9000000'), row(RECORD_ID, '1250000.50')] }, offers: { total: 2, items: [] } })
    await expect(fetchAwardYear(award())).resolves.toMatchObject({ year: { year: 2024, total: 2, rank: 2 }, offers: null })
    expect(variables()).toMatchObject({ cui: '4364446', from: '2024-01-01', to: '2024-12-31', scope: { grain: 'contract', year: 2024, authorityCui: '4364446' }, size: 50 })
    expect(variables().scope).not.toHaveProperty('frameworkRole')
    graphqlQuery.mockClear()
    await fetchAwardYear(award({ valueKind: 'framework_ceiling', contractKind: 'framework_agreement' }))
    expect(variables().scope).toMatchObject({ frameworkRole: 'framework_ceiling' })
  })

  it('keeps an award under review out of the year’s ranking and drawing, and nothing of a year the analysis abstains on', async () => {
    graphqlQuery.mockResolvedValue({ marks: { total: '1', items: [row(RECORD_ID, '1250000.50')] }, offers: { total: 1, items: [] } })
    await expect(fetchAwardYear(award({ status: 'amount_review' }))).resolves.toMatchObject({ year: { total: 1, rank: null, marks: [] } })
    graphqlQuery.mockResolvedValue({ marks: { total: null, items: [] }, offers: { total: 0, items: [] } })
    await expect(fetchAwardYear(award())).resolves.toMatchObject({ year: null })
  })

  it('compares an award with every contract of its CPV class, or with the division where the code stops there', async () => {
    graphqlQuery.mockResolvedValue({
      records: { total: '120', items: [{ id: 'a', valueRon: '9999999999' }, { id: RECORD_ID, valueRon: '1' }] },
      names: [{ cpvCode: '45210000', labelRo: 'Lucrări de construcții de clădiri', labelEn: null }],
    })
    await expect(fetchCategoryPlace(award())).resolves.toEqual({ name: { ro: 'Lucrări de construcții de clădiri', en: null }, total: 120, rank: 2, wider: true })
    expect(variables()).toMatchObject({ scope: { cpvClass: '45210000', year: 2024 }, codes: ['45210000'] })
    // The same population as the institution's year: contracts and orders together, as the sentence says.
    expect(variables().scope).not.toHaveProperty('frameworkRole')
    graphqlQuery.mockClear()
    await fetchCategoryPlace(award({ cpvCode: '45000000-7' }))
    expect(variables()).toMatchObject({ scope: { cpvDivision: '45' }, codes: ['45000000'] })
    // The code itself stops there: the category compared is the award's own, not a wider one.
    await expect(fetchCategoryPlace(award({ cpvCode: '45000000-7' }))).resolves.toMatchObject({ wider: false })
    // Equal amounts share a place, as in the institution's own list.
    graphqlQuery.mockResolvedValue({ records: { total: '3', items: [{ id: 'a', valueRon: '900.00' }, { id: 'b', valueRon: '500.00' }, { id: RECORD_ID, valueRon: '500.00' }] }, names: [] })
    await expect(fetchCategoryPlace(award())).resolves.toMatchObject({ rank: 2 })
    graphqlQuery.mockResolvedValue({ records: { total: '80', items: [{ id: 'a', valueRon: '900.00' }] }, names: [] })
    await expect(fetchCategoryPlace(award())).resolves.toMatchObject({ rank: null })
    // The last listed amount is this award's too, though the page ended before it.
    const tied = award()
    graphqlQuery.mockResolvedValue({ records: { total: '80', items: [{ id: 'a', valueRon: '9999999999' }, { id: 'b', valueRon: String(tied.amountLei) }] }, names: [] })
    await expect(fetchCategoryPlace(tied)).resolves.toMatchObject({ rank: 2 })
    graphqlQuery.mockClear()
    await expect(fetchCategoryPlace(award({ amountLei: null }))).resolves.toBeNull()
    expect(graphqlQuery).not.toHaveBeenCalled()
  })

  it('asks only about winners whose page is shown, and counts the purchases that count', async () => {
    graphqlQuery.mockResolvedValue({
      all0: series({ '2024-01-01': '4' }),
      frameworks0: series({ '2024-01-01': '1' }),
      direct0: series({ '2023-01-01': '2' }),
      directLei0: series({ '2023-01-01': '900.5' }),
    })
    const winners = [
      { order: 1, displayKind: 'company', fiscalCode: '14837428', name: 'CONSTRUCT TEST SRL', disclosed: true },
      { order: 2, displayKind: 'company', fiscalCode: '14837429', name: 'ALT TEST SRL', disclosed: false },
    ]
    const [pair, ...rest] = await fetchAwardPairs(award({ winnerCount: 2, winners }))
    expect(rest).toHaveLength(0)
    expect(pair).toMatchObject({ code: '14837428', pair: { contracts: 3, frameworks: 1, direct: 2, directLei: 900.5 } })
    expect(JSON.stringify(variables())).not.toContain('14837429')
    expect(graphqlQuery.mock.calls[0]![0]).toContain('direct0: procurementSeries(scope: $direct0, bucket: year, measure: withValueCount)')
  })

  it('asks about two winners at a time, the next two once the first are answered, each firm with its own figures', async () => {
    const counts: Readonly<Record<string, string>> = { '14837428': '5', '14837429': '6', '14837430': '7', '14837431': '8' }
    const winners = Object.keys(counts).map((fiscalCode, index) => ({ order: index + 1, displayKind: 'company', fiscalCode, name: `FIRMA ${index} TEST SRL`, disclosed: true }))
    // Every series answers for the firm its own scope names.
    const answer = (scopes: Readonly<Record<string, { readonly supplierCui: string }>>) =>
      Object.fromEntries(
        [0, 1].flatMap((index) =>
          [['all', 'contracts'], ['frameworks', 'frameworks'], ['direct', 'direct'], ['directLei', 'direct']].map(([alias, scope]) => {
            const count = counts[scopes[`${scope}${index}`]!.supplierCui]!
            return [`${alias}${index}`, series(alias === 'frameworks' ? { '2024-01-01': '1' } : { '2024-01-01': count })]
          }),
        ),
      )
    let release: () => void = () => undefined
    const held = new Promise<void>((resolve) => (release = resolve))
    graphqlQuery.mockImplementation(async (_, scopes) => (await held, answer(scopes as Parameters<typeof answer>[0])))
    const read = fetchAwardPairs(award({ winnerCount: 4, winners }))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(graphqlQuery).toHaveBeenCalledTimes(1)
    release()
    const pairs = await read
    expect(graphqlQuery).toHaveBeenCalledTimes(2)
    expect(pairs.map(({ code, pair }) => [code, pair.contracts, pair.frameworks, pair.direct, pair.directLei])).toEqual([
      ['14837428', 4, 1, 5, 5],
      ['14837429', 5, 1, 6, 6],
      ['14837430', 6, 1, 7, 7],
      ['14837431', 7, 1, 8, 8],
    ])
  })

  it('leaves out a firm the API gives no figures for: unknown is never „nothing"', async () => {
    graphqlQuery.mockResolvedValue({ all0: series({}, 'abstained'), frameworks0: series({}), direct0: series({}), directLei0: series({}) })
    await expect(fetchAwardPairs(award())).resolves.toEqual([])
    graphqlQuery.mockClear()
    await expect(fetchAwardPairs(award({ buyer: { fiscalCode: '30111299', displayKind: 'person_masked', name: 'M*** I***' } }))).resolves.toEqual([])
    expect(graphqlQuery).not.toHaveBeenCalled()
  })
})
