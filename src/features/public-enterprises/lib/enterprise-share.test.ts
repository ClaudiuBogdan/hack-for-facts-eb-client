import { describe, expect, it } from 'vitest'
import { companyProfile, financialYear } from '@/features/private-companies/lib/company-profile.fixture'
import { mockRegistryEvidence } from '@/features/private-companies/mocks/fixtures/registry'
import type { PrivateCompanyProfile } from '@/schemas/private-company'
import type { PublicEnterpriseProfile } from '@/schemas/public-enterprise-profile'
import { enterpriseShare, isInBusiness } from './enterprise-share'

const NOW = new Date('2026-12-24T12:00:00Z')
const registry = (statusCodes: readonly string[], more: Partial<Parameters<typeof mockRegistryEvidence>[0]> = {}) =>
  mockRegistryEvidence({ identifier: 'J12/3094/2007', legalForm: 'SA', recordedDate: '2007-11-26', countyCode: 'CJ', uatSirutaCode: '55384', statusCodes: [...statusCodes], ...more })
const year = (fiscalYear: number, turnover: number, netProfit: number, netLoss = 0) => financialYear(fiscalYear, { turnover, netProfit, netLoss, employees: 10 })
/** An invented enterprise with invented figures, and an invented authority. */
const company = (changes: Partial<PrivateCompanyProfile> = {}): PrivateCompanyProfile =>
  companyProfile({ cui: '22202108', legalName: 'EXEMPLU DE TEST SA', legalForm: 'SA', registry: registry(['1048']), financials: [year(2024, 900_000, 5_000), year(2025, 1_000_000, 0, 250_000)], ...changes })
const profile = (changes: Partial<PublicEnterpriseProfile> = {}): PublicEnterpriseProfile => ({
  cui: '22202108', isCurrentMember: true, currentFamilies: ['s1001'], organization: { name: 'EXEMPLU DE TEST SA' },
  registryObservations: [{ sourceFamily: 'amepip_company_year', observedYear: 2023, statusRaw: 'întrerupere temporară de activitate', sourceUrl: null }, { sourceFamily: 'amepip_company_year', observedYear: 2024, statusRaw: 'funcţiune', sourceUrl: null }, { sourceFamily: 's1001', observedYear: null, statusRaw: 'ACTIV', sourceUrl: null }],
  authorityEdges: [{ sourceFamily: 's1001', authorityCui: '10', authorityName: 'CONSILIUL LOCAL EXEMPLU', authorityLevel: 'local', enterpriseStatusRaw: 'ACTIV' }],
  sources: (['amepip', 's1001', 'json_apt'] as const).map((family) => ({ family, laneStatus: 'available', observedAt: null, sourceLastModifiedAt: null, sourceUrl: null })),
  ...changes,
})
const share = (of: Partial<PublicEnterpriseProfile> = {}, firm: Partial<PrivateCompanyProfile> = {}) => enterpriseShare({ profile: profile(of), company: company(firm), now: NOW })
const observed = (sourceFamily: string, statusRaw: string | null, observedYear: number | null = null) => ({ registryObservations: [{ sourceFamily, observedYear, statusRaw, sourceUrl: null }] })
const edge = (sourceFamily: string, authorityCui: string | null) => ({ sourceFamily, authorityCui, authorityName: 'X', authorityLevel: 'local', enterpriseStatusRaw: null })

describe('isInBusiness: every source that speaks of the enterprise has it in business', () => {
  const inBusiness = (of: Partial<PublicEnterpriseProfile> = {}, firm: Partial<PrivateCompanyProfile> = {}) => isInBusiness(profile(of), company(firm))

  it('takes the register\'s codes of a firm\'s life, and lets pass only the notes that say nothing of its end', () => {
    expect(inBusiness()).toBe(true)
    // The mandate of its administrators or its auditors has expired, or the papers of its seat have; an appeal, an opposition, a complaint is noted.
    for (const note of ['2056', '2065', '2069', '2070', '2072', '2075', '2081', '2097', '2104', '2118', '2119', '2127']) expect(inBusiness({}, { registry: registry(['1048', note]) }), note).toBe(true)
    expect(inBusiness({}, { registry: registry(['1048', '2065', '2069']) })).toBe(true)
    // A decision to dissolve it, asked of the court or taken; to strike it off; a liquidator; a term that has run out; and a code nobody has named.
    for (const note of ['2077', '2139', '2091', '2093', '2060', '2078', '2037', '2055', '2062', '2090', '2134', '2086', '2045', '2098', '2068', '2999', '3001', '']) expect(inBusiness({}, { registry: registry(['1048', note]) }), note).toBe(false)
    // Struck off, insolvent, bankrupt, dissolved, wound up, suspended; a code nobody has named; beside „funcțiune" too.
    for (const code of ['1084', '1107', '1070', '1049', '1052', '1074', '1067']) {
      expect(inBusiness({}, { registry: registry([code]) }), code).toBe(false)
      expect(inBusiness({}, { registry: registry(['1048', code]) }), code).toBe(false)
    }
    expect(inBusiness({}, { registry: registry(['2065']) })).toBe(false)
    expect(inBusiness({}, { registry: registry([]) })).toBe(false)
    expect(inBusiness({}, { registry: registry(['1048'], { observationsTruncated: true }) })).toBe(false)
  })

  it('takes the word of ANAF\'s list, where it has one', () => {
    for (const [word, answer] of [['ACTIV', true], [' activ ', true], [null, true], ['', true], ['INACTIV', false], ['RADIAT', false]] as const) expect(inBusiness(observed('s1001', word)), String(word)).toBe(answer)
  })

  it('takes AMEPIP\'s word for its newest year', () => {
    expect(inBusiness(observed('amepip_company_year', 'funcţiune', 2024))).toBe(true)
    expect(inBusiness(observed('amepip_company_year', null, 2024))).toBe(true)
    for (const word of ['este sub incidenţa Legii nr. 85/2014, insolvenţă', 'întrerupere temporară de activitate', 'funcţiune, reorganizare - fuziune prin absorbţie']) expect(inBusiness(observed('amepip_company_year', word, 2024)), word).toBe(false)
  })

  it('takes no inactive taxpayer', () => {
    expect(inBusiness({}, { fiscal: { ...company().fiscal, inactive: true } })).toBe(false)
  })
})

describe('enterpriseShare: what a share picture may say of the enterprise', () => {
  it('has the sales of the latest year, what was left of them, and who alone controls it', () => {
    expect(share()).toMatchObject({ turnover: { shown: { year: 2025, turnover: 1_000_000 }, isLatest: true }, net: -250_000, authorityCui: '10' })
    expect(share({}, { financials: [year(2025, 1_000_000, 40_000)] })).toMatchObject({ net: 40_000 })
  })

  it('has nothing for an enterprise that is not in business, that no list holds any more, or whose sources were not all read', () => {
    expect(share({}, { registry: registry(['1070']) })).toBeNull()
    expect(share({ isCurrentMember: false })).toBeNull()
    expect(share({ sources: profile().sources.map((source) => (source.family === 's1001' ? { ...source, laneStatus: 'unavailable' } : source)) })).toBeNull()
    expect(enterpriseShare({ profile: null, company: company(), now: NOW })).toBeNull()
    expect(enterpriseShare({ profile: profile(), company: null, now: NOW })).toBeNull()
  })

  it('has nothing where the company\'s own page is closed, or its name is not written out', () => {
    expect(share({}, { registry: registry(['1048'], { legalPersonEligibility: 'unresolved' }) })).toBeNull()
    expect(share({}, { legalName: 'EX*** TEST' })).toBeNull()
  })

  it('has nothing without sales in the latest year, or where that year is older than two', () => {
    expect(share({}, { financials: [year(2024, 1_000_000, 5_000), year(2025, 0, 0, 5_000)] })).toBeNull()
    expect(share({}, { financials: [year(2024, 1_000_000, 5_000)] })).not.toBeNull()
    expect(share({}, { financials: [year(2023, 1_000_000, 5_000)] })).toBeNull()
  })

  it('has nothing where the result is not known, or larger than the sales: that wants an explanation', () => {
    expect(share({}, { financials: [financialYear(2025, { turnover: 1_000_000, employees: 1 })] })).toBeNull()
    expect(share({}, { financials: [year(2025, 1_000_000, 1_000_001)] })).toBeNull()
    expect(share({}, { financials: [year(2025, 1_000_000, 0, 1_000_001)] })).toBeNull()
    expect(share({}, { financials: [year(2025, 1_000_000, 0, 1_000_000)] })).toMatchObject({ net: -1_000_000 })
  })

  it('names no authority where the sources name two, or one without its code', () => {
    expect(share({ authorityEdges: [edge('s1001', '10'), edge('json_apt', '10')] })).toMatchObject({ authorityCui: '10' })
    expect(share({ authorityEdges: [edge('s1001', '10'), edge('a source the page does not know', '11')] })).toMatchObject({ authorityCui: '10' })
    for (const edges of [[edge('s1001', '10'), edge('json_apt', '11')], [edge('s1001', '10'), edge('json_apt', null)], []]) expect(share({ authorityEdges: edges })).toMatchObject({ authorityCui: null })
  })
})
