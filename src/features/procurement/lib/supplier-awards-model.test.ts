import { describe, expect, it, vi } from 'vitest'
import type { RawSupplierAwardCounts, RawSupplierAwardRow, RawSupplierAwardTotal } from '../api/graphql/procurement-supplier-award-queries'
import { mapSupplierAwards, mapSupplierAwardTotals, SUPPLIER_LARGEST_AWARDS } from './supplier-awards-model'

vi.mock('@/lib/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/utils')>()), getUserLocale: () => 'ro' }))

const CUI = '14837428'

const counts = (recordCount: number, window: Partial<RawSupplierAwardCounts['window']> = {}): RawSupplierAwardCounts => ({
  dataAsOf: '2026-11-28T09:00:00Z',
  disclosureKey: '2026-11-28T09:00:00Z',
  window: { floor: '2021-01-01', from: '2025-01-01', to: '2025-12-31', ...window },
  recordCount,
  valuedCount: recordCount,
  identityReviewCount: 0,
  undatedCount: 0,
})

const winner = (fiscalCode: string | null, name: string | null, disclosed: boolean | null, displayKind = 'company') => ({ order: 1, displayKind, fiscalCode, name, disclosed })

function row(id: string, fields: Partial<RawSupplierAwardRow> = {}): RawSupplierAwardRow {
  return {
    recordId: id,
    contractKind: 'ordinary',
    valueKind: 'awarded',
    additive: true,
    status: 'awarded',
    amountLei: '1000.00',
    nativeAmount: null,
    currency: 'RON',
    flags: [],
    awardDay: '2025-03-26',
    title: `Lucrări ${id}`,
    cpvCode: '45233120',
    winnerCount: 1,
    winners: [winner(CUI, 'CONSTRUCT TEST SRL', true)],
    buyer: { fiscalCode: '2665900', displayKind: 'authority', name: 'COMPANIA DE APA', countyCode: 'BC' },
    ...fields,
  }
}

const input = (rows: readonly RawSupplierAwardRow[], over: Partial<Parameters<typeof mapSupplierAwards>[0]> = {}) =>
  mapSupplierAwards({ cui: CUI, summary: counts(rows.length), years: [], rows, total: rows.length, depthLimited: false, askedFrom: '2025-01-01', ...over })

describe('mapSupplierAwards', () => {
  it('lists a named foreign co-winner (PROC-7MDE) as a partner, by its name and country, as plain text', () => {
    const foreign = { order: 2, displayKind: 'foreign', fiscalCode: null, name: 'ANKARA YAPI A.S.', disclosed: null, country: 'TR' }
    const picture = input([
      row('a', { winnerCount: 2, winners: [winner(CUI, 'CONSTRUCT TEST SRL', true), foreign] }),
      row('b', { winnerCount: 2, winners: [winner(CUI, 'CONSTRUCT TEST SRL', true), foreign] }),
    ]).picture
    expect(picture.together).toBe(2)
    expect(picture.partners).toHaveLength(1)
    expect(picture.partners[0]).toMatchObject({ key: 'foreign:TR:ANKARA YAPI A.S.', link: null, contracts: 2 })
    expect(picture.partners[0]?.label).toContain('ANKARA YAPI A.S. (Câștigător străin · ')
  })

  it('reads a joint award from the API’s winners, never from a scan of other records', () => {
    const joint = row('a', { winnerCount: 2, winners: [winner(CUI, 'CONSTRUCT TEST SRL', true), winner('206474936', 'PATSTROY VDH EAD', false)] })
    const picture = input([joint, row('b')]).picture
    expect(picture.together).toBe(1)
    expect(picture.partners).toEqual([{ key: '206474936', label: 'PATSTROY VDH EAD', link: { to: 'winner', code: '206474936' }, contracts: 1, buyers: ['COMPANIA DE APA'] }])
    expect(picture.largest[0]?.partners.map((partner) => partner.label)).toEqual(['PATSTROY VDH EAD'])
  })

  it('links a partner as the API’s display rules allow, and keeps a winner served with no code out of the partner list', () => {
    const joint = row('a', {
      winnerCount: 3,
      winners: [winner(CUI, 'CONSTRUCT TEST SRL', true), winner('15993042', 'DEXAMART SRL', true), { order: 3, displayKind: 'withheld', fiscalCode: null, name: null, disclosed: null }],
    })
    const picture = input([joint]).picture
    expect(picture.partners.map((partner) => [partner.key, partner.link])).toEqual([['15993042', { to: 'supplier', code: '15993042' }]])
    // On the award itself, every other winner is said, the withheld one as the API shows it.
    expect(picture.largest[0]?.partners).toHaveLength(2)
  })

  it('counts buyers, categories and counties from the awards read, and says whether those are all the period’s', () => {
    const rows = [row('a'), row('b', { buyer: { fiscalCode: '16054368', displayKind: 'authority', name: 'CNAIR', countyCode: 'B' }, cpvCode: null })]
    const whole = input(rows).picture
    expect(whole.complete).toBe(true)
    expect(whole.buyers).toBe(2)
    expect(whole.clients.map((client) => [client.code, client.count, client.share])).toEqual([
      ['16054368', 1, 0.5],
      ['2665900', 1, 0.5],
    ])
    expect(whole.counties.map((county) => county.code).sort()).toEqual(['B', 'BC'])
    expect(whole.categories.reduce((sum, category) => sum + category.count, 0)).toBe(2)
    // No money is added up here: categories carry none.
    expect(whole.categories.every((category) => category.value === null)).toBe(true)
    expect(input(rows, { total: 140 }).picture.complete).toBe(false)
    expect(input(rows, { depthLimited: true }).picture.complete).toBe(false)
  })

  it('lists the largest valued awards only, at most eight, the API’s order kept', () => {
    const rows = [...Array.from({ length: 10 }, (_, index) => row(`v${index}`, { amountLei: String(10_000 - index) })), row('none', { amountLei: null })]
    const largest = input(rows).picture.largest
    expect(largest).toHaveLength(SUPPLIER_LARGEST_AWARDS)
    expect(largest[0]).toMatchObject({ recordId: 'v0', amountLei: 10_000, buyer: { label: 'COMPANIA DE APA', link: { to: 'buyer', code: '2665900' } } })
    expect(largest.some((record) => record.recordId === 'none')).toBe(false)
  })

  it('counts no zero for a year a mid-year floor cuts: it is not a year with none (Sol review, step 1)', () => {
    const years = [
      { year: 2021, counts: counts(0, { floor: '2021-07-01', from: '2021-07-01', to: '2021-12-31' }) },
      { year: 2022, counts: counts(0, { floor: '2021-07-01', from: '2022-01-01', to: '2022-12-31' }) },
      { year: 2023, counts: counts(2, { floor: '2023-04-01', from: '2023-04-01', to: '2023-12-31' }) },
    ]
    expect(input([], { years }).years).toEqual([
      { year: 2021, value: null, count: null },
      { year: 2022, value: null, count: 0 },
      // A count found in part of a year is still found.
      { year: 2023, value: null, count: 2 },
    ])
  })

  it('takes the floor from the API: a year before it is not counted, a period before it is said apart, one across it clipped', () => {
    const years = [
      { year: 2020, counts: counts(0, { from: '2021-01-01', to: '2020-12-31' }) },
      { year: 2021, counts: counts(3, { from: '2021-01-01', to: '2021-12-31' }) },
      { year: 2026, counts: null },
    ]
    expect(input([], { years }).years).toEqual([
      { year: 2020, value: null, count: null },
      { year: 2021, value: null, count: 3 },
      { year: 2026, value: null, count: null },
    ])
    const before = input([], { summary: counts(0, { from: '2021-01-01', to: '2019-12-31' }), askedFrom: '2019-01-01' })
    expect(before).toMatchObject({ beforeFloor: true, clipped: false })
    const across = input([], { summary: counts(0, { from: '2021-01-01', to: '2021-05-31' }), askedFrom: '2020-06-01' })
    expect(across).toMatchObject({ beforeFloor: false, clipped: true, window: { floor: '2021-01-01' } })
    // A floor moved earlier by a later release is read, not assumed.
    const earlier = input([], { summary: counts(0, { floor: '2018-01-01', from: '2019-01-01', to: '2019-12-31' }), askedFrom: '2019-01-01' })
    expect(earlier).toMatchObject({ beforeFloor: false, clipped: false })
  })
})

describe('mapSupplierAwardTotals', () => {
  const total = (over: Partial<RawSupplierAwardTotal> = {}): RawSupplierAwardTotal => ({
    id: 'supplier-contract-awards',
    totals: [
      { valueKind: 'awarded', sumLei: '979100000.00', recordCount: '16' },
      { valueKind: 'modification_change', sumLei: '-3500.00', recordCount: '1' },
      { valueKind: 'framework_ceiling', sumLei: '0', recordCount: '0' },
    ],
    included: { valueKinds: [{ key: 'awarded', labelRo: 'Valoare atribuită', labelEn: 'Awarded' }] },
    notes: [],
    explanation: { textRo: 'ro', textEn: 'en' },
    ...over,
  })

  it('gives one figure per value kind, labelled as served, never summed', () => {
    const mapped = mapSupplierAwardTotals(total())
    expect(mapped.kind).toBe('figures')
    if (mapped.kind !== 'figures') return
    expect(mapped.figures.map((figure) => [figure.valueKind, figure.sumLei])).toEqual([
      ['awarded', 979_100_000],
      ['modification_change', -3500],
      ['framework_ceiling', 0],
    ])
    expect(mapped.figures[0]?.label.ro).toBe('Valoare atribuită')
    // A kind the label table lacks is said by its key, never a guessed text.
    expect(mapped.figures[1]?.label.ro).toBe('modification_change')
  })

  it('says withheld for a supplier the build gives no id, whatever zeros come with it', () => {
    expect(mapSupplierAwardTotals(total({ notes: [{ key: 'withheld_d6' }] }))).toEqual({ kind: 'withheld' })
  })
})
