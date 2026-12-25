import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { periodOf, type Cutoff } from '../lib/profile-period'
import { daRowName, daSupplierName } from '../lib/buyer-model'
import type { GraphQLErrorEntry } from '@/lib/graphql/graphql-client'
import { withDeadline } from '@/lib/ssr/deadline-signal'

const graphqlQuery = vi.fn()
// The switches as reads: legacy (release off, D6 off) unless a test says otherwise.
const release = vi.hoisted(() => ({ on: false, d6: false, slow: false }))
vi.mock('./procurement-da-release-status', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./procurement-da-release-status')>()),
  disclosureVersion: () => Promise.resolve('off:-:nod6:-'),
  daSupplierReads: () => {
    const reads = { figures: !(release.d6 && !release.on), places: !release.on && !release.d6, known: true }
    // A test may hold the release status a moment, as the network does.
    return release.slow ? new Promise((resolve) => setTimeout(() => resolve(reads), 5)) : Promise.resolve(reads)
  },
}))
vi.mock('@/lib/graphql/graphql-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/graphql/graphql-client')>()),
  graphqlQuery: (...args: unknown[]) => graphqlQuery(...args),
}))
// SEAP's cutoff is the shared read (tested beside it): here each test says what it is.
const cutoffRead = vi.fn<() => Promise<Cutoff>>()
vi.mock('./procurement-cutoff', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./procurement-cutoff')>()
  return {
    ...actual,
    readProcurementCutoff: () => cutoffRead(),
    // A test's cutoff may carry the contract awards' floor (`contractFloor`), as the shared read does.
    readCutoffOutcome: () =>
      cutoffRead().then(
        (cutoff) => ({ cutoff, contractFloor: (cutoff as { readonly contractFloor?: string | null }).contractFloor ?? null, failed: false }),
        () => ({ cutoff: actual.NO_CUTOFF, contractFloor: null, failed: true }),
      ),
  }
})

const { GraphQLRequestError } = await import('@/lib/graphql/graphql-client')
const { buyerProfileFields, fetchProcurementBuyer, fetchProcurementBuyerDirectCategories, fetchProcurementBuyerRecords } = await import('./procurement-buyer-api')

const CUTOFF: Cutoff = { direct: '2026-02', contract: '2026-02' }

/** Every alias of the profile answered empty, as the API answers a scope with no records; a test overrides what it reads. */
function emptyProfile(cui: string, year: number, latest: number): Record<string, unknown> {
  const raw: Record<string, unknown> = {}
  for (const field of buyerProfileFields(cui, periodOf(year, latest, CUTOFF), latest)) {
    raw[field.alias] =
      field.kind === 'stats'
        ? { blocks: [{ recordCount: '0', withValueCount: '0', valueAwardedSum: null }] }
        : field.kind === 'series'
          ? [{ points: [], meta: { buildId: '13' } }]
          : field.kind === 'concentration'
            ? [{ supplierCount: 0 }]
            : [{ rankedBy: 'value', buckets: [] }]
  }
  return raw
}

const series = (points: Record<string, string | null>) => [{ points: Object.entries(points).map(([bucket, value]) => ({ bucket, value })), meta: { buildId: '13' } }]
/** A top bucket; a supplier's carries the API's D6 kind (`company` names it). */
const top = (key: string, recordCount: string, valueSum: string | null, shareOfScope: string | null = null) => ({ key, kind: 'top', displayKind: 'company', recordCount, valueSum, shareOfScope })

function otopeni(): Record<string, unknown> {
  return {
    ...emptyProfile('4364446', 2025, 2025),
    direct: { blocks: [{ recordCount: '293', withValueCount: '293', valueAwardedSum: '36404736.58' }] },
    directPrev: { blocks: [{ recordCount: '207', withValueCount: '207', valueAwardedSum: '25300000.00' }] },
    awards: { blocks: [{ recordCount: '12', withValueCount: '5', valueAwardedSum: '15067226.00' }] },
    frameworks: { blocks: [{ recordCount: '1', withValueCount: '0', valueAwardedSum: null }] },
    directSellers: [{ supplierCount: 72, top1Share: '0.1260', top5Share: '0.4370' }],
    directYearsValue: series({ '2019': '28400000', '2025': '36404736.58', '2026': '2600000' }),
    directYearsCount: series({ '2019': '270', '2025': '293', '2026': '46' }),
    directPartValue: series({ '2026-01': '1000000', '2026-02': '1000000', '2026-03': '600000' }),
    directPartCount: series({ '2026-01': '20', '2026-02': '20', '2026-03': '6' }),
    // DA-009: a company's name comes on its bucket, gated by the API; 00041200627 has none (no registry name).
    directSuppliers: [{ rankedBy: 'value', buckets: [{ ...top('30153499', '14', '4590000', '0.126'), displayName: 'Upper Level SRL' }, top('00041200627', '2', '100000', '0.003'), { key: null, kind: 'other', recordCount: '240', valueSum: '15740000', shareOfScope: '0.43' }] }],
    directCounties: [{ rankedBy: 'value', buckets: [top('IF', '97', '18500000', '0.51'), top('B', '137', '12380000', '0.34')] }],
    spanSuppliers: [{ rankedBy: 'value', buckets: [{ ...top('9813902', '40', '21600000'), displayName: 'Costalex Construct SRL' }] }],
    entity: {
      annualPopulation: { year: 2025, population: '22660' },
      organization: { name: 'ORASUL OTOPENI' },
      territory: { kind: 'town', name: 'ORAȘ OTOPENI', countyCode: 'IF', countyName: 'ILFOV' },
      reference: {
        name: 'ORASUL OTOPENI',
        address: 'Ilfov, Orasul Otopeni, STRADA 23 August, Numar 10, Bloc/Scara , Sector , Cod postal 75100',
        entityType: 'uat',
        isTerritorialExecutive: true,
      },
      budget: { presence: true },
    },
  }
}

function extras(): Record<string, unknown> {
  return {
    s0: series({ '2019': '8000000', '2025': '2960000' }),
    county: { blocks: [{ recordCount: '9000', withValueCount: '9000', valueAwardedSum: '560000000' }] },
    // Positional: the buyer's own label first, then its firms; the foreign identifier answers `unavailable` with no CUI.
    labels: [
      { cui: '4364446', canonicalName: 'ORASUL OTOPENI', status: 'named' },
      { cui: '30153499', canonicalName: 'UPPER LEVEL SRL', status: 'named' },
      { cui: null, canonicalName: null, status: 'unavailable' },
      { cui: '9813902', canonicalName: 'COSTALEX CONSTRUCT SRL', status: 'named' },
    ],
  }
}

describe('fetchProcurementBuyer', () => {
  beforeEach(() => {
    graphqlQuery.mockReset()
    cutoffRead.mockReset()
    cutoffRead.mockResolvedValue(CUTOFF)
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-09-27T10:00:00Z'))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  /** Answers each request by its operation: the profile's three with the raw read, the follow-up in turn. */
  function answer(raw: Record<string, unknown>, ...followUps: (() => Promise<unknown>)[]) {
    graphqlQuery.mockImplementation((_query: string, _variables: unknown, options: { readonly operationName: string }) => {
      if (options.operationName === 'ProcurementBuyerIdentity') return Promise.resolve({ entity: raw.entity ?? null })
      // As the API answers: only the aliases the request asked for — a field the query left out never comes back.
      if (options.operationName !== 'ProcurementBuyerExtras') {
        const asked = Object.keys((_variables ?? {}) as Record<string, unknown>)
        return Promise.resolve(Object.fromEntries(asked.filter((alias) => alias in raw).map((alias) => [alias, raw[alias]])))
      }
      const next = followUps.shift()
      return next ? next() : Promise.reject(new Error('no follow-up left'))
    })
  }

  const callOf = (operationName: string) =>
    graphqlQuery.mock.calls.find((call) => (call[2] as { readonly operationName: string }).operationName === operationName) as
      | [string, Record<string, unknown>, { readonly operationName: string }]
      | undefined

  it('with direct acquisitions release 1 on, reads no firm’s place and leaves the band out', async () => {
    release.on = true
    try {
      answer(otopeni(), () => Promise.resolve(extras()))
      const profile = await fetchProcurementBuyer('4364446', 2025)
      expect(callOf('ProcurementBuyerFigures')?.[1]).not.toHaveProperty('directCounties')
      expect(profile.supplierPlaces).toBe(false)
      expect(profile.supplierCounties).toEqual([])
    } finally {
      release.on = false
    }
  })

  it('with D6 enforced and the release off, reads no supplier ranking, count or years, and says the ranking is unavailable', async () => {
    release.d6 = true
    try {
      answer(otopeni(), () => Promise.resolve(extras()))
      const profile = await fetchProcurementBuyer('4364446', 2025)
      const asked = [...Object.keys(callOf('ProcurementBuyerKeys')?.[1] ?? {}), ...Object.keys(callOf('ProcurementBuyerFigures')?.[1] ?? {})]
      for (const alias of ['directSuppliers', 'directSellers', 'spanSuppliers', 'directCounties']) expect(asked).not.toContain(alias)
      expect(profile.directSuppliers).toBeNull()
      expect(profile.direct.suppliers).toBeNull()
      expect(profile.supplierPlaces).toBe(false)
      // The firms per year are a supplier figure too: not asked.
      expect(callOf('ProcurementBuyerFirmYears')).toBeUndefined()
      expect(profile.firmsByYear).toBeNull()
    } finally {
      release.d6 = false
    }
  })

  it('with the release off, reads where the firms are', async () => {
    answer(otopeni(), () => Promise.resolve(extras()))
    const profile = await fetchProcurementBuyer('4364446', 2025)
    expect(callOf('ProcurementBuyerFigures')?.[1]).toHaveProperty('directCounties')
    expect(profile.supplierPlaces).toBe(true)
  })

  it('reads the profile as four requests side by side and the identity in its own, each with only its own fields', async () => {
    answer(otopeni(), () => Promise.resolve(extras()))
    await fetchProcurementBuyer('4364446', 2025)
    const [keys, figures, frameworks, categories, identity] = ['ProcurementBuyerKeys', 'ProcurementBuyerFigures', 'ProcurementBuyerFrameworks', 'ProcurementBuyerCategories', 'ProcurementBuyerIdentity'].map((name) =>
      callOf(name),
    )
    expect(Object.keys(keys?.[1] ?? {}).sort()).toEqual(['awardSuppliers', 'buyerCounty', 'directSuppliers', 'spanSuppliers'])
    expect(keys?.[0]).not.toContain('entity(')
    expect(identity?.[0]).toContain('entity(cui: $entityCui)')
    expect(identity?.[1]).toEqual({ entityCui: '4364446', populationYear: 2025 })
    // SEAP's cutoff is the shared read, not the buyer's.
    expect(figures?.[1]).not.toHaveProperty('nationalDirectMonths')
    expect(figures?.[1]).toHaveProperty('directPrev')
    expect(figures?.[1]).toMatchObject({ direct: { authorityCui: '4364446', year: 2025 } })
    // Framework agreements are ceilings: the scope names the role, or the purchases default counts none. Their own request, a legacy
    // one: the API refuses it while legacy procurement is off, and that must not take the figures with it.
    expect(Object.keys(frameworks?.[1] ?? {})).toEqual(['frameworks'])
    expect(frameworks?.[1]).toMatchObject({ frameworks: { recordKind: 'framework_agreement', frameworkRole: 'framework_ceiling' } })
    // Not a legacy read: the transport would hold it back for a minute after any legacy-off answer (the legacy contracts
    // list gives one on every render), and the count would go from every render but the first.
    expect(frameworks?.[2]).not.toHaveProperty('legacy')
    expect(figures?.[1]).not.toHaveProperty('frameworks')
    expect(figures?.[1]).not.toHaveProperty('modifications')
    expect(figures?.[1]).not.toHaveProperty('directDivisions')
    expect(figures?.[0]).not.toContain('entity(')
    // The direct purchases' CPV levels are their own read: the profile neither waits for them nor fails with them (owner, 23 November 2026).
    expect(Object.keys(categories?.[1] ?? {}).sort()).toEqual(['awardsCategories', 'awardsClasses', 'awardsDivisions', 'awardsGroups'])
    for (const call of graphqlQuery.mock.calls) expect(String(call[0])).not.toMatch(/\bdirect(Divisions|Groups|Classes|Categories)\b/)
  })

  describe('when the API refuses the framework read (legacy procurement off)', () => {
    const refusing = (errors: GraphQLErrorEntry[]) => {
      const answered = graphqlQuery.getMockImplementation()!
      graphqlQuery.mockImplementation((query: string, variables: unknown, options: { readonly operationName: string }) =>
        options.operationName === 'ProcurementBuyerFrameworks' ? Promise.reject(new GraphQLRequestError('GraphQL errors', { graphQLErrors: errors })) : answered(query, variables, options),
      )
    }
    const ROLE = 'frameworkRole is unavailable: the active ClickHouse data build does not carry it'
    const LEGACY_OFF = 'legacy procurement data is not served by this API; use the direct-acquisition release (procurementDa*) or procurementTotals'

    it.each([
      ['the capability refusal on the field, as the API answers today', [{ message: ROLE, path: ['frameworks'], extensions: { code: 'INVALID_INPUT' } }]],
      ['legacy procurement\'s own off answer on the field', [{ message: LEGACY_OFF, path: ['frameworks'], extensions: { code: 'SERVICE_UNAVAILABLE' } }]],
      ['the transport\'s replay of it for a read not sent, within the minute', [{ message: LEGACY_OFF, extensions: { code: 'SERVICE_UNAVAILABLE' } }]],
    ])('renders the profile without the figure on %s, and keeps it nowhere (partial)', async (_case, errors) => {
      answer(otopeni(), () => Promise.resolve(extras()))
      refusing(errors)
      const profile = await fetchProcurementBuyer('4364446', 2025)
      expect(profile.frameworks).toBeNull()
      expect(profile.direct).toEqual({ count: 293, valued: 293, value: 36_404_736.58, suppliers: 72 })
    // The API's own shares of the money: the first supplier bucket's and the first five's.
    expect(profile.directShares).toEqual({ top1: 0.126, top5: 0.437 })
      expect(profile.partial).toBe(true)
    })

    it.each([
      ['another error on the field', [{ message: 'boom', path: ['frameworks'], extensions: { code: 'INTERNAL' } }]],
      ['a busy analysis on the field (retryable)', [{ message: 'analytics is busy', path: ['frameworks'], extensions: { code: 'SERVICE_UNAVAILABLE' } }]],
      ['an INVALID_INPUT that is not the capability refusal', [{ message: 'bad scope', path: ['frameworks'], extensions: { code: 'INVALID_INPUT' } }]],
      ['the refusal below the field', [{ message: ROLE, path: ['frameworks', 'blocks', 0], extensions: { code: 'INVALID_INPUT' } }]],
      ['the refusal beside another field\'s error', [{ message: ROLE, path: ['frameworks'], extensions: { code: 'INVALID_INPUT' } }, { message: ROLE, path: ['direct'], extensions: { code: 'INVALID_INPUT' } }]],
    ])('still fails the profile on %s', async (_case, errors) => {
      answer(otopeni(), () => Promise.resolve(extras()))
      refusing(errors)
      await expect(fetchProcurementBuyer('4364446', 2025)).rejects.toThrow()
    })

    it('marks the profile partial when the contract analysis abstains (no count), and not otherwise', async () => {
      const raw = otopeni()
      answer({ ...raw, awards: { blocks: [{ ...(raw.awards as { blocks: Record<string, unknown>[] }).blocks[0], recordCount: null }] } }, () => Promise.resolve(extras()))
      const profile = await fetchProcurementBuyer('4364446', 2025)
      expect(profile.awards.count).toBeNull()
      expect(profile.partial).toBe(true)
    })
  })

  it('names its firms and reads their years and the county once the keys land', async () => {
    answer(otopeni(), () => Promise.resolve(extras()))
    const profile = await fetchProcurementBuyer('4364446', 2025)
    // The profile's three, the frameworks, the identity, the follow-up and the firms per year.
    expect(graphqlQuery).toHaveBeenCalledTimes(7)

    expect(profile.identity).toMatchObject({ name: 'Orașul Otopeni', isTownHall: true, hasBudget: true, population: { year: 2025, value: 22_660 } })
    expect(profile.identity.address).toBe('Orasul Otopeni, Str. 23 August, nr. 10, 75100')
    expect(profile).toMatchObject({ period: { kind: 'year', year: 2025, through: null }, latest: 2025, county: 'IF', frameworks: 1, partial: false })
    expect(profile.direct).toEqual({ count: 293, valued: 293, value: 36_404_736.58, suppliers: 72 })
    // The chart's year in progress runs through SEAP's cutoff (February), not through every month it has.
    expect(profile.cutoff).toEqual(CUTOFF)
    expect(profile.directYears.find((point) => point.year === 2026)).toEqual({ year: 2026, value: 2_000_000, count: 40 })
    expect(profile.partYear).toBe(2026)
    // „other" is not a firm. DA-009: a direct-purchase firm is named by its bucket's gated name alone, never the spine.
    expect(profile.directSuppliers?.rows.map((row) => row.cui)).toEqual(['30153499', '00041200627'])
    expect(profile.directSuppliers?.rows.map(daRowName)).toEqual(['Upper Level SRL', 'CUI 00041200627 (denumire indisponibilă în registrul firmelor)'])
    // The years' sellers by their own ranking's buckets; one ranking never names another's row.
    expect(profile.daNames.get('9813902')).toBe('Costalex Construct SRL')
    expect(daSupplierName(profile, '9813902')).toBe('Costalex Construct SRL')
    expect(profile.daNames.has('30153499')).toBe(false)
    expect(profile.names.has('30153499')).toBe(false)
    expect(profile.supplierYears[0]).toMatchObject({ cui: '9813902', total: 10_960_000 })
    expect(profile.countyShare).toBeNull()

    const extrasVariables = callOf('ProcurementBuyerExtras')?.[1] ?? {}
    // No supplier is looked up in the spine, on either grain: the buyer's own code only.
    expect(extrasVariables.cuis).toEqual(['4364446'])
    expect(extrasVariables).not.toHaveProperty('county')
  })

  it('names a contract supplier by its own bucket and keeps the reserved groups, asking the spine for none (owner, 28 November 2026)', async () => {
    const raw = otopeni()
    raw.awardSuppliers = [
      {
        rankedBy: 'count',
        buckets: [
          { ...top('16634489', '5', '9000000', '0.4'), displayName: 'Construct & Acting SRL' },
          { key: 'withheld', kind: 'top', displayKind: 'withheld', displayName: null, recordCount: '4', valueSum: '3000000', shareOfScope: '0.3' },
          { key: 'joint', kind: 'top', displayKind: 'joint', displayName: null, recordCount: '2', valueSum: '2000000', shareOfScope: '0.2' },
          { key: '1234567890123', kind: 'top', displayKind: null, displayName: 'SHOULD NOT SHOW', recordCount: '1', valueSum: '1', shareOfScope: '0.1' },
        ],
      },
    ]
    answer(raw, () => Promise.resolve(extras()))
    const profile = await fetchProcurementBuyer('4364446', 2025)
    expect(profile.awardSuppliers.rows.map((row) => [row.cui, row.displayKind, row.displayName])).toEqual([
      ['16634489', 'company', 'Construct & Acting SRL'],
      ['withheld', 'withheld', null],
      ['joint', 'joint', null],
      ['unnamed-3', null, null],
    ])
    expect(JSON.stringify(profile)).not.toMatch(/1234567890123|SHOULD NOT SHOW/u)
    expect(callOf('ProcurementBuyerExtras')?.[1]?.cuis).toEqual(['4364446'])
  })

  it('a firm in both rankings is named by each ranking’s own bucket: a name the period’s bucket does not carry is not borrowed (DA-009)', async () => {
    const raw = otopeni()
    raw.directSuppliers = [{ rankedBy: 'value', buckets: [{ ...top('9813902', '6', '2960000', '0.081'), displayName: null }] }]
    answer(raw, () => Promise.resolve(extras()))
    const profile = await fetchProcurementBuyer('4364446', 2025)
    expect(profile.directSuppliers?.rows.map(daRowName)).toEqual(['CUI 9813902 (denumire indisponibilă în registrul firmelor)'])
    expect(daSupplierName(profile, '9813902')).toBe('Costalex Construct SRL')
  })

  it('asks the budget platform only for a CUI it can hold, and falls back to the county on the records', async () => {
    const raw = otopeni()
    delete raw.entity
    raw.buyerCounty = [{ rankedBy: 'count', buckets: [top('B', '10', null)] }]
    // Nor can the identity spine name it: the CUI is all the page has.
    const unnamed = extras()
    answer(raw, () => Promise.resolve({ ...unnamed, labels: [{ cui: null, canonicalName: null, status: 'unavailable' }, ...(unnamed.labels as unknown[]).slice(1)] }))
    const profile = await fetchProcurementBuyer('123456789012', 2025)
    expect(callOf('ProcurementBuyerIdentity')).toBeUndefined()
    expect(profile.identity).toMatchObject({ name: '123456789012', entityType: null, isTownHall: false, hasBudget: false })
    expect(profile.county).toBe('B')
  })

  it('reads no year before 2018, which does not compare', async () => {
    answer(emptyProfile('4364446', 2018, 2025), () => Promise.resolve(extras()))
    const profile = await fetchProcurementBuyer('4364446', 2018)
    expect(callOf('ProcurementBuyerFigures')?.[1]).not.toHaveProperty('directPrev')
    expect(profile.directPrev).toBeNull()
  })

  it('reads a year before 2018 for its contract awards only, from the API’s floor (owner, 1 December 2026)', async () => {
    cutoffRead.mockResolvedValue({ ...CUTOFF, contractFloor: '2017-01-01' } as Cutoff)
    answer(
      {
        ...emptyProfile('4364446', 2017, 2025),
        awards: { blocks: [{ recordCount: '40', withValueCount: '31', valueAwardedSum: '9100000.00' }] },
        // A year the money build holds before the floor is not the page's: the floor is read, not assumed.
        awardYearsCount: series({ '2016': '5', '2017': '40', '2018': '50' }),
        spanSuppliers: [{ rankedBy: 'value', buckets: [] }],
        entity: otopeni().entity,
      },
      // As the API answers: no county share, which the follow-up did not ask for.
      () => Promise.resolve({ ...extras(), county: undefined }),
    )
    const profile = await fetchProcurementBuyer('4364446', 2017)
    // Every read asked answered: the page is whole, not partial.
    expect(profile).toMatchObject({ partial: false, namesUnread: false, countyShare: null })
    const figures = callOf('ProcurementBuyerFigures')?.[1] ?? {}
    // None of the period's direct-purchase reads, in any request.
    const asked = graphqlQuery.mock.calls.flatMap(([, variables]) => Object.keys((variables ?? {}) as Record<string, unknown>))
    for (const alias of ['direct', 'directPrev', 'directSellers', 'directMonthsValue', 'directMonthsCount', 'directSuppliers', 'directCounties']) expect(asked).not.toContain(alias)
    expect(asked).toContain('directYearsCount')
    // The months since 2018 are the grid's, whatever the period: none of them before 2018.
    expect(figures.directSpanValue).toMatchObject({ from: '2018-01', to: '2026-12' })
    expect(figures.awards).toEqual({ authorityCui: '4364446', year: 2017, grain: 'contract', recordKind: 'contract_award' })
    // The contract awards' years from as early as an address may name; the page keeps the floor's on.
    expect(figures.awardYearsCount).toMatchObject({ from: '2007-01' })
    expect(profile).toMatchObject({ directPublished: false, firstYear: 2017, direct: { count: null, value: null }, directMonths: [], directSuppliers: null, supplierPlaces: false })
    expect(profile.awardYears.map((point) => point.year)).toEqual([2017, 2018])
    // No county share for a year with no direct purchase published.
    expect(callOf('ProcurementBuyerExtras')?.[1]).not.toHaveProperty('county')
  })

  it('keeps no 13-digit code anywhere in the profile it serialises, nor sends one on, whatever kind the API served it under', async () => {
    // A code that cannot be a person's (month 99), standing in for one.
    const person = '1809901221140'
    const raw = otopeni()
    const bucket = (displayKind: string, displayName: string | null) => ({ key: person, kind: 'top', displayKind, displayName, recordCount: '3', valueSum: '120000', shareOfScope: '0.003' })
    answer(
      {
        ...raw,
        directSuppliers: [{ rankedBy: 'value', buckets: [...(raw.directSuppliers as { buckets: unknown[] }[])[0]!.buckets, bucket('code_only', null)] }],
        awardSuppliers: [{ rankedBy: 'count', buckets: [bucket('company', 'ION POPESCU')] }],
        spanSuppliers: [{ rankedBy: 'value', buckets: [{ ...top('9813902', '40', '21600000'), displayName: 'Costalex Construct SRL' }, bucket('company', 'ION POPESCU')] }],
      },
      () => Promise.resolve(extras()),
    )
    const profile = await fetchProcurementBuyer('4364446', 2025)
    // As the server's seed carries it: Maps and Sets included.
    const serialised = JSON.stringify(profile, (_key, value: unknown) => (value instanceof Map || value instanceof Set ? [...value] : value))
    expect(serialised).not.toContain(person)
    expect(serialised).not.toContain('ION POPESCU')
    // Kept as unnamed suppliers, the rankings' shares whole.
    expect(profile.directSuppliers?.rows[profile.directSuppliers.rows.length - 1]).toMatchObject({ displayKind: null, displayName: null, count: 3 })
    expect(profile.awardSuppliers.rows[0]).toMatchObject({ displayKind: null, displayName: null })
    // Never sent on: no years read for it.
    expect(JSON.stringify(callOf('ProcurementBuyerExtras')?.[1])).not.toContain(person)
  })

  it('reads every month since 2018 for the grid, whatever the period, and keeps the period’s twelve apart', async () => {
    answer({ ...otopeni(), directSpanValue: series({ '2019-03': '100', '2025-12': '4000000', '2026-02': '50' }), directSpanCount: series({ '2019-03': '1', '2026-01': '3' }) }, () => Promise.resolve(extras()))
    const profile = await fetchProcurementBuyer('4364446', 2025)
    const figures = callOf('ProcurementBuyerFigures')?.[1] ?? {}
    expect(figures.directSpanValue).toEqual({ authorityCui: '4364446', grain: 'direct_acquisition', from: '2018-01', to: '2026-12' })
    expect(figures.directSpanCount).toEqual(figures.directSpanValue)
    expect(profile.directMonthsAll).toEqual([
      { month: '2019-03', value: 100, count: 1 },
      { month: '2025-12', value: 4_000_000, count: null },
      { month: '2026-01', value: null, count: 3 },
      { month: '2026-02', value: 50, count: null },
    ])
    // The period's own months stay its twelve.
    expect(profile.directMonths.map((month) => month.month)[0]).toBe('2025-01')
  })

  it('reads the firms per year in a request of its own, through SEAP’s cutoff, never marking the profile partial', async () => {
    answer({ ...otopeni(), firmsByYear: series({ '2020': '61', '2019': '50', '2026': null }) }, () => Promise.resolve(extras()))
    const profile = await fetchProcurementBuyer('4364446', 2025)
    const call = callOf('ProcurementBuyerFirmYears')
    expect(Object.keys(call?.[1] ?? {})).toEqual(['firmsByYear'])
    // A distinct count cannot be cut after the read: the year in progress stops at the cutoff month.
    expect(call?.[1].firmsByYear).toEqual({ authorityCui: '4364446', grain: 'direct_acquisition', from: '2018-01', to: '2026-02' })
    expect(call?.[0]).toContain('firmsByYear: procurementSeries(scope: $firmsByYear, bucket: year, measure: distinctSuppliers)')
    expect(profile.firmsByYear).toEqual([
      { year: 2019, count: 50 },
      { year: 2020, count: 61 },
    ])
    expect(profile.partial).toBe(false)
  })

  it.each([
    ['failed', () => Promise.reject(new Error('down'))],
    ['malformed', () => Promise.resolve({ firmsByYear: 'nonsense' })],
  ])('leaves the firms per year out when their read %s, the profile whole', async (_case, firms) => {
    answer(otopeni(), () => Promise.resolve(extras()))
    const answered = graphqlQuery.getMockImplementation()!
    graphqlQuery.mockImplementation((query: string, variables: unknown, options: { readonly operationName: string }) =>
      options.operationName === 'ProcurementBuyerFirmYears' ? firms() : answered(query, variables, options),
    )
    expect(await fetchProcurementBuyer('4364446', 2025)).toMatchObject({ firmsByYear: null, partial: false })
  })

  it('gives the firms per year their own short deadline: a read that hangs leaves a whole profile, long before the caller’s', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    vi.setSystemTime(new Date('2026-09-27T10:00:00Z'))
    answer(otopeni(), () => Promise.resolve(extras()))
    const answered = graphqlQuery.getMockImplementation()!
    let aborted: unknown = null
    graphqlQuery.mockImplementation((query: string, variables: unknown, options: { readonly operationName: string; readonly signal?: AbortSignal }) =>
      options.operationName === 'ProcurementBuyerFirmYears'
        ? new Promise((_, reject) => options.signal?.addEventListener('abort', () => reject((aborted = options.signal?.reason))))
        : answered(query, variables, options),
    )
    const caller = new AbortController()
    const read = fetchProcurementBuyer('4364446', 2025, caller.signal)
    await vi.advanceTimersByTimeAsync(2_500)
    expect(await read).toMatchObject({ firmsByYear: null, partial: false })
    expect((aborted as { readonly name?: string } | null)?.name).toBe('TimeoutError')
    expect(caller.signal.aborted).toBe(false)
  })

  it('reads no share of the county: the page shows none, and the follow-up stands without it', async () => {
    answer(otopeni(), () => Promise.resolve({ ...extras(), county: undefined }))
    const profile = await fetchProcurementBuyer('4364446', 2025)
    expect(graphqlQuery.mock.calls.filter((call) => (call[2] as { readonly operationName: string }).operationName === 'ProcurementBuyerExtras')).toHaveLength(1)
    expect(callOf('ProcurementBuyerExtras')?.[1]).not.toHaveProperty('county')
    expect(profile).toMatchObject({ partial: false, countyShare: null, supplierYears: [{ cui: '9813902' }] })
  })

  it('starts the years at 2018 when the API serves no earlier floor, and keeps direct purchases from 2018 on', async () => {
    cutoffRead.mockResolvedValue({ ...CUTOFF, contractFloor: '2021-01-01' } as Cutoff)
    answer({ ...otopeni(), awardYearsCount: series({ '2017': '3', '2018': '9', '2025': '12' }) }, () => Promise.resolve(extras()))
    const profile = await fetchProcurementBuyer('4364446', 2025)
    expect(profile).toMatchObject({ directPublished: true, firstYear: 2018, direct: { count: 293 } })
    expect(profile.awardYears.map((point) => point.year)).toEqual([2018, 2025])
  })

  it('stands without the budget platform: a failed identity read names the buyer by its label, and is not kept', async () => {
    const raw = otopeni()
    graphqlQuery.mockImplementation((_query: string, _variables: unknown, options: { readonly operationName: string }) => {
      if (options.operationName === 'ProcurementBuyerIdentity') return Promise.reject(new Error('budget database down'))
      if (options.operationName === 'ProcurementBuyerExtras') return Promise.resolve(extras())
      const { entity: _entity, ...rest } = raw
      return Promise.resolve(rest)
    })
    const profile = await fetchProcurementBuyer('4364446', 2025)
    // Served, never kept: the next visit reads the identity again.
    expect(profile).toMatchObject({ partial: true, namesUnread: false, county: null })
    expect(profile.identity).toMatchObject({ name: 'Orasul Otopeni', entityType: null, hasBudget: false })
    expect(profile.directSuppliers?.rows[0]?.displayName).toBe('Upper Level SRL')
  })

  it.each([
    ['the budget platform fails and the label names nothing', true, false, true],
    ['the label’s read fails and the budget platform has no record', false, true, true],
    ['both answer that nothing names it', false, false, undefined],
  ])('says the name was not read when %s', async (_when, identityFails, labelFails, nameUnread) => {
    const { entity: _entity, ...raw } = otopeni()
    graphqlQuery.mockImplementation((_query: string, _variables: unknown, options: { readonly operationName: string }) => {
      if (options.operationName === 'ProcurementBuyerIdentity') return identityFails ? Promise.reject(new Error('budget database down')) : Promise.resolve({ entity: null })
      if (options.operationName === 'ProcurementBuyerExtras') return labelFails ? Promise.reject(new Error('down')) : Promise.resolve({ ...extras(), labels: [{ cui: '4364446', canonicalName: null, status: 'placeholder' }] })
      return Promise.resolve(raw)
    })
    const profile = await fetchProcurementBuyer('4364446', 2025)
    expect(profile.identity.name).toBe('4364446')
    expect(profile.nameUnread).toBe(nameUnread)
  })

  describe('a buyer no register names (owner, 25 December 2026)', () => {
    /** Neither the budget platform nor the label names it; the contract awards answer `summary`. */
    function unnamed(summary: () => Promise<unknown>, record: unknown = null) {
      const { entity: _entity, ...raw } = otopeni()
      graphqlQuery.mockImplementation((_query: string, _variables: unknown, options: { readonly operationName: string }) => {
        if (options.operationName === 'ProcurementBuyerIdentity') return Promise.resolve({ entity: record })
        if (options.operationName === 'ProcurementBuyerExtras') return Promise.resolve({ ...extras(), labels: [{ cui: '4364446', canonicalName: null, status: 'placeholder' }] })
        if (options.operationName === 'ProcurementBuyerSeapName') return summary()
        return Promise.resolve(raw)
      })
      return fetchProcurementBuyer('4364446', 2025)
    }
    const named = (name: string | null, nameSource: string | null) => () => Promise.resolve({ summary: { buyer: { fiscalCode: '4364446', displayKind: 'authority', name, nameSource } } })

    it('takes the name SEAP gives, in reading case, and says where it is from', async () => {
      const profile = await unnamed(named('ASOCIATIA DE DEZVOLTARE ECONEAMT', 'portal'))
      expect(profile.identity).toMatchObject({ name: 'Asociatia de Dezvoltare Econeamt', nameFromSeap: true })
      expect(callOf('ProcurementBuyerSeapName')?.[1]).toEqual({ buyerFiscalCode: '4364446' })
    })

    it('takes it also where the budget platform’s record is named by the code itself, as dev serves these buyers', async () => {
      const record = { cui: '4364446', organization: { name: '4364446' }, reference: null, territory: null, budget: null }
      const profile = await unnamed(named('ASOCIATIA DE DEZVOLTARE ECONEAMT', 'portal'), record)
      expect(profile.identity).toMatchObject({ name: 'Asociatia de Dezvoltare Econeamt', nameFromSeap: true })
    })

    it.each([
      ['SEAP answers the code itself', named('4364446', null), false],
      ['SEAP has no name either', named(null, null), false],
      ['the read fails: served, never kept', () => Promise.reject(new Error('down')), true],
    ])('keeps the code when %s', async (_when, summary, partial) => {
      const profile = await unnamed(summary)
      expect(profile.identity.name).toBe('4364446')
      expect(profile.identity).not.toHaveProperty('nameFromSeap')
      expect(profile.partial).toBe(partial)
    })

    it('is not asked for a buyer that has a name', async () => {
      answer(otopeni(), () => Promise.resolve(extras()))
      expect((await fetchProcurementBuyer('4364446', 2025)).identity).not.toHaveProperty('nameFromSeap')
      expect(callOf('ProcurementBuyerSeapName')).toBeUndefined()
    })
  })

  it('reads the year in progress through the cutoff month, compared with nothing, its county likewise', async () => {
    cutoffRead.mockResolvedValue({ direct: '2026-06', contract: '2026-05' })
    answer(otopeni(), () => Promise.resolve(extras()))
    const profile = await fetchProcurementBuyer('4364446', 2026)
    const figures = callOf('ProcurementBuyerFigures')?.[1] ?? {}
    expect(figures.direct).toEqual({ authorityCui: '4364446', from: '2026-01', to: '2026-05', grain: 'direct_acquisition' })
    expect(figures).not.toHaveProperty('directPrev')
    // The population of a year in progress is the last complete year's.
    expect(callOf('ProcurementBuyerIdentity')?.[1]).toEqual({ entityCui: '4364446', populationYear: 2025 })
    expect(profile).toMatchObject({ period: { kind: 'year', year: 2026, through: '2026-05' }, directPrev: null, partial: false })
  })

  it('cuts the chart’s year in progress where the page’s reads stop: at the earlier population’s cutoff', async () => {
    cutoffRead.mockResolvedValue({ direct: '2026-03', contract: '2026-02' })
    answer(otopeni(), () => Promise.resolve(extras()))
    const profile = await fetchProcurementBuyer('4364446', 2026)
    // March's direct purchases are past the page's month: one date, one total.
    expect(profile).toMatchObject({ period: { through: '2026-02' }, cutoff: { direct: '2026-02', contract: '2026-02' }, partYear: 2026 })
    expect(profile.directYears.find((point) => point.year === 2026)).toEqual({ year: 2026, value: 2_000_000, count: 40 })
  })

  it('keeps a column for the year in progress with contracts and no direct purchase', async () => {
    const raw = { ...otopeni(), directYearsValue: series({ '2025': '36404736.58' }), directYearsCount: series({ '2025': '293' }), directPartValue: series({}), directPartCount: series({}) }
    answer({ ...raw, awardYearsCount: series({ '2025': '12', '2026': '2' }), awardPartCount: series({ '2026-01': '2' }) }, () => Promise.resolve(extras()))
    const profile = await fetchProcurementBuyer('4364446', 2025)
    expect(profile.partYear).toBe(2026)
    expect(profile.awardYears.find((point) => point.year === 2026)).toMatchObject({ count: 2 })
  })

  it('goes partial when the cutoff cannot be read, whatever the year: the chart’s year in progress hangs on it', async () => {
    cutoffRead.mockRejectedValue(new Error('down'))
    answer(otopeni(), () => Promise.resolve(extras()))
    expect(await fetchProcurementBuyer('4364446', 2025)).toMatchObject({ partial: true, cutoff: { direct: null, contract: null } })
    graphqlQuery.mockClear()
    answer(otopeni(), () => Promise.resolve(extras()))
    // The year in progress is read so far, with no date to say.
    expect(await fetchProcurementBuyer('4364446', 2026)).toMatchObject({ partial: true, period: { kind: 'year', year: 2026, through: null } })
    expect(callOf('ProcurementBuyerFigures')?.[1].direct).toEqual({ authorityCui: '4364446', year: 2026, grain: 'direct_acquisition' })
  })

  it('reads the last twelve months through the cutoff, against the twelve before, by month across the two years', async () => {
    cutoffRead.mockResolvedValue({ direct: '2026-06', contract: '2026-05' })
    answer({ ...otopeni(), directMonthsValue: series({ '2025-06': '1000000', '2025-12': '4000000', '2026-05': '500000' }) }, () => Promise.resolve(extras()))
    const profile = await fetchProcurementBuyer('4364446', 'recent')
    const figures = callOf('ProcurementBuyerFigures')?.[1] ?? {}
    expect(figures.direct).toEqual({ authorityCui: '4364446', from: '2025-06', to: '2026-05', grain: 'direct_acquisition' })
    expect(figures.directPrev).toEqual({ authorityCui: '4364446', from: '2024-06', to: '2025-05', grain: 'direct_acquisition' })
    // Distinct firms over the whole window: two calendar years' counts would not add up.
    expect(figures.directSellers).toEqual({ authorityCui: '4364446', from: '2025-06', to: '2026-05', grain: 'direct_acquisition' })
    expect(callOf('ProcurementBuyerFigures')?.[0]).toContain('directSellers: procurementConcentration(scope: $directSellers, basis: value) { supplierCount top1Share top5Share meta { disclosureKey } }')
    expect(profile).toMatchObject({ period: { kind: 'recent', year: 2026, from: '2025-06', through: '2026-05' }, partial: false })
    expect(profile.directPrev).not.toBeNull()
    expect(profile.directMonths.map((month) => month.month)).toEqual(['2025-06', '2025-07', '2025-08', '2025-09', '2025-10', '2025-11', '2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05'])
    expect(profile.directMonths[6]).toMatchObject({ month: '2025-12', value: 4_000_000 })
  })

  it('describes the last complete year, partial, when the last twelve months cannot be told', async () => {
    cutoffRead.mockRejectedValue(new Error('down'))
    answer(otopeni(), () => Promise.resolve(extras()))
    expect(await fetchProcurementBuyer('4364446', 'recent')).toMatchObject({ period: { kind: 'year', year: 2025 }, partial: true })
    // A read that tells no month is no cutoff either: never kept, never cached.
    cutoffRead.mockResolvedValue({ direct: null, contract: null })
    answer(otopeni(), () => Promise.resolve(extras()))
    expect(await fetchProcurementBuyer('4364446', 'recent')).toMatchObject({ period: { kind: 'year', year: 2025 }, partial: true })
    // Its population is the last complete year's, read before the cutoff lands.
    expect(callOf('ProcurementBuyerIdentity')?.[1]).toEqual({ entityCui: '4364446', populationYear: 2025 })
  })

  describe('on the server, where a page has a limit', () => {
    const realWindow = globalThis.window
    beforeEach(() => {
      Reflect.deleteProperty(globalThis, 'window')
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2026-09-27T10:00:00Z'))
    })
    afterEach(() => {
      Object.defineProperty(globalThis, 'window', { value: realWindow, configurable: true, writable: true })
    })
    /** The API with one read that never answers until it is stopped. */
    const lateFor = (operationName: string) => {
      const answered = graphqlQuery.getMockImplementation()!
      graphqlQuery.mockImplementation((query: string, variables: unknown, options: { readonly operationName: string; readonly signal?: AbortSignal }) =>
        options.operationName === operationName
          ? new Promise((_resolve, reject) => options.signal?.addEventListener('abort', () => reject(options.signal?.reason), { once: true }))
          : answered(query, variables, options),
      )
    }

    it.each([
      ['ProcurementBuyerIdentity', 'Orasul Otopeni'],
      ['ProcurementBuyerExtras', 'Orașul Otopeni'],
    ])('a late %s costs the page its answer, not the page', async (operationName, name) => {
      answer(otopeni(), () => Promise.resolve(extras()))
      lateFor(operationName)
      const reading = fetchProcurementBuyer('4364446', 2025, withDeadline(undefined, 6_000))
      await vi.advanceTimersByTimeAsync(3_000)
      const profile = await reading
      expect(profile).toMatchObject({ identity: { name }, partial: true, direct: { count: 293 } })
      expect(profile).not.toHaveProperty('nameUnread')
    })

    it('a late cutoff costs the page its last twelve months, not the time its other reads need', async () => {
      answer(otopeni(), () => Promise.resolve(extras()))
      cutoffRead.mockImplementation(() => new Promise(() => undefined))
      const reading = fetchProcurementBuyer('4364446', 'recent', withDeadline(undefined, 6_000))
      await vi.advanceTimersByTimeAsync(3_000)
      expect(await reading).toMatchObject({ identity: { name: 'Orașul Otopeni' }, period: { kind: 'year', year: 2025 }, partial: true })
    })

    it('waits as long as the page itself for the label, when it alone can name the buyer', async () => {
      const { entity: _entity, ...raw } = otopeni()
      answer(raw, () => new Promise((resolve) => setTimeout(() => resolve(extras()), 5_000)))
      const reading = fetchProcurementBuyer('4364446', 2025, withDeadline(undefined, 6_000))
      await vi.advanceTimersByTimeAsync(5_100)
      expect((await reading).identity.name).toBe('Orasul Otopeni')
    })

    it.each(['ProcurementBuyerKeys', 'ProcurementBuyerFigures', 'ProcurementBuyerCategories', 'ProcurementBuyerFrameworks'])(
      'says who the buyer is when %s cannot be read, by its budget record alone: a label is no sign of a buyer',
      async (operationName) => {
        for (const [raw, name] of [[otopeni(), 'Orașul Otopeni'], [{ ...otopeni(), entity: null }, null]] as const) {
          answer(raw, () => Promise.resolve(extras()))
          const answered = graphqlQuery.getMockImplementation()!
          graphqlQuery.mockImplementation((query: string, variables: unknown, options: { readonly operationName: string }) =>
            options.operationName === operationName ? Promise.reject(new Error('down')) : answered(query, variables, options),
          )
          let who: Promise<string | null> = Promise.resolve(null)
          await expect(fetchProcurementBuyer('4364446', 2025, withDeadline(undefined, 6_000), (reading) => (who = reading))).rejects.toThrow('down')
          await expect(who).resolves.toBe(name)
        }
      },
    )

    it('says nobody named the buyer when nothing did', async () => {
      answer({ ...otopeni(), entity: null }, () => Promise.resolve({ ...extras(), labels: [] }))
      let who: Promise<string | null> = Promise.resolve('x')
      await fetchProcurementBuyer('4364446', 2025, undefined, (reading) => (who = reading))
      await expect(who).resolves.toBeNull()
    })
  })

  it('reads the follow-up once more, then shows CUIs rather than failing the page', async () => {
    answer(otopeni(), () => Promise.reject(new Error('down')), () => Promise.reject(new Error('down')))
    const profile = await fetchProcurementBuyer('4364446', 2025)
    expect(graphqlQuery).toHaveBeenCalledTimes(8)
    expect(profile).toMatchObject({ partial: true, namesUnread: true, supplierYears: [], countyShare: null })
    expect(profile.names.size).toBe(0)
  })

  it('fails when the reader left, instead of settling for a partial page', async () => {
    const controller = new AbortController()
    answer(otopeni(), () => {
      controller.abort()
      return Promise.reject(new Error('aborted'))
    })
    await expect(fetchProcurementBuyer('4364446', 2025, controller.signal)).rejects.toThrow('aborted')
  })

  it('leaves no rejection unhandled when the reader leaves while the last twelve months wait for the cutoff', async () => {
    const unhandled = vi.fn()
    process.on('unhandledRejection', unhandled)
    const controller = new AbortController()
    let release: () => void = () => undefined
    cutoffRead.mockReturnValue(new Promise<Cutoff>((resolve) => (release = () => resolve(CUTOFF))))
    // Every request settles only when the reader leaves, as a fetch with its signal does.
    graphqlQuery.mockImplementation((_query: string, _variables: unknown, options: { readonly signal?: AbortSignal }) => new Promise((_resolve, reject) => options.signal?.addEventListener('abort', () => reject(options.signal?.reason), { once: true })))
    const read = fetchProcurementBuyer('4364446', 'recent', controller.signal)
    controller.abort()
    await expect(read).rejects.toBeDefined()
    await new Promise((resolve) => setTimeout(resolve, 0))
    process.off('unhandledRejection', unhandled)
    release()
    expect(unhandled).not.toHaveBeenCalled()
  })
})

describe('fetchProcurementBuyer, a reader leaving a complete year', () => {
  afterEach(() => {
    release.slow = false
  })

  it('leaves no rejection unhandled when the reader leaves while the release status is read', async () => {
    const unhandled = vi.fn()
    process.on('unhandledRejection', unhandled)
    release.slow = true
    const controller = new AbortController()
    cutoffRead.mockReturnValue(new Promise<Cutoff>(() => undefined))
    graphqlQuery.mockImplementation((_query: string, _variables: unknown, options: { readonly signal?: AbortSignal }) => new Promise((_resolve, reject) => options.signal?.addEventListener('abort', () => reject(options.signal?.reason), { once: true })))
    const read = fetchProcurementBuyer('4364446', 2025, controller.signal).then(
      () => 'read',
      () => 'left',
    )
    controller.abort()
    await new Promise((resolve) => setTimeout(resolve, 20))
    await expect(read).resolves.toBe('left')
    process.off('unhandledRejection', unhandled)
    expect(unhandled).not.toHaveBeenCalled()
  })
})

describe('fetchProcurementBuyerDirectCategories', () => {
  beforeEach(() => {
    graphqlQuery.mockReset()
  })

  const levels = ['directDivisions', 'directGroups', 'directClasses', 'directCategories']
  /** Every level answered, with no bucket: the API's confirmed none. */
  const servedEmpty = (answerability = 'served') => Object.fromEntries(levels.map((alias) => [alias, [{ rankedBy: 'value', buckets: [], meta: { answerability, disclosureKey: 'k1' } }]]))

  it('reads the four direct-purchase CPV levels for the profile’s own period, in a request of their own', async () => {
    graphqlQuery.mockResolvedValue({
      ...servedEmpty(),
      directDivisions: [{ rankedBy: 'value', buckets: [{ key: '45000000', kind: 'top', recordCount: '13', valueSum: '8200000', withValueCount: '13', shareOfScope: '1' }], meta: { answerability: 'served', disclosureKey: 'k1' } }],
    })
    const rows = await fetchProcurementBuyerDirectCategories('4364446', { kind: 'year', year: 2025, from: '2025-01', through: null })
    const [query, variables, options] = graphqlQuery.mock.calls[0] as [string, Record<string, unknown>, { readonly operationName: string }]
    expect(graphqlQuery).toHaveBeenCalledTimes(1)
    expect(options.operationName).toBe('ProcurementBuyerDirectCategories')
    expect(Object.keys(variables).sort()).toEqual([...levels].sort())
    expect(variables.directClasses).toEqual({ authorityCui: '4364446', year: 2025, grain: 'direct_acquisition' })
    expect(query).toContain('directClasses: procurementBreakdown(scope: $directClasses, dimension: cpvClass, topN: 100, rankBy: value)')
    expect(query).toContain('meta { answerability disclosureKey }')
    expect(query).not.toContain('awards')
    expect(rows).toEqual([expect.objectContaining({ value: 8_200_000, count: 13 })])
  })

  it('reads a period that stops at the cutoff through its month, as the profile did', async () => {
    graphqlQuery.mockResolvedValue(servedEmpty())
    await fetchProcurementBuyerDirectCategories('4364446', { kind: 'recent', year: 2026, from: '2025-06', through: '2026-05' })
    const variables = graphqlQuery.mock.calls[0]?.[1] as Record<string, unknown>
    expect(variables.directDivisions).toEqual({ authorityCui: '4364446', from: '2025-06', to: '2026-05', grain: 'direct_acquisition' })
    await fetchProcurementBuyerDirectCategories('4364446', { kind: 'year', year: 2026, from: '2026-01', through: '2026-05' })
    expect((graphqlQuery.mock.calls[1]?.[1] as Record<string, unknown>).directDivisions).toMatchObject({ from: '2026-01', to: '2026-05' })
  })

  it('answers a confirmed none as no rows, and a level the API abstained on, or left out, as no answer', async () => {
    const period = { kind: 'year', year: 2025, from: '2025-01', through: null } as const
    graphqlQuery.mockResolvedValue(servedEmpty())
    await expect(fetchProcurementBuyerDirectCategories('4364446', period)).resolves.toEqual([])
    graphqlQuery.mockResolvedValue(servedEmpty('degraded'))
    await expect(fetchProcurementBuyerDirectCategories('4364446', period)).resolves.toEqual([])
    // The gate shut after the profile loaded: empty buckets, no GraphQL error — not „none".
    graphqlQuery.mockResolvedValue({ ...servedEmpty(), directClasses: [{ rankedBy: 'count', buckets: [], meta: { answerability: 'abstained', disclosureKey: null } }] })
    await expect(fetchProcurementBuyerDirectCategories('4364446', period)).rejects.toThrow('not answered')
    const { directGroups: _left, ...missing } = servedEmpty()
    graphqlQuery.mockResolvedValue(missing)
    await expect(fetchProcurementBuyerDirectCategories('4364446', period)).rejects.toThrow('not answered')
    graphqlQuery.mockResolvedValue({ ...servedEmpty(), directDivisions: [] })
    await expect(fetchProcurementBuyerDirectCategories('4364446', period)).rejects.toThrow('not answered')
    // No verdict is no answer either.
    graphqlQuery.mockResolvedValue({ ...servedEmpty(), directGroups: [{ rankedBy: 'value', buckets: [] }] })
    await expect(fetchProcurementBuyerDirectCategories('4364446', period)).rejects.toThrow('not answered')
    graphqlQuery.mockResolvedValue({ ...servedEmpty(), directGroups: [{ rankedBy: 'value', buckets: [], meta: { answerability: null, disclosureKey: null } }] })
    await expect(fetchProcurementBuyerDirectCategories('4364446', period)).rejects.toThrow('not answered')
  })

  it('fails with the API, never answering a failed read as no purchases', async () => {
    graphqlQuery.mockRejectedValue(new Error('Internal server error'))
    await expect(fetchProcurementBuyerDirectCategories('4364446', { kind: 'year', year: 2025, from: '2025-01', through: null })).rejects.toThrow('Internal server error')
  })
})

describe('fetchProcurementBuyerRecords', () => {
  // A block body: a hook that returns a function (mockReset returns the mock) has it called as its teardown.
  beforeEach(() => {
    graphqlQuery.mockReset()
    cutoffRead.mockReset()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-09-27T10:00:00Z'))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('reads the year in progress through the cutoff’s last day, and fails without the cutoff rather than run past it', async () => {
    graphqlQuery.mockResolvedValue({ l: { meta: { disclosureKey: 'off' }, items: [] } })
    cutoffRead.mockResolvedValue({ direct: '2026-06', contract: '2026-05' })
    await fetchProcurementBuyerRecords('4364446', 2026, 8)
    const scopes = graphqlQuery.mock.calls.map(([, variables]) => (variables as { s?: Record<string, unknown> }).s).filter(Boolean)
    expect(scopes).toContainEqual({ authorityCui: '4364446', from: '2026-01', to: '2026-05', grain: 'direct_acquisition' })
    cutoffRead.mockRejectedValue(new Error('down'))
    await expect(fetchProcurementBuyerRecords('4364446', 2026, 8)).rejects.toThrow('down')
    // A complete year needs no cutoff.
    await expect(fetchProcurementBuyerRecords('4364446', 2025, 8)).resolves.toBeDefined()
    // The last twelve months likewise: their first day to the cutoff's last.
    cutoffRead.mockResolvedValue({ direct: '2026-06', contract: '2026-05' })
    graphqlQuery.mockClear()
    await fetchProcurementBuyerRecords('4364446', 'recent', 8)
    const recent = graphqlQuery.mock.calls.map(([, variables]) => (variables as { s?: Record<string, unknown> }).s).filter(Boolean)
    expect(recent).toContainEqual({ authorityCui: '4364446', from: '2025-06', to: '2026-05', grain: 'direct_acquisition' })
  })

  it('reads the year’s largest direct purchases for the buyer, dating a purchase by its finalization, and no contracts', async () => {
    const party = (cui: string, name: string) => ({ cui, name, displayName: null })
    graphqlQuery.mockImplementation((query: string) =>
      Promise.resolve(
        query.includes('procurementContracts')
          ? {
              procurementContracts: {
                items: [
                  { id: 'c1', contractNo: '7', contractDate: '2025-04-15', title: null, cpvCode: '45214200', authority: party('4364446', 'ORASUL OTOPENI'), supplier: party('16634489', 'CONSTRUCT & ACTING SRL'), value: { valueAccepted: true, valueRonComparable: '9610000' } },
                ],
              },
            }
          : {
              l: {
                meta: { disclosureKey: 'off' },
                items: [
                  { id: 'd1', date: '2025-06-02', title: 'LUCRARI DE AMENAJARE PARC', cpvLabel: null, authority: party('4364446', 'ORASUL OTOPENI'), supplier: { ...party('30153499', 'UPPER LEVEL SRL'), displayKind: 'company' }, valueRon: '899000' },
                ],
              },
            },
      ),
    )
    const records = await fetchProcurementBuyerRecords('4364446', 2025, 8)
    // The largest contracts are the contract awards' list by value: no legacy contracts read, which nothing showed.
    expect(graphqlQuery.mock.calls.some(([query]) => String(query).includes('procurementContracts'))).toBe(false)
    expect(graphqlQuery.mock.calls.map(([, variables]) => (variables as { s?: unknown }).s)).toContainEqual({ authorityCui: '4364446', year: 2025, grain: 'direct_acquisition' })
    expect(records).not.toHaveProperty('contracts')
    expect(records.direct[0]).toMatchObject({ id: 'd1', date: '2025-06-02', title: 'Lucrari de amenajare parc', value: 899_000 })
  })
  it('keeps no 13-digit supplier code in the records it lists, whatever kind the API served it under', async () => {
    const person = '1809901221140'
    graphqlQuery.mockImplementation((query: string) =>
      Promise.resolve(
        query.includes('procurementContracts')
          ? { procurementContracts: { items: [] } }
          : {
              l: {
                meta: { disclosureKey: 'off' },
                items: [
                  { id: 'd1', date: '2025-06-02', title: 'X', cpvLabel: null, authority: { cui: '4364446', name: 'ORASUL OTOPENI', displayName: null }, supplier: { cui: person, name: null, displayName: null, displayKind: 'code_only' }, valueRon: '899000' },
                ],
              },
            },
      ),
    )
    const records = await fetchProcurementBuyerRecords('4364446', 2025, 8)
    expect(JSON.stringify(records)).not.toContain(person)
    expect(records.direct[0]?.winners).toEqual([{ cui: null, name: '', withheld: true }])
  })

  it('reads no direct purchase for a year before 2018, which has contract awards only', async () => {
    graphqlQuery.mockResolvedValue({ procurementContracts: { items: [] } })
    const records = await fetchProcurementBuyerRecords('4364446', 2017, 8)
    expect(records.direct).toEqual([])
    expect(graphqlQuery.mock.calls.map(([, variables]) => (variables as { s?: unknown }).s).filter(Boolean)).toEqual([])
  })

  it('lists the direct purchases whatever the legacy contracts would answer: none is asked', async () => {
    const direct = { l: { meta: { disclosureKey: 'off' }, items: [{ id: 'd1', date: '2025-06-02', title: 'X', cpvLabel: null, authority: { cui: '4364446', name: 'ORASUL OTOPENI', displayName: null }, supplier: { cui: '30153499', name: 'UPPER LEVEL SRL', displayName: null, displayKind: 'company' }, valueRon: '899000' }] } }
    // A legacy contracts read that hangs or fails would have held back, or thrown away, the direct purchases.
    graphqlQuery.mockImplementation((query: string) => (query.includes('procurementContracts') ? new Promise(() => undefined) : Promise.resolve(direct)))
    const records = await fetchProcurementBuyerRecords('4364446', 2025, 8)
    expect(records.direct.map((record) => record.id)).toEqual(['d1'])
  })
})
