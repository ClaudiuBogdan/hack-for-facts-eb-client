import { describe, expect, it } from 'vitest'
import { clientName, contractClients, hasAnyRecord, isEmptyYear, knownClientName, scanIsWhole, seasonalityOf, steadyClients, supplierView } from './supplier-model'
import { consortiumContracts, supplierAwards, supplierContracts, supplierProfile, supplierViewOf } from './supplier.fixture'

const none = { count: 0, valued: 0, value: null, clients: 0, clientsAtLeast: false }

describe('supplierView', () => {
  it('builds the registry’s model and places the firm in its county', () => {
    const view = supplierView(supplierProfile())
    expect(view.company?.displayName).toBe('Costalex Construct SRL')
    expect(view.company?.status.kind).toBe('insolvency')
    expect(view.county).toBe('IF')
  })

  it('leaves a firm the registry does not hold without a model or a county', () => {
    const view = supplierView(supplierProfile({ registry: null, name: 'Hydrostroy AD' }))
    expect(view.company).toBeNull()
    expect(view.county).toBeNull()
  })

  it('counts nothing of the contract awards until they are read, and calls them unavailable, never none', () => {
    for (const status of ['pending', 'missing', 'off', 'failed'] as const) {
      const view = supplierView(supplierProfile(), { status })
      expect(view.awardsState).toBe(status)
      expect(view.contractsUnavailable).toBe(true)
      expect(view.contracts.count).toBe(0)
      expect(view.contractYears).toEqual([])
      expect(view.awards).toBeNull()
    }
  })

  it('joins the read awards: the picture, the counted years, the buyers’ names, the floor', () => {
    const view = supplierViewOf({ names: new Map() }, { status: 'ready', awards: supplierAwards(consortiumContracts()) })
    expect(view.awardsState).toBe('ready')
    expect(view.contractsUnavailable).toBe(false)
    expect(view.contracts.count).toBe(16)
    expect(view.contractYears.map((point) => point.year)).toEqual([2021, 2022, 2023, 2024, 2025, 2026])
    expect(view.contractYearsCovered.has(2020)).toBe(false)
    expect(view.names.get('2665900')).toBe('Compania Regională de Apă Bacău SA')
    expect(view.awardsFloor).toBe('2021-01-01')
    expect(view.firstYear).toBe(2019)
  })

  it('says a period wholly before the floor apart: no awards, and its floor kept', () => {
    const view = supplierView(supplierProfile(), { status: 'ready', awards: supplierAwards(supplierContracts({ count: 0 }), { beforeFloor: true }) })
    expect(view.awardsState).toBe('before-floor')
    expect(view.awards).toBeNull()
    expect(view.contractsUnavailable).toBe(true)
    expect(view.awardsFloor).toBe('2021-01-01')
  })

  it('places a firm with no direct purchase by the counties of its awards read', () => {
    const view = supplierViewOf({ directCounties: [], direct: none }, { status: 'ready', awards: supplierAwards(consortiumContracts()) })
    expect(view.countiesOf).toBe('contracts')
    expect(view.countiesRankedBy).toBe('count')
    expect(view.counties[0]).toMatchObject({ code: 'BC', count: 11 })
  })

  it('places a period with direct purchases by them even with no county named, never by the awards instead', () => {
    const view = supplierViewOf({ directCounties: [] }, { status: 'ready', awards: supplierAwards(consortiumContracts()) })
    expect(view.countiesOf).toBe('direct')
    expect(view.counties).toEqual([])
  })

  it('leaves a year never counted (before the floor) out of the chart', () => {
    const years = [
      { year: 2020, value: null, count: null },
      { year: 2025, value: null, count: 1 },
    ]
    expect(supplierViewOf({}, { status: 'ready', awards: supplierAwards(supplierContracts(), { years }) }).contractYears).toEqual([{ year: 2025, value: null, count: 1 }])
  })
})

describe('the profile helpers', () => {
  it('names an institution, or shows its CUI when the spine cannot — but a sentence takes only a known name', () => {
    expect(clientName(supplierProfile(), '4364446')).toBe('Orasul Otopeni')
    expect(clientName(supplierProfile(), '999')).toBe('999')
    expect(knownClientName(supplierProfile(), '4364446')).toBe('Orasul Otopeni')
    expect(knownClientName(supplierProfile(), '999')).toBeNull()
  })

  it('calls a year empty only when it has no direct purchase and no contract award, both read', () => {
    expect(isEmptyYear(supplierViewOf())).toBe(false)
    expect(isEmptyYear(supplierViewOf({ direct: none }, { status: 'ready', awards: supplierAwards(supplierContracts({ count: 0 })) }))).toBe(true)
    expect(isEmptyYear(supplierViewOf({ direct: none }, { status: 'ready', awards: supplierAwards(consortiumContracts()) }))).toBe(false)
    // Awards not read are not none.
    expect(isEmptyYear(supplierViewOf({ direct: none }, { status: 'pending' }))).toBe(false)
    expect(isEmptyYear(supplierViewOf({ direct: none }, { status: 'missing' }))).toBe(false)
  })

  it('knows a firm with no record in any year', () => {
    expect(hasAnyRecord(supplierViewOf())).toBe(true)
    expect(hasAnyRecord({ directYears: [], contractYears: [{ year: 2025, value: null, count: 0 }] })).toBe(false)
  })

  it('ranks contract clients by the awards read, authorities only', () => {
    const contracts = { ...consortiumContracts(), clients: [...consortiumContracts().clients, { code: '1', label: 'P*** I***', authority: false, count: 20, share: 0.5 }] }
    expect(contractClients({ contracts }).rows.map((row) => row.cui)).toEqual(['2665900', '16054368'])
    expect(contractClients({ contracts }).rankedBy).toBe('count')
  })

  it('calls the read whole only when it read every award of the period', () => {
    expect(scanIsWhole({ contracts: consortiumContracts() })).toBe(true)
    expect(scanIsWhole({ contracts: { ...consortiumContracts(), count: 140, scanned: 100, complete: false } })).toBe(false)
  })

  it('finds the institutions that bought in all years but one at most', () => {
    const rows = supplierProfile().clientYears
    expect(steadyClients(rows, 2019, 2025).map((row) => row.cui)).toEqual(['4364446'])
    // Two years say nothing about steadiness.
    expect(steadyClients(rows, 2024, 2025)).toEqual([])
  })
})

describe('seasonalityOf', () => {
  // Enough purchases in each month for its year to say something.
  const month = (key: string, value: number | null, count: number | null = value ? 24 : 0) => ({ month: key, value, count })

  it('averages each month’s share of its own year over the complete years, so a large year does not speak for the small ones', () => {
    // 2024: all in December. 2025, ten times smaller: half in March, half in December.
    const season = seasonalityOf([month('2024-12', 1_000_000), month('2025-03', 50_000), month('2025-12', 50_000)], 2025, '2026-10')
    expect(season?.years).toEqual([2024, 2025])
    expect(season?.shares[11]).toBeCloseTo(0.75)
    expect(season?.shares[2]).toBeCloseTo(0.25)
    expect(season?.shares.reduce((sum, share) => sum + share, 0)).toBeCloseTo(1)
    expect(season?.peak).toBe(11)
  })

  it('leaves out the year in progress and months with no published money, and says nothing from one year alone', () => {
    const months = [month('2024-12', 100), month('2025-06', 100), month('2025-07', null), month('2026-01', 9_000_000)]
    expect(seasonalityOf(months, 2025, '2026-01')?.years).toEqual([2024, 2025])
    expect(seasonalityOf(months, 2025, '2026-01')?.shares[0]).toBe(0)
    expect(seasonalityOf([month('2025-06', 100), month('2026-01', 100)], 2025, '2026-01')).toBeNull()
  })

  it('says no typical year for a firm that sells a handful of times a year', () => {
    // Eight whole years of 4 to 17 purchases, about eleven a year: one of them makes a „largest month".
    const few = [8, 16, 17, 6, 7, 4, 17, 12].map((count, index) => month(`${2018 + index}-03`, 1_000_000, count))
    expect(seasonalityOf(few, 2025, '2026-10')).toBeNull()
    // The average of the whole years decides, not each year: a slow year stays in.
    const enough = [month('2024-03', 100, 40), month('2025-03', 100, 8)]
    expect(seasonalityOf(enough, 2025, '2026-10')?.years).toEqual([2024, 2025])
    expect(seasonalityOf([month('2024-03', 100, 40), month('2025-03', 100, 7)], 2025, '2026-10')).toBeNull()
    // The year in progress adds nothing to it.
    expect(seasonalityOf([...few, month('2026-01', 100, 900)], 2025, '2026-01')).toBeNull()
    // A number of purchases not given is unknown, never few.
    expect(seasonalityOf([month('2024-03', 100, null), month('2025-03', 100, 1)], 2025, '2026-10')?.years).toEqual([2024, 2025])
  })

  it('counts a year only when the data’s cutoff covers its December', () => {
    const months = [month('2023-05', 100), month('2024-05', 100), month('2025-05', 100), month('2025-11', 100)]
    // January 2026, SEAP complete through November 2025: last year is still filling.
    expect(seasonalityOf(months, 2025, '2025-11')?.years).toEqual([2023, 2024])
    expect(seasonalityOf(months, 2025, '2025-12')?.years).toEqual([2023, 2024, 2025])
    // No cutoff known: the last calendar year is not taken on trust.
    expect(seasonalityOf(months, 2025, null)?.years).toEqual([2023, 2024])
  })
})
