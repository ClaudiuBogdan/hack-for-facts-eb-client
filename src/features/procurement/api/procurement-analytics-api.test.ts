// The records list against the answer: the same scope, the same build, one row per counted record.
import { beforeEach, describe, expect, it, vi } from 'vitest'
// The pages and links under test as they are once shown again (PROC-001); hidden, `src/routes/procurement/-legacy-pages-hidden.test.ts` covers them.
vi.mock('@/features/procurement/lib/legacy-pages', () => ({ LEGACY_RECORD_PAGES_HIDDEN: false }))
import { GraphQLRequestError } from '@/lib/graphql/graphql-client'
import { newestKey } from '@/lib/disclosure-key'
import { queryOf } from '../lib/analytics-model'
import { whileServed } from '../lib/analytics-served.fixture'
import { DisclosureMismatchError, resetDaReleaseForTests } from './procurement-da-release-status'
import { DA_SUPPLIER_NAME_RENDER_MARGIN_MS, DA_SUPPLIER_NAME_TTL_MS, resetDaSupplierNamesForTests } from './da-supplier-name-cache'
import { SSR_BUDGET_MS } from './procurement-analytics-ssr'
import { withDaNameScope } from '@/lib/ssr/da-name-scope'
import { isStaleBuild, planAnswer, planRecords, readConcentration, readCaSupplierNames, readFigures, readNames, readRanking, readRecords, scopeOf, type AnalyticsCutoff } from './procurement-analytics-api'
/** The publication with D6 off, as the release's status names it. */
const OFF = 'off:-:nod6:-'

const graphql = vi.hoisted(() => ({ query: vi.fn() }))
// The switches: direct purchases' supplier figures readable unless a test says otherwise.
const supplierReads = vi.hoisted(() => ({ figures: true }))
// The publication the API reads now: what a fresh check sees.
const release = vi.hoisted(() => ({ version: 'v1' as string | null, fresh: 0 }))
vi.mock('./procurement-da-release-status', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./procurement-da-release-status')>()),
  daSupplierReads: () => Promise.resolve({ figures: supplierReads.figures, places: false, known: true }),
  disclosureVersion: (options?: { readonly fresh?: boolean }) => {
    if (options?.fresh) release.fresh += 1
    return Promise.resolve(release.version)
  },
}))
vi.mock('@/lib/graphql/graphql-client', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/graphql/graphql-client')>()), graphqlQuery: graphql.query }))

const CUTOFF: AnalyticsCutoff = { direct: '2026-05', contract: '2026-05', builds: { direct: '13', contract: '13' }, build: '13', disclosure: 'off:-:nod6:-' }
const PERIOD = { from: '2025-01', to: '2025-12' }

const party = (cui: string | null, name: string) => ({ cui, name, displayName: name })

beforeEach(() => {
  resetDaReleaseForTests()
  resetDaSupplierNamesForTests()
  release.version = 'v1'
  release.fresh = 0
  graphql.query.mockReset()
  graphql.query.mockResolvedValue({ l: { total: '0', items: [], meta: { answerability: 'served', disclosureKey: 'off' } } })
})

describe('scopeOf', () => {
  it('names the frameworks population explicitly: the API counts purchases by default', () => {
    expect(scopeOf(queryOf({ tip: 'acorduri' }), PERIOD)).toMatchObject({ grain: 'contract', recordKind: 'framework_agreement', frameworkRole: 'framework_ceiling' })
    // The awards keep the API's own purchases population; direct purchases have no role.
    expect(scopeOf(queryOf({ tip: 'contracte' }), PERIOD)).not.toHaveProperty('frameworkRole')
    expect(scopeOf(queryOf({ tip: 'directe' }), PERIOD)).toEqual({ grain: 'direct_acquisition', ...PERIOD })
  })

  it('sends no place field the API refuses: no firm’s place anywhere (PROC-002), no buyer place on the contract grain (PROC-003)', () => {
    const direct = scopeOf(queryOf({ tip: 'directe', judet: 'SB', regiune_firma: 'Bucuresti-Ilfov' }), PERIOD)
    expect(direct).toMatchObject({ buyerCounty: 'SB' })
    expect(direct).not.toHaveProperty('supplierRegion')
    const contract = scopeOf(queryOf({ tip: 'contracte', judet: 'SB', regiune_firma: 'Bucuresti-Ilfov', localitate_firma: '179141' }), PERIOD)
    for (const field of ['buyerCounty', 'buyerRegion', 'buyerSiruta', 'supplierRegion', 'supplierCounty', 'supplierSiruta']) expect(contract).not.toHaveProperty(field)
    // Once the API serves them again, both places go together.
    whileServed(['loc', 'loc_firma'], () => {
      expect(scopeOf(queryOf({ tip: 'contracte', localitate: '179132', localitate_firma: '179141' }), PERIOD)).toMatchObject({ buyerSiruta: '179132', supplierSiruta: '179141' })
    })
  })
})

describe('builds per population', () => {
  // Direct acquisitions release 1 publishes direct purchases on their own clock: each population pins its own build.
  const split: AnalyticsCutoff = { direct: '2026-05', contract: '2026-05', builds: { direct: '1795000000000000', contract: '13' }, build: '1795000000000000|13', disclosure: 'on:t1:d6:p1' }

  it('a direct-purchase list is kept under the direct build and the disclosure publication, a contract list under the contract build', () => {
    expect(planRecords(queryOf({ tip: 'directe', perioada: '2025' }), split, 'value_desc', 1).key).toContain('1795000000000000|on:t1:d6:p1')
    expect(planRecords(queryOf({ tip: 'contracte', perioada: '2025' }), split, 'value_desc', 1).key).toContain('13')
  })

  it('a new supplier-privacy publication keeps direct-purchase answers apart, though the build did not move', () => {
    const next = { ...split, disclosure: 'on:t1:d6:p2' }
    expect(planRecords(queryOf({ tip: 'directe', perioada: '2025' }), next, 'value_desc', 1).key).not.toEqual(planRecords(queryOf({ tip: 'directe', perioada: '2025' }), split, 'value_desc', 1).key)
  })
})

describe('planRecords', () => {
  it('lists the figures’ own scope on the figures’ build', () => {
    const query = queryOf({ tip: 'directe', localitate_firma: '143450', judet: 'CJ', perioada: '2025' })
    const records = planRecords(query, CUTOFF, 'value_desc', 1)
    const figures = planAnswer(query, CUTOFF, { topN: 25, years: false }).figures
    expect(records.enabled).toBe(true)
    // Key: [..., 'records', build, scope, sort, page]; the figures' key carries the same build and scope.
    expect(records.key.slice(3, 5)).toEqual([figures.key[3], figures.key[4]])
    expect(records.key.slice(-2)).toEqual(['value_desc', 1])
  })

  it('keys every page and order apart, so a page change reads a new page', () => {
    const query = queryOf({ tip: 'contracte', judet_firma: 'SB' })
    const keys = [planRecords(query, CUTOFF, 'date_desc', 1).key, planRecords(query, CUTOFF, 'date_desc', 2).key, planRecords(query, CUTOFF, 'value_desc', 1).key]
    expect(new Set(keys.map((key) => JSON.stringify(key))).size).toBe(3)
  })

  it('reads one row per counted record, with the API’s total and no regrouping', async () => {
    graphql.query.mockResolvedValue({
      l: {
        total: '5',
        meta: { answerability: 'served', disclosureKey: 'off' },
        items: [
          { id: '1', date: '2025-03-02', title: null, displayTitle: { text: 'Lucrări de drumuri' }, authority: party('4270740', 'Primăria Sibiu'), supplier: party('111', 'A SRL'), valueRon: '1000.50' },
          // The consortium's second member: the same award, its value attributed once.
          { id: '2', date: '2025-03-02', title: null, displayTitle: { text: 'Lucrări de drumuri' }, authority: party('4270740', 'Primăria Sibiu'), supplier: party('222', 'B SRL'), valueRon: null },
          { id: '3', date: null, title: null, displayTitle: null, authority: party('4270740', 'Primăria Sibiu'), supplier: party(null, 'Ion Pop'), valueRon: null },
          // A blank title is no title: the display title stands in, and a blank one of those is none.
          { id: '4', date: null, title: '  ', displayTitle: { text: 'Servicii de pază' }, authority: party('4270740', 'Primăria Sibiu'), supplier: party('333', 'C SRL'), valueRon: null },
          { id: '5', date: null, title: '', displayTitle: { text: ' ' }, authority: party('4270740', 'Primăria Sibiu'), supplier: party('444', 'D SRL'), valueRon: null },
        ],
      },
    })
    const query = queryOf({ tip: 'contracte', judet_firma: 'SB', judet: 'SB', perioada: '2025' })
    const page = await planRecords(query, CUTOFF, 'date_desc', 2).read(new AbortController().signal)
    expect(page.total).toBe(5)
    expect(page.abstained).toBe(false)
    expect(page.rows.map((row) => [row.id, row.title, row.supplier.name, row.value])).toEqual([
      ['1', 'Lucrări de drumuri', 'A SRL', 1000.5],
      ['2', 'Lucrări de drumuri', 'B SRL', null],
      ['3', null, 'Ion Pop', null],
      ['4', 'Servicii de pază', 'C SRL', null],
      ['5', null, 'D SRL', null],
    ])
    // No `detailsAvailable` (an older API): a contract award is not linked, and not said to be pending.
    expect(page.rows[0]!.href).toBeNull()
    expect(page.rows[0]!.detailsPending).toBeUndefined()
    const [document, variables] = graphql.query.mock.calls[0]!
    // Only a contract award's list asks for it.
    expect(document).toContain('valueRon detailsAvailable }')
    expect(document).toContain('procurementRecords(scope: $s, build: $build, sort: $sort, page: $page, pageSize: $pageSize)')
    // Every argument a variable, so two pages or two orders are two reads to the test store too (TEST-001).
    expect(variables).toEqual({ s: scopeOf(query, { from: '2025-01', to: '2025-12' }), build: '13', sort: 'date_desc', page: 2, pageSize: 25 })
  })

  it('links a contract award to its page when the API has its details, and says when it does not yet', async () => {
    graphql.query.mockResolvedValue({
      l: {
        total: '2',
        meta: { answerability: 'served', disclosureKey: 'off' },
        items: [
          { id: 'elicitatie_api_pub:ca:100655743:108089363', date: '2025-03-02', title: 'Lucrări de drumuri', displayTitle: null, authority: party('4270740', 'Primăria Sibiu'), supplier: { cui: null, name: null, displayName: null }, valueRon: '1000.50', detailsAvailable: true },
          { id: 'elicitatie_api_pub:ca:100555540:106463924', date: '2025-04-01', title: null, displayTitle: null, authority: { cui: null, name: null, displayName: null }, supplier: { cui: null, name: null, displayName: null }, valueRon: '20', detailsAvailable: false },
        ],
      },
    })
    const page = await planRecords(queryOf({ tip: 'contracte', perioada: '2025' }), CUTOFF, 'date_desc', 1).read(new AbortController().signal)
    expect(page.rows.map((row) => [row.href, row.detailsPending ?? false, row.value])).toEqual([
      // As the router writes the award page's address: the id's colons as they are.
      ['/procurement/contract-awards/elicitatie_api_pub:ca:100655743:108089363', false, 1000.5],
      [null, true, 20],
    ])
  })

  it('reads the list as before when the API does not know the field yet, linking nothing', async () => {
    const refused = new GraphQLRequestError('refused', { graphQLErrors: [{ message: 'Cannot query field "detailsAvailable" on type "ProcurementAnalysisRecord".' }] })
    graphql.query.mockRejectedValueOnce(refused).mockResolvedValueOnce({
      l: { total: '1', meta: { answerability: 'served', disclosureKey: 'off' }, items: [{ id: 'elicitatie_api_pub:ca:1:2', date: null, title: 'Lucrări', displayTitle: null, authority: party('1', 'A'), supplier: party('2', 'B'), valueRon: '5' }] },
    })
    const page = await planRecords(queryOf({ tip: 'contracte', perioada: '2025' }), CUTOFF, 'date_desc', 1).read(new AbortController().signal)
    expect(graphql.query).toHaveBeenCalledTimes(2)
    expect(graphql.query.mock.calls[1]![0]).not.toContain('detailsAvailable')
    expect(page.rows.map((row) => [row.title, row.href, row.detailsPending])).toEqual([['Lucrări', null, undefined]])
  })

  it('fails on a resolver error naming the field: only an unknown field reads again without it', async () => {
    graphql.query.mockRejectedValueOnce(new GraphQLRequestError('failed', { graphQLErrors: [{ message: 'Failed to resolve detailsAvailable', extensions: { code: 'INTERNAL_SERVER_ERROR' } }] }))
    await expect(planRecords(queryOf({ tip: 'contracte', perioada: '2025' }), CUTOFF, 'date_desc', 1).read(new AbortController().signal)).rejects.toBeInstanceOf(GraphQLRequestError)
    expect(graphql.query).toHaveBeenCalledTimes(1)
  })

  it('fails as before on any other refusal', async () => {
    graphql.query.mockRejectedValueOnce(new GraphQLRequestError('refused', { graphQLErrors: [{ message: 'busy', extensions: { code: 'SERVICE_UNAVAILABLE' } }] }))
    await expect(planRecords(queryOf({ tip: 'contracte', perioada: '2025' }), CUTOFF, 'date_desc', 1).read(new AbortController().signal)).rejects.toBeInstanceOf(GraphQLRequestError)
    expect(graphql.query).toHaveBeenCalledTimes(1)
  })

  it('treats a null detailsAvailable as unknown: not linked, not pending', async () => {
    graphql.query.mockResolvedValue({
      l: { total: '1', meta: { answerability: 'served', disclosureKey: 'off' }, items: [{ id: 'x', date: null, title: 'Lucrări', displayTitle: null, authority: party('1', 'A'), supplier: party('2', 'B'), valueRon: '5', detailsAvailable: null }] },
    })
    const page = await planRecords(queryOf({ tip: 'contracte', perioada: '2025' }), CUTOFF, 'date_desc', 1).read(new AbortController().signal)
    expect([page.rows[0]!.href, page.rows[0]!.detailsPending]).toEqual([null, undefined])
  })

  it('links no framework to an award page', async () => {
    graphql.query.mockResolvedValue({
      l: { total: '1', meta: { answerability: 'served', disclosureKey: 'off' }, items: [{ id: '9', date: null, title: 'Acord-cadru', displayTitle: null, authority: party('1', 'A'), supplier: party('2', 'B'), valueRon: null, detailsAvailable: true }] },
    })
    const page = await planRecords(queryOf({ tip: 'acorduri', perioada: '2025' }), CUTOFF, 'date_desc', 1).read(new AbortController().signal)
    // As before: its legacy page while shown (this file shows them; PROC-001 hides them on the site).
    expect(page.rows[0]!.href).toBe('/procurement/contracts/9')
    expect(page.rows[0]!.detailsPending).toBeUndefined()
    expect(graphql.query.mock.calls[0]![0]).not.toContain('detailsAvailable')
  })

  it('says when the figures abstain instead of listing nothing', async () => {
    graphql.query.mockResolvedValue({ l: { total: null, items: [], meta: { answerability: 'abstained', disclosureKey: 'off' } } })
    const page = await planRecords(queryOf({ tip: 'directe' }), CUTOFF, 'date_desc', 1).read(new AbortController().signal)
    expect(page).toEqual({ total: null, abstained: true, rows: [] })
  })
})

describe('a value order the spend gate refuses (DA-008)', () => {
  const scope = { grain: 'contract' as const, recordKind: 'contract_award' as const, from: '2025-06', to: '2026-05' }
  const refusal = (field: string) =>
    new GraphQLRequestError('GraphQL errors', { graphQLErrors: [{ message: 'a value order is unavailable: the spend gate withholds this grain’s money', path: ['l'], extensions: { code: 'INVALID_INPUT', field } }] })

  it('reads the page again newest first, and says the value order was withheld', async () => {
    graphql.query.mockRejectedValueOnce(refusal('sort')).mockResolvedValueOnce({ l: { total: '3', items: [], meta: { answerability: 'degraded' } } })
    const records = await readRecords(scope, '16', 'value_desc', 2, new AbortController().signal)
    expect(records).toMatchObject({ total: 3, valueOrderWithheld: true })
    const variables = graphql.query.mock.calls.map(([, vars]) => vars as Record<string, unknown>)
    expect(variables).toHaveLength(2)
    expect(variables[0]).toMatchObject({ sort: 'value_desc', page: 2 })
    expect(variables[1]).toMatchObject({ sort: 'date_desc', page: 2 })
  })

  it('does not fall back on any other refusal, nor from the date order', async () => {
    graphql.query.mockRejectedValueOnce(refusal('scope'))
    await expect(readRecords(scope, '16', 'value_desc', 1, new AbortController().signal)).rejects.toBeInstanceOf(GraphQLRequestError)
    graphql.query.mockRejectedValueOnce(refusal('sort'))
    await expect(readRecords(scope, '16', 'date_desc', 1, new AbortController().signal)).rejects.toBeInstanceOf(GraphQLRequestError)
    expect(graphql.query).toHaveBeenCalledTimes(2)
  })

  it('the figures carry the spend gate’s verdict on the awarded money', async () => {
    const block = (answerability: string) => ({ recordCount: '37412', withValueCount: '33362', valueAwardedSum: null, avgValueAwarded: null, meta: null, moneyVerdicts: [{ measure: 'valueEstimatedSum', answerability: 'abstained' }, { measure: 'valueAwardedSum', answerability }] })
    graphql.query.mockResolvedValueOnce({ now: { blocks: [block('abstained')] } })
    expect((await readFigures(scope, null, '16', new AbortController().signal)).now?.awardedWithheld).toBe(true)
    graphql.query.mockResolvedValueOnce({ now: { blocks: [block('degraded')] } })
    expect((await readFigures(scope, null, '16', new AbortController().signal)).now?.awardedWithheld).toBe(false)
    // No verdict served: unknown, not served.
    graphql.query.mockResolvedValueOnce({ now: { blocks: [{ ...block('served'), moneyVerdicts: null }] } })
    expect((await readFigures(scope, null, '16', new AbortController().signal)).now?.awardedWithheld).toBeUndefined()
    graphql.query.mockResolvedValueOnce({ now: { blocks: [{ ...block('served'), moneyVerdicts: [{ measure: 'valueEstimatedSum', answerability: 'served' }] }] } })
    expect((await readFigures(scope, null, '16', new AbortController().signal)).now?.awardedWithheld).toBeUndefined()
    expect(graphql.query.mock.calls[0]?.[0]).toContain('moneyVerdicts { measure answerability }')
  })

  it('a list the API orders by value says nothing withheld', async () => {
    const records = await readRecords(scope, '16', 'value_desc', 1, new AbortController().signal)
    expect(records.valueOrderWithheld).toBeUndefined()
  })
})

describe('the build pin', () => {
  it('pins the figures to the cutoff’s build', async () => {
    graphql.query.mockResolvedValue({ now: { blocks: [{ recordCount: '1', withValueCount: '1', valueAwardedSum: '1', avgValueAwarded: '1', meta: { answerability: 'served', provisional: false, caveats: [], undatedInScope: null, disclosureKey: 'off' } }] } })
    await readFigures({ grain: 'direct_acquisition' }, null, '13', new AbortController().signal, OFF)
    const [document, variables] = graphql.query.mock.calls[0]!
    expect(document).toContain('procurementStats(scope: $now, build: $build)')
    expect(variables).toEqual({ now: { grain: 'direct_acquisition' }, build: '13' })
  })

  it('tells a refused pin from any other refusal', () => {
    const refusal = (extensions: Record<string, unknown>) => new GraphQLRequestError('refused', { graphQLErrors: [{ message: 'refused', extensions }] })
    expect(isStaleBuild(refusal({ code: 'INVALID_INPUT', field: 'build' }))).toBe(true)
    expect(isStaleBuild(refusal({ code: 'INVALID_INPUT', field: 'grain' }))).toBe(false)
    expect(isStaleBuild(new Error('network'))).toBe(false)
  })
})

describe('D6 on direct purchases, whatever the release flag', () => {
  const party = (cui: string | null, name: string | null, displayKind: string | null) => ({ cui, name, displayName: null, displayKind })
  const record = (supplier: ReturnType<typeof party>) => ({ id: 'r1', date: '2025-06-02', title: null, displayTitle: null, cpvLabel: 'Aranjamente florale', authority: party('361684', 'BNR', 'authority'), supplier, valueRon: '100.00' })

  it('a record’s supplier is named only when the API serves it as a company', async () => {
    graphql.query.mockResolvedValueOnce({
      l: { total: '3', items: [record(party('14837428', 'FLORARIA IRIS', 'company')), record(party('9446547', 'POPESCU ION', null)), record(party(null, null, 'natural_person'))], meta: { answerability: 'answered', disclosureKey: 'off' } },
    })
    const records = await readRecords({ grain: 'direct_acquisition', from: '2025-01', to: '2025-12' }, '13', 'value_desc', 1, new AbortController().signal, OFF)
    expect(records.rows.map((row) => row.supplier)).toEqual([
      { cui: '14837428', name: 'FLORARIA IRIS' },
      { cui: null, name: null, withheld: true },
      { cui: null, name: null, withheld: true },
    ])
    // A withheld title: the category names the record.
    expect(records.rows[0]?.title).toBe('Aranjamente florale')
  })

  it('a contract record’s supplier is not D6’s', async () => {
    graphql.query.mockResolvedValueOnce({ l: { total: '1', items: [record(party('9446547', 'POPESCU ION', null))], meta: { answerability: 'answered' } } })
    const records = await readRecords({ grain: 'contract', from: '2025-01', to: '2025-12' }, '13', 'value_desc', 1, new AbortController().signal)
    expect(records.rows[0]?.supplier).toEqual({ cui: '9446547', name: 'POPESCU ION', displayKind: null })
  })

  it('a supplier the address names is named by its own latest record as the API serves it, never by the registry (owner, 1 December 2026)', async () => {
    const latest = (supplier: Record<string, unknown> | null) => ({ items: supplier ? [{ supplier }] : [], meta: { disclosureKey: 'off' } })
    graphql.query.mockResolvedValueOnce({
      // Each answer names the D6 state it was served under (API doc 10); 'v1' plans D6 off.
      // A company by the name its own record serves.
      da0: latest({ cui: '14837428', name: 'SERVED NAME SRL', displayKind: 'company' }),
      da1: latest({ cui: null, displayKind: 'natural_person' }),
      da2: latest(null),
      // Another code's record, or one with no kind, says nothing about this one.
      da3: latest({ cui: '4305858', displayKind: 'company' }),
    })
    const names = await readNames([], [], new AbortController().signal, ['14837428', '9446547', '1234', '4305857'], 'v1')
    expect([...names.daSuppliers.entries()]).toEqual([['14837428', 'SERVED NAME SRL']])
    expect(release.fresh).toBe(1)
    // Kept apart from the registry's names: a buyer of the same CUI never names the supplier.
    expect(names.orgs.size).toBe(0)
    const [query, variables] = graphql.query.mock.calls[graphql.query.mock.calls.length - 1] as [string, Record<string, unknown>]
    expect(query).not.toContain('organizationLabels(cuis: $cuis) @include(if: true)')
    expect(variables).toMatchObject({ withOrgs: false, da0: '14837428', da1: '9446547', da2: '1234', da3: '4305857' })
    // Its latest record's kind, and the name it serves for a masked person (step 2) — a supplier breakdown over a supplier scope is refused by the API.
    expect(query).toContain('procurementRecords(scope: { grain: direct_acquisition, supplierCui: $da0 }, sort: date_desc, page: 1, pageSize: 1) { items { supplier { cui name displayKind } }')
    expect(query).not.toContain('procurementDirectAcquisitions')
    expect(query).not.toContain('procurementContractAwardWinnerSummary')
  })

  it('a contract supplier the address names is named by its winner summary as served, only for its own code', async () => {
    const summary = (winner: Record<string, unknown> | null, disclosureKey = 'off') => ({ disclosureKey, winner })
    graphql.query.mockResolvedValueOnce({
      ca0: summary({ displayKind: 'company', fiscalCode: '14837428', name: 'SERVED SRL', disclosed: true }),
      // A company seen only in awards (outside the DA gate) is served with its registry name: named, as its winner page names it.
      ca1: summary({ displayKind: 'company', fiscalCode: '4305857', name: 'AWARDS ONLY SRL', disclosed: false }),
      ca2: summary({ displayKind: 'company', fiscalCode: '4305858', name: 'ANOTHER CODE SRL', disclosed: true }),
      ca3: summary({ displayKind: 'person_masked', fiscalCode: '30111222', name: 'Ion P*** PFA', disclosed: true }, '2026-11-19T03:10:00.123456Z'),
    })
    // Codes the by-winner reads refuse are never asked: they would fail the read.
    const names = await readCaSupplierNames(['RO123', '0012', '14837428', '4305857', '4305859', '30111222'], 'v1', new AbortController().signal)
    expect([...names.entries()]).toEqual([
      ['14837428', 'SERVED SRL'],
      ['4305857', 'AWARDS ONLY SRL'],
    ])
    const [query, variables] = graphql.query.mock.calls[graphql.query.mock.calls.length - 1] as [string, Record<string, unknown>]
    expect(query).toContain('ca0: procurementContractAwardWinnerSummary(winnerFiscalCode: $ca0) { disclosureKey winner { displayKind fiscalCode name disclosed } }')
    expect(variables).toEqual({ ca0: '14837428', ca1: '4305857', ca2: '4305859', ca3: '30111222' })
    expect(release.fresh).toBe(1)
  })

  it('a contract summary under another publication names no one, and never moves the D6 key watch', async () => {
    const before = newestKey()
    graphql.query.mockResolvedValueOnce({ ca0: { disclosureKey: '2099-01-01T00:00:00.000000Z', winner: { displayKind: 'company', fiscalCode: '14837428', name: 'SERVED SRL', disclosed: true } } })
    expect((await readCaSupplierNames(['14837428'], 'v1', new AbortController().signal)).size).toBe(0)
    expect(newestKey()).toBe(before)
  })

  it('a masked contract winner keeps its served masked name whatever its gate; a person-coded one is never asked', async () => {
    graphql.query.mockResolvedValueOnce({
      ca0: { disclosureKey: 'off', winner: { displayKind: 'person_masked', fiscalCode: '30111222', name: 'Ion P*** PFA', disclosed: false } },
      ca1: { disclosureKey: 'off', winner: { displayKind: 'person_masked', fiscalCode: '30111223', name: 'Ana P*** PFA', disclosed: true } },
    })
    const names = await readCaSupplierNames(['30111222', '30111223', '1850101123456'], 'v1', new AbortController().signal)
    expect([...names.entries()]).toEqual([
      ['30111222', 'Ion P*** PFA'],
      ['30111223', 'Ana P*** PFA'],
    ])
    const [, variables] = graphql.query.mock.calls[graphql.query.mock.calls.length - 1] as [string, Record<string, unknown>]
    expect(Object.values(variables)).not.toContain('1850101123456')
  })

  it('a contract supplier with no published award, or a publish in between, costs that name alone', async () => {
    graphql.query.mockRejectedValueOnce(new Error('NOT_FOUND'))
    expect((await readCaSupplierNames(['47387800'], 'v1', new AbortController().signal)).size).toBe(0)
    // A publish while the read is in flight.
    graphql.query.mockImplementationOnce(async () => {
      release.version = 'v2'
      return { ca0: { disclosureKey: 'off', winner: { displayKind: 'company', fiscalCode: '14837428', name: 'SERVED SRL', disclosed: true } } }
    })
    expect((await readCaSupplierNames(['14837428'], 'v1', new AbortController().signal)).size).toBe(0)
  })

  it('step 2: a masked person the address names keeps the API\'s masked name, one shown by its code alone keeps nothing more, an unknown kind nothing', async () => {
    const latest = (supplier: Record<string, unknown>) => ({ items: [{ supplier }], meta: { disclosureKey: 'off' } })
    graphql.query.mockResolvedValueOnce({
      da0: latest({ cui: '30111222', name: 'Ion P*** PFA', displayKind: 'person_masked' }),
      da1: latest({ cui: '30111223', name: 'SHOULD NOT SHOW', displayKind: 'code_only' }),
      da2: latest({ cui: '30111224', name: 'SHOULD NOT SHOW', displayKind: 'mystery' }),
    })
    const names = await readNames([], [], new AbortController().signal, ['30111222', '30111223', '30111224'], 'v1')
    expect([...names.daSuppliers.entries()]).toEqual([
      ['30111222', 'Ion P*** PFA'],
      ['30111223', ''],
    ])
  })
})

describe('D6: a direct-purchase supplier\'s name is kept only under the publication it was read in', () => {
  const supplier = { cui: '14837428', displayKind: 'company' }
  const served = (disclosureKey?: string) => ({ items: [{ supplier }], ...(disclosureKey === undefined ? {} : { meta: { disclosureKey } }) })
  const answer = { da0: served('off') }

  it('drops a name whose answer was served under another publication than planned, even when the fresh status agrees', async () => {
    const planned = 'on:t1:d6:2026-11-18T03:10:00.123456Z'
    release.version = planned
    graphql.query.mockResolvedValueOnce({ da0: served('2026-11-18T03:10:00.123456Z') })
    expect([...(await readNames([], [], new AbortController().signal, ['14837428'], planned)).daSuppliers.keys()]).toEqual(['14837428'])
    graphql.query.mockResolvedValueOnce({ da0: served() })
    expect((await readNames([], [], new AbortController().signal, ['14837428'], planned)).daSuppliers.size).toBe(0)
    // Served under a newer publication: dropped (and that publication is now the newest seen).
    graphql.query.mockResolvedValueOnce({ da0: served('2026-11-19T03:10:00.123456Z') })
    expect((await readNames([], [], new AbortController().signal, ['14837428'], planned)).daSuppliers.size).toBe(0)
  })

  it('keeps the names when the publication is still the planned one', async () => {
    graphql.query.mockResolvedValueOnce(answer)
    expect([...(await readNames([], [], new AbortController().signal, ['14837428'], 'v1')).daSuppliers.keys()]).toEqual(['14837428'])
  })

  it('drops the names when a publish came between the plan and the answer', async () => {
    graphql.query.mockResolvedValueOnce(answer)
    release.version = 'v2'
    const names = await readNames([], [], new AbortController().signal, ['14837428'], 'v1')
    expect(names.daSuppliers.size).toBe(0)
  })

  it('drops them when the publication cannot be read afresh', async () => {
    graphql.query.mockResolvedValueOnce(answer)
    release.version = null
    expect((await readNames([], [], new AbortController().signal, ['14837428'], 'v1')).daSuppliers.size).toBe(0)
  })

  it('asks none under an unknown publication', async () => {
    graphql.query.mockResolvedValueOnce({})
    await readNames(['4267117'], [], new AbortController().signal, ['14837428'], null)
    const [, variables] = graphql.query.mock.calls[graphql.query.mock.calls.length - 1] as [string, Record<string, unknown>]
    expect(variables).not.toHaveProperty('da0')
    // With nothing else to name, nothing is read at all.
    graphql.query.mockClear()
    expect((await readNames([], [], new AbortController().signal, ['14837428'], null)).daSuppliers.size).toBe(0)
    expect(graphql.query).not.toHaveBeenCalled()
  })
})

describe('a server render keeps the supplier names it read, a few minutes, under the planned publication (owner via root, 5 Dec 2026)', () => {
  const signal = new AbortController().signal
  const latest = (supplier: Record<string, unknown> | null, disclosureKey = 'off') => ({ items: supplier ? [{ supplier }] : [], meta: { disclosureKey } })
  const company = (cui: string, name: string, disclosureKey?: string) => latest({ cui, name, displayKind: 'company' }, disclosureKey)
  /** The codes each read asked of the API, in order: `da0`, `da1`, … */
  const askedCodes = () =>
    graphql.query.mock.calls.map(([, variables]) => Object.entries(variables as Record<string, unknown>).filter(([key]) => /^da\d+$/u.test(key)).map(([, code]) => code))
  // A server render: no `window` (reset after each test).
  beforeEach(() => {
    vi.stubGlobal('window', undefined)
  })

  it('reads a supplier once, then names it from memory and asks the API nothing; the fresh check runs each time', async () => {
    graphql.query.mockResolvedValueOnce({ da0: company('14837428', 'SERVED NAME SRL') })
    expect([...(await readNames([], [], signal, ['14837428'], 'v1')).daSuppliers.entries()]).toEqual([['14837428', 'SERVED NAME SRL']])
    expect([...(await readNames([], [], signal, ['14837428'], 'v1')).daSuppliers.entries()]).toEqual([['14837428', 'SERVED NAME SRL']])
    expect(graphql.query).toHaveBeenCalledTimes(1)
    expect(release.fresh).toBe(2)
  })

  it('asks only the suppliers it does not hold, and gives every value back as served, in the asked order', async () => {
    graphql.query.mockResolvedValueOnce({
      da0: latest({ cui: '30111222', name: 'Ion P*** PFA', displayKind: 'person_masked' }),
      da1: latest({ cui: '30111223', name: 'SHOULD NOT SHOW', displayKind: 'code_only' }),
      // Served under the plan with no name: kept as no name, so not asked again either.
      da2: latest(null),
    })
    const first = await readNames([], [], signal, ['30111222', '30111223', '1234'], 'v1')
    graphql.query.mockResolvedValueOnce({ da0: company('14837428', 'SERVED NAME SRL') })
    const second = await readNames([], [], signal, ['14837428', '30111222', '30111223', '1234'], 'v1')
    expect(askedCodes()).toEqual([['30111222', '30111223', '1234'], ['14837428']])
    expect([...first.daSuppliers.entries()]).toEqual([
      ['30111222', 'Ion P*** PFA'],
      ['30111223', ''],
    ])
    expect([...second.daSuppliers.entries()]).toEqual([
      ['14837428', 'SERVED NAME SRL'],
      ['30111222', 'Ion P*** PFA'],
      ['30111223', ''],
    ])
  })

  it('still reads the institutions and categories it is asked for, with the held suppliers left out of the query', async () => {
    graphql.query.mockResolvedValueOnce({ da0: company('14837428', 'SERVED NAME SRL') })
    await readNames([], [], signal, ['14837428'], 'v1')
    graphql.query.mockResolvedValueOnce({ labels: [{ cui: '4267117', canonicalName: 'PRIMĂRIA', status: 'named' }] })
    const names = await readNames(['4267117'], [], signal, ['14837428'], 'v1')
    expect(askedCodes()).toEqual([['14837428'], []])
    expect(names.orgs.get('4267117')).toBe('PRIMĂRIA')
    expect(names.daSuppliers.get('14837428')).toBe('SERVED NAME SRL')
  })

  it('keeps each publication apart: another key reads again', async () => {
    const planned = 'on:t1:d6:2026-11-18T03:10:00.123456Z'
    graphql.query.mockResolvedValueOnce({ da0: company('14837428', 'SERVED NAME SRL') })
    await readNames([], [], signal, ['14837428'], 'v1')
    release.version = planned
    graphql.query.mockResolvedValueOnce({ da0: company('14837428', 'SERVED UNDER D6 SRL', '2026-11-18T03:10:00.123456Z') })
    expect((await readNames([], [], signal, ['14837428'], planned)).daSuppliers.get('14837428')).toBe('SERVED UNDER D6 SRL')
    expect(askedCodes()).toEqual([['14837428'], ['14837428']])
  })

  it('gives a kept name only while a render’s margin is left on its five minutes, and reads it again after', async () => {
    // The margin covers at least the render's read budget, so the document is finished inside the five minutes.
    expect(DA_SUPPLIER_NAME_RENDER_MARGIN_MS).toBeGreaterThanOrEqual(SSR_BUDGET_MS)
    const now = vi.spyOn(performance, 'now').mockReturnValue(1_000_000)
    try {
      graphql.query.mockResolvedValue({ da0: company('14837428', 'SERVED NAME SRL') })
      await readNames([], [], signal, ['14837428'], 'v1')
      now.mockReturnValue(1_000_000 + DA_SUPPLIER_NAME_TTL_MS - DA_SUPPLIER_NAME_RENDER_MARGIN_MS - 1)
      expect((await readNames([], [], signal, ['14837428'], 'v1')).daSuppliers.get('14837428')).toBe('SERVED NAME SRL')
      expect(graphql.query).toHaveBeenCalledTimes(1)
      // Exactly the margin left: read again, never given from memory.
      now.mockReturnValue(1_000_000 + DA_SUPPLIER_NAME_TTL_MS - DA_SUPPLIER_NAME_RENDER_MARGIN_MS)
      await readNames([], [], signal, ['14837428'], 'v1')
      expect(graphql.query).toHaveBeenCalledTimes(2)
    } finally {
      now.mockRestore()
    }
  })

  it('never gives a name from memory past its window, though it was inside it when the read began', async () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(1_000_000)
    try {
      graphql.query.mockResolvedValueOnce({ da0: company('14837428', 'SERVED NAME SRL') })
      await readNames([], [], signal, ['14837428'], 'v1')
      // Looked up 1 ms before its margin began; the fresh check returns inside the margin.
      now.mockReturnValueOnce(1_000_000 + DA_SUPPLIER_NAME_TTL_MS - DA_SUPPLIER_NAME_RENDER_MARGIN_MS - 1).mockReturnValue(1_000_000 + DA_SUPPLIER_NAME_TTL_MS - DA_SUPPLIER_NAME_RENDER_MARGIN_MS)
      expect((await readNames([], [], signal, ['14837428'], 'v1')).daSuppliers.size).toBe(0)
      expect(graphql.query).toHaveBeenCalledTimes(1)
    } finally {
      now.mockRestore()
    }
  })

  it('gives a name it held when the read began, though a fill since pushed it out of a full cache', async () => {
    // The entry leaves the cache while this render reads another supplier, as a full cache's eviction would take it.
    graphql.query.mockResolvedValueOnce({ da0: company('14837428', 'SERVED NAME SRL') })
    await readNames([], [], signal, ['14837428'], 'v1')
    graphql.query.mockImplementationOnce(async () => {
      resetDaSupplierNamesForTests()
      return { da0: company('4305857', 'OTHER SRL') }
    })
    const names = await readNames([], [], signal, ['14837428', '4305857'], 'v1')
    expect([...names.daSuppliers.entries()]).toEqual([
      ['14837428', 'SERVED NAME SRL'],
      ['4305857', 'OTHER SRL'],
    ])
  })

  it('marks a render that names a supplier from memory, as a read name marks it, so no cache keeps it (§24.5)', async () => {
    graphql.query.mockResolvedValueOnce({ da0: company('14837428', 'SERVED NAME SRL'), da1: latest({ cui: '30111223', displayKind: 'code_only' }), da2: latest(null) })
    await readNames([], [], signal, ['14837428', '30111223', '1234'], 'v1')
    for (const codes of [['14837428'], ['30111223']]) {
      const warm = await withDaNameScope(async () => {
        await readNames([], [], signal, codes, 'v1')
        return new Response('page', { headers: { 'Cache-Control': 'public, max-age=600', 'CDN-Cache-Control': 'max-age=600' } })
      })
      expect(warm.headers.get('cache-control')).toContain('no-store')
      expect(warm.headers.get('cdn-cache-control')).toBe('no-store')
    }
    // A supplier kept as no name names no one: the render keeps its own headers.
    const unnamed = await withDaNameScope(async () => {
      await readNames([], [], signal, ['1234'], 'v1')
      return new Response('page', { headers: { 'Cache-Control': 'public, max-age=600' } })
    })
    expect(unnamed.headers.get('cache-control')).toBe('public, max-age=600')
    expect(graphql.query).toHaveBeenCalledTimes(1)
  })

  it('reads nothing once the render is past its budget, not even from memory', async () => {
    graphql.query.mockResolvedValueOnce({ da0: company('14837428', 'SERVED NAME SRL') })
    await readNames([], [], signal, ['14837428'], 'v1')
    const late = new AbortController()
    late.abort()
    await expect(readNames([], [], late.signal, ['14837428'], 'v1')).rejects.toThrow()
    expect(release.fresh).toBe(1)
  })

  it('names no one from memory once a publish came after the plan', async () => {
    graphql.query.mockResolvedValueOnce({ da0: company('14837428', 'SERVED NAME SRL') })
    await readNames([], [], signal, ['14837428'], 'v1')
    release.version = 'v2'
    expect((await readNames([], [], signal, ['14837428'], 'v1')).daSuppliers.size).toBe(0)
  })

  it('keeps nothing a render did not show: an answer under another publication, no answer, or a publish in between', async () => {
    graphql.query.mockResolvedValueOnce({ da0: company('14837428', 'SERVED NAME SRL', '2026-11-19T03:10:00.123456Z') })
    expect((await readNames([], [], signal, ['14837428'], 'v1')).daSuppliers.size).toBe(0)
    graphql.query.mockResolvedValueOnce({})
    expect((await readNames([], [], signal, ['14837428'], 'v1')).daSuppliers.size).toBe(0)
    graphql.query.mockImplementationOnce(async () => {
      release.version = 'v2'
      return { da0: company('14837428', 'SERVED NAME SRL') }
    })
    expect((await readNames([], [], signal, ['14837428'], 'v1')).daSuppliers.size).toBe(0)
    release.version = 'v1'
    graphql.query.mockResolvedValueOnce({ da0: company('14837428', 'SERVED NAME SRL') })
    expect((await readNames([], [], signal, ['14837428'], 'v1')).daSuppliers.get('14837428')).toBe('SERVED NAME SRL')
    expect(askedCodes()).toEqual([['14837428'], ['14837428'], ['14837428'], ['14837428']])
  })

  it('keeps nothing in the browser: each read asks again', async () => {
    vi.unstubAllGlobals()
    graphql.query.mockResolvedValue({ da0: company('14837428', 'SERVED NAME SRL') })
    await readNames([], [], signal, ['14837428'], 'v1')
    await readNames([], [], signal, ['14837428'], 'v1')
    expect(askedCodes()).toEqual([['14837428'], ['14837428']])
  })
})

describe('D6 enforced while the release is off', () => {
  it('a direct-purchase supplier ranking is said unavailable, and no concentration is read — nothing asked of the API', async () => {
    supplierReads.figures = false
    graphql.query.mockClear()
    try {
      const scope = { grain: 'direct_acquisition', from: '2025-01', to: '2025-12' }
      await expect(readRanking(scope, 'supplier', 25, 'value', null, new AbortController().signal)).resolves.toMatchObject({ unavailable: true, buckets: [] })
      await expect(readConcentration(scope, 'value', null, new AbortController().signal)).resolves.toMatchObject({ unavailable: true, firms: null })
      expect(graphql.query).not.toHaveBeenCalled()
    } finally {
      supplierReads.figures = true
    }
  })
})

describe('D6: an unclassified supplier never enters the kept ranking', () => {
  it('its CUI is replaced before the ranking is cached; a company’s and the group’s stand', async () => {
    graphql.query.mockResolvedValueOnce({
      r: [
        {
          rankedBy: 'value',
          valueWithheldAssociationSum: null,
          buckets: [
            { key: '14837428', kind: 'top', displayKind: 'company', recordCount: '3', withValueCount: '3', valueSum: '300', shareOfScope: '0.3' },
            { key: '1234567890123', kind: 'top', displayKind: null, recordCount: '2', withValueCount: '2', valueSum: '200', shareOfScope: '0.2' },
            { key: 'natural_person', kind: 'top', displayKind: 'natural_person', recordCount: '9', withValueCount: '9', valueSum: '900', shareOfScope: '0.5' },
          ],
          meta: { disclosureKey: 'p1' },
        },
      ],
    })
    const ranking = await readRanking({ grain: 'direct_acquisition', from: '2025-01', to: '2025-12' }, 'supplier', 25, 'value', null, new AbortController().signal, 'on:t1:d6:p1')
    expect(ranking.buckets.map((bucket) => bucket.key)).toEqual(['14837428', 'unnamed-1', 'natural_person'])
    expect(JSON.stringify(ranking)).not.toContain('1234567890123')
  })
})

describe('contract-award supplier buckets (owner, 28 November 2026)', () => {
  const contract = { grain: 'contract', recordKind: 'contract_award', from: '2025-01', to: '2025-12' }
  const answer = (buckets: readonly Record<string, unknown>[], valueWithheldAssociationSum: string | null) => ({
    r: [{ rankedBy: 'value', valueWithheldAssociationSum, buckets: buckets.map((bucket) => ({ kind: 'top', recordCount: '1', withValueCount: '1', valueSum: '100', shareOfScope: '0.1', displayName: null, ...bucket })), meta: { disclosureKey: 'k' } }],
  })

  it('keeps a firm’s bucket and the reserved groups, and replaces an unclassified supplier’s code before the ranking is kept', async () => {
    graphql.query.mockResolvedValueOnce(
      answer(
        [
          { key: '14837428', displayKind: 'company', displayName: 'CONSTRUCT SRL' },
          { key: 'withheld', displayKind: 'withheld' },
          { key: 'joint', displayKind: 'joint' },
          { key: '1234567890123', displayKind: null, displayName: 'SHOULD NOT SHOW' },
        ],
        null,
      ),
    )
    const ranking = await readRanking(contract, 'supplier', 25, 'value', null, new AbortController().signal, 'on:t1:d6:k')
    expect(ranking.buckets.map((bucket) => bucket.key)).toEqual(['14837428', 'withheld', 'joint', 'unnamed-3'])
    expect(JSON.stringify(ranking)).not.toMatch(/1234567890123|SHOULD NOT SHOW/u)
  })

  it('holds a ranking that names a firm to the publication the page read under, as direct purchases; an empty or groups-only one to none', async () => {
    const firm = answer([{ key: '14837428', displayKind: 'company', displayName: 'CONSTRUCT SRL' }], null)
    graphql.query.mockResolvedValueOnce(firm)
    await expect(readRanking(contract, 'supplier', 25, 'value', null, new AbortController().signal, 'on:t1:d6:2026-11-18T03:10:00.123456Z')).rejects.toThrow()
    graphql.query.mockResolvedValueOnce(answer([{ key: 'withheld', displayKind: 'withheld' }], null))
    await expect(readRanking(contract, 'supplier', 25, 'value', null, new AbortController().signal, null)).resolves.toMatchObject({ buckets: [{ key: 'withheld' }] })
  })

  it('keeps a contract supplier ranking under the publication as well as the build; another dimension under the build alone', () => {
    const query = (dupa: Record<string, unknown>) => ({ ...queryOf({ tip: 'contracte' }), dupa }) as never
    const key = (dupa: Record<string, unknown>, disclosure: string) => planAnswer(query(dupa), { ...CUTOFF, disclosure }, { topN: 25, years: false }).ranking.key
    expect(key({ axis: 'furnizor', level: 'cui' }, 'on:t1:d6:p1')).not.toEqual(key({ axis: 'furnizor', level: 'cui' }, 'on:t1:d6:p2'))
    expect(key({ axis: 'cumparator', level: 'cui' }, 'on:t1:d6:p1')).toEqual(key({ axis: 'cumparator', level: 'cui' }, 'on:t1:d6:p2'))
  })

  it('says the joint awards’ money once: with a `joint` group, no separate consortium sum', async () => {
    graphql.query.mockResolvedValueOnce(answer([{ key: 'joint', displayKind: 'joint' }], '500'))
    expect((await readRanking(contract, 'supplier', 25, 'value', null, new AbortController().signal)).withheld).toBeNull()
    graphql.query.mockResolvedValueOnce(answer([{ key: '14837428', displayKind: 'company' }], '500'))
    expect((await readRanking(contract, 'supplier', 25, 'value', null, new AbortController().signal, 'on:t1:d6:k')).withheld).toBe(500)
  })
})

describe('D6: a name-bearing direct-purchase answer is kept only under the state it was served under', () => {
  const scope = { grain: 'direct_acquisition', from: '2025-01', to: '2025-12' }
  const ranking = (disclosureKey: string) => ({ r: [{ rankedBy: 'value', valueWithheldAssociationSum: null, buckets: [], meta: { disclosureKey } }] })

  it('matches by the supplier-privacy publication, as the same instant at full precision', async () => {
    graphql.query.mockResolvedValueOnce(ranking('2026-11-18T03:10:00.123456Z'))
    await expect(readRanking(scope, 'supplier', 25, 'value', null, new AbortController().signal, 'on:t1:d6:2026-11-18T03:10:00.123456Z')).resolves.toMatchObject({ buckets: [] })
    graphql.query.mockResolvedValueOnce(ranking('2026-11-18 03:10:00.123456+00:00'))
    await expect(readRanking(scope, 'supplier', 25, 'value', null, new AbortController().signal, 'on:t1:d6:2026-11-18T03:10:00.123456Z')).resolves.toMatchObject({ buckets: [] })
  })

  it('refuses two publications within the same millisecond', async () => {
    graphql.query.mockResolvedValueOnce(ranking('2026-11-18T03:10:00.123456Z'))
    await expect(readRanking(scope, 'supplier', 25, 'value', null, new AbortController().signal, 'on:t1:d6:2026-11-18T03:10:00.123Z')).rejects.toBeInstanceOf(DisclosureMismatchError)
    graphql.query.mockResolvedValueOnce(ranking('2026-11-18T03:10:00.123457Z'))
    await expect(readRanking(scope, 'supplier', 25, 'value', null, new AbortController().signal, 'on:t1:d6:2026-11-18T03:10:00.123456Z')).rejects.toBeInstanceOf(DisclosureMismatchError)
  })

  it('refuses an answer of another publication, and one with names under an unknown publication', async () => {
    graphql.query.mockResolvedValueOnce(ranking('2026-11-19T03:10:00Z'))
    await expect(readRanking(scope, 'supplier', 25, 'value', null, new AbortController().signal, 'on:t1:d6:2026-11-18T03:10:00Z')).rejects.toBeInstanceOf(DisclosureMismatchError)
    graphql.query.mockResolvedValueOnce(ranking('off'))
    await expect(readRanking(scope, 'supplier', 25, 'value', null, new AbortController().signal, null)).rejects.toBeInstanceOf(DisclosureMismatchError)
    graphql.query.mockResolvedValueOnce({ l: { total: '0', items: [], meta: { answerability: 'served', disclosureKey: 'p2' } } })
    await expect(readRecords(scope, '13', 'value_desc', 1, new AbortController().signal, 'on:t1:d6:p1')).rejects.toBeInstanceOf(DisclosureMismatchError)
  })

  it('a late P1 ranking after a P2 one is neither returned nor kept (API doc 10)', async () => {
    const { QueryClient } = await import('@tanstack/react-query')
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const P1 = '2026-11-18T03:10:00.123456Z'
    const P2 = '2026-11-19T03:10:00.123456Z'
    graphql.query.mockResolvedValueOnce(ranking(P2))
    await client.fetchQuery({ queryKey: ['procurement', 'r', P2], queryFn: ({ signal }) => readRanking(scope, 'supplier', 25, 'value', null, signal, `on:t2:d6:${P2}`) })
    graphql.query.mockResolvedValueOnce(ranking(P1))
    await expect(
      client.fetchQuery({ queryKey: ['procurement', 'r', P1], queryFn: ({ signal }) => readRanking(scope, 'supplier', 25, 'value', null, signal, `on:t1:d6:${P1}`) }),
    ).rejects.toBeInstanceOf(DisclosureMismatchError)
    expect(client.getQueryData(['procurement', 'r', P1])).toBeUndefined()
  })

  it('never keeps an answer served unavailable, under any publication (API contract d534ebd0)', async () => {
    graphql.query.mockResolvedValueOnce(ranking('unavailable'))
    await expect(readRanking(scope, 'supplier', 25, 'value', null, new AbortController().signal, null)).rejects.toBeInstanceOf(DisclosureMismatchError)
    graphql.query.mockResolvedValueOnce(ranking('unavailable'))
    await expect(readRanking(scope, 'supplier', 25, 'value', null, new AbortController().signal, 'on:t1:d6:p1')).rejects.toBeInstanceOf(DisclosureMismatchError)
    graphql.query.mockResolvedValueOnce({ l: { total: '0', items: [], meta: { answerability: 'served', disclosureKey: 'unavailable' } } })
    await expect(readRecords(scope, '13', 'value_desc', 1, new AbortController().signal, null)).rejects.toBeInstanceOf(DisclosureMismatchError)
  })
})

describe('the contract populations’ first year', () => {
  it('reads the years from the API’s floor, and from 2021 while the API does not say it', () => {
    const query = queryOf({ tip: 'contracte', perioada: '2025' })
    expect(planAnswer(query, { ...CUTOFF, contractFloor: '2018-01-01' }, { topN: 25, years: true }).scopes.years).toMatchObject({ from: '2018-01' })
    expect(planAnswer(query, { ...CUTOFF, contractFloor: null }, { topN: 25, years: true }).scopes.years).toMatchObject({ from: '2021-01' })
    // Direct purchases keep their own first year whatever the contract floor.
    expect(planAnswer(queryOf({ tip: 'directe', perioada: '2025' }), { ...CUTOFF, contractFloor: '2017-01-01' }, { topN: 25, years: true }).scopes.years).toMatchObject({ from: '2018-01' })
  })

  it('says the floor the API names in the caveat, and 2021 while it names none', async () => {
    const { beforeComparableNote } = await import('../lib/analytics-text')
    expect(beforeComparableNote('contracte', '2018-01-01')).toMatch(/înainte de .*2018 nu sunt încă publicate/u)
    expect(beforeComparableNote('acorduri', null)).toContain('înainte de 2021 nu sunt încă publicate')
    expect(beforeComparableNote('directe', null)).toBe('Achizițiile directe sunt publicate din 2018; dinainte pot apărea doar înregistrări izolate.')
  })
})

describe('the suppliers’ ranking and concentration of direct purchases', () => {
  const ranking = { rankedBy: 'value', valueWithheldAssociationSum: null, buckets: [{ key: '14837428', kind: 'top', displayKind: 'company', displayName: 'FIRMA SRL', recordCount: '3', withValueCount: '3', valueSum: '900', shareOfScope: '0.9' }], meta: { disclosureKey: 'off' } }
  const concentration = { supplierCount: 4, top1Share: '0.9', top5Share: '1', meta: { disclosureKey: 'off' } }
  const planOf = (strings: Parameters<typeof queryOf>[0]) => planAnswer(queryOf(strings), CUTOFF, { topN: 25, years: false })
  const plan = () => planOf({ cumparator: '4305857', cpv: '45', dupa: 'firma', perioada: '2025' })
  const asked = () => graphql.query.mock.calls.map(([, , options]) => (options as { operationName: string }).operationName)
  const live = () => new AbortController().signal
  const answer = (operation: string) =>
    operation === 'AnalyticsSuppliers' ? { r: [ranking], c: [concentration] } : operation === 'AnalyticsRanking' ? { r: [ranking] } : { c: [concentration] }
  beforeEach(() => {
    supplierReads.figures = true
    graphql.query.mockImplementation((_document: string, _variables: unknown, options: { readonly operationName: string }) => Promise.resolve(answer(options.operationName)))
  })

  it('go in one request when the page asks for both at once, of one scope, basis and build, and answer as each alone does', async () => {
    const { ranking: ranked, concentration: concentrated } = plan()
    const both = await Promise.all([concentrated.read(live()), ranked.read(live())])
    expect(asked()).toEqual(['AnalyticsSuppliers'])
    expect(graphql.query.mock.calls[0]![1]).toMatchObject({ s: { authorityCui: '4305857', cpvDivision: '45' }, topN: 25, rankBy: 'value', basis: 'value', build: '13' })
    graphql.query.mockClear()
    const again = plan()
    const each = [await again.concentration.read(live()), await again.ranking.read(live())]
    expect(asked()).toEqual(['AnalyticsConcentration', 'AnalyticsRanking'])
    expect(both).toEqual(each)
  })

  it('stay two reads for contracts, and for another grouping', async () => {
    for (const strings of [{ tip: 'contracte', cumparator: '4305857', dupa: 'firma', perioada: '2025' }, { cumparator: '4305857', dupa: 'categorie', perioada: '2025' }]) {
      graphql.query.mockClear()
      const other = planOf(strings)
      await Promise.allSettled([other.concentration.read(live()), other.ranking.read(live())])
      expect(asked().sort()).toEqual(['AnalyticsConcentration', 'AnalyticsRanking'])
    }
  })

  it('keep the part whose sibling was refused, and fail together on anything else', async () => {
    const failing = (error: Error) =>
      graphql.query.mockImplementation((_document: string, _variables: unknown, options: { readonly operationName: string }) =>
        options.operationName === 'AnalyticsSuppliers' ? Promise.reject(error) : options.operationName === 'AnalyticsConcentration' ? Promise.reject(new Error('refused')) : Promise.resolve(answer(options.operationName)),
      )
    failing(new GraphQLRequestError('refused', { graphQLErrors: [{ message: 'refused', path: ['c'], extensions: { code: 'INVALID_INPUT' } }] }))
    const first = plan()
    const [concentrated, ranked] = await Promise.allSettled([first.concentration.read(live()), first.ranking.read(live())])
    expect([concentrated.status, ranked.status]).toEqual(['rejected', 'fulfilled'])
    expect(asked()).toEqual(['AnalyticsSuppliers', 'AnalyticsRanking'])
    graphql.query.mockClear()
    failing(new GraphQLRequestError('busy', { graphQLErrors: [{ message: 'busy', extensions: { code: 'SERVICE_UNAVAILABLE' } }] }))
    const second = plan()
    const results = await Promise.allSettled([second.concentration.read(live()), second.ranking.read(live())])
    expect(results.map((result) => result.status)).toEqual(['rejected', 'rejected'])
    expect(asked()).toEqual(['AnalyticsSuppliers'])
  })

  it('answer the part still wanted when the reader leaves the other', async () => {
    graphql.query.mockImplementation((_document: string, _variables: unknown, options: { readonly operationName: string; readonly signal: AbortSignal }) =>
      options.operationName === 'AnalyticsSuppliers'
        ? new Promise((_resolve, reject) => options.signal.addEventListener('abort', () => reject(options.signal.reason), { once: true }))
        : Promise.resolve(answer(options.operationName)),
    )
    const { ranking: ranked, concentration: concentrated } = plan()
    const leaving = new AbortController()
    const reads = Promise.allSettled([concentrated.read(live()), ranked.read(leaving.signal)])
    await vi.waitFor(() => expect(asked()).toEqual(['AnalyticsSuppliers']))
    leaving.abort()
    expect((await reads).map((result) => result.status)).toEqual(['fulfilled', 'rejected'])
    expect(asked()).toEqual(['AnalyticsSuppliers', 'AnalyticsConcentration'])
  })

  it('send no joint request for a reader who has left already, and read the part still wanted alone', async () => {
    const gone = new AbortController()
    const { ranking: ranked, concentration: concentrated } = plan()
    const one = Promise.allSettled([concentrated.read(live()), ranked.read(gone.signal)])
    gone.abort()
    expect((await one).map((result) => result.status)).toEqual(['fulfilled', 'rejected'])
    expect(asked()).toEqual(['AnalyticsConcentration'])
    graphql.query.mockClear()
    const none = plan()
    const both = await Promise.allSettled([none.concentration.read(gone.signal), none.ranking.read(gone.signal)])
    expect(both.map((result) => result.status)).toEqual(['rejected', 'rejected'])
    expect(asked()).toEqual([])
  })

  it('give a part asked twice in one turn a read of its own', async () => {
    const { ranking: ranked, concentration: concentrated } = plan()
    await Promise.all([ranked.read(live()), ranked.read(live()), concentrated.read(live())])
    expect(asked().sort()).toEqual(['AnalyticsRanking', 'AnalyticsSuppliers'])
  })

  it('fail both past the server’s deadline, as a read alone does', async () => {
    const deadline = new AbortController()
    graphql.query.mockImplementation((_document: string, _variables: unknown, options: { readonly signal: AbortSignal }) =>
      new Promise((_resolve, reject) => options.signal.addEventListener('abort', () => reject(new GraphQLRequestError('timed out', { timedOut: true })), { once: true })))
    const { ranking: ranked, concentration: concentrated } = plan()
    const reads = Promise.allSettled([concentrated.read(deadline.signal), ranked.read(deadline.signal)])
    await vi.waitFor(() => expect(asked()).toEqual(['AnalyticsSuppliers']))
    deadline.abort(new DOMException('late', 'TimeoutError'))
    for (const result of await reads) expect(result).toMatchObject({ status: 'rejected', reason: { timedOut: true } })
    expect(asked()).toEqual(['AnalyticsSuppliers'])
  })

  it('fail together on a real failure, though a reader leaves in the same moment', async () => {
    let fail: (error: Error) => void = () => undefined
    graphql.query.mockImplementation((_document: string, _variables: unknown, options: { readonly operationName: string }) =>
      options.operationName === 'AnalyticsSuppliers' ? new Promise((_resolve, reject) => (fail = reject)) : Promise.resolve(answer(options.operationName)),
    )
    const leaving = new AbortController()
    const { ranking: ranked, concentration: concentrated } = plan()
    const reads = Promise.allSettled([concentrated.read(live()), ranked.read(leaving.signal)])
    await vi.waitFor(() => expect(asked()).toEqual(['AnalyticsSuppliers']))
    fail(new GraphQLRequestError('late', { timedOut: true }))
    leaving.abort()
    expect((await reads).map((result) => result.status)).toEqual(['rejected', 'rejected'])
    expect(asked()).toEqual(['AnalyticsSuppliers'])
  })

  it('ask nothing while suppliers’ figures are not served', async () => {
    supplierReads.figures = false
    const { ranking: ranked, concentration: concentrated } = plan()
    expect(await Promise.all([concentrated.read(live()), ranked.read(live())])).toMatchObject([{ unavailable: true }, { unavailable: true }])
    expect(asked()).toEqual([])
  })
})
