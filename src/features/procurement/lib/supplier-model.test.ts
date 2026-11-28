import { describe, expect, it } from 'vitest'
import { clientName, contractClients, hasAnyRecord, isEmptyYear, knownClientName, scanIsWhole, steadyClients, supplierView } from './supplier-model'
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
