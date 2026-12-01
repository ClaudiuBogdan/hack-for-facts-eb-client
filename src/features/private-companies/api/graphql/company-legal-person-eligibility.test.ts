import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GraphQLRequestError, type GraphQLErrorEntry } from '@/lib/graphql/graphql-client'
import { isCompanyProfileOpen } from '../../seo/company-profile-access'
import { fetchPrivateCompanyProfileLive } from '../private-company-api.live'
import { COMPANY_PROFILE_QUERY, companyProfileDocuments } from './company-queries'
import { mapRegistryEvidence, type RawRegistryEnvelope, type RawRegistryEvidence } from './company-registry-graphql'

/**
 * The API's legal-person eligibility (personal-data, PRIV-GC4D): read with the profile, and the one switch that
 * opens a company's page to indexing, JSON-LD, markdown and agent tools. It fails closed: anything but an eligible
 * company in a published edition is closed, an API that does not know the field included.
 */

const transport = vi.hoisted(() => ({
  calls: [] as string[],
  answers: [] as Array<() => Promise<unknown>>,
}))

vi.mock('@/lib/graphql/graphql-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/graphql/graphql-client')>()
  return {
    ...actual,
    graphqlQuery: (document: string) => {
      transport.calls.push(document)
      const next = transport.answers.shift()
      return next ? next() : Promise.reject(new Error('no answer queued'))
    },
  }
})

beforeEach(() => {
  transport.calls = []
  transport.answers = []
})

const PUBLISHED: RawRegistryEnvelope = {
  source: 'onrc',
  state: 'PUBLISHED',
  editionId: '1',
  sourceSnapshotId: 'firme-2026-10-01',
  sourcePublishedAt: '2026-10-01',
  interpretationVersion: 'onrc-interp-v1',
  dimensionPolicyVersion: 'onrc-dim-v1',
  eligibilityPolicyVersion: 'public-legal-person-v1',
  publicationEpoch: '1',
  accessEpoch: '1',
  reason: null,
  scopeKey: 'onrc:published:1:1:1',
}

const value = (text: string) => ({ value: text, basis: 'SINGLE_OBSERVATION' })

function rawEvidence(eligibility?: unknown, envelope: RawRegistryEnvelope = PUBLISHED): RawRegistryEvidence {
  return {
    registry: envelope,
    cuiState: envelope.state === 'PUBLISHED' ? 'IN_EDITION' : envelope.state,
    profile: {
      legalForm: value('SRL'),
      recordedDate: value('2007-01-01'),
      countyCode: value('IF'),
      uatSirutaCode: value('179132'),
      statusCode: value('1048'),
      ...(eligibility === undefined ? {} : { legalPersonEligibility: eligibility }),
    },
    identifiers: [],
    observationsTruncated: false,
  } as RawRegistryEvidence
}

function rawCompany(eligibility?: unknown) {
  return {
    company: {
      cui: '22891860',
      orgId: '1001',
      name: 'FIRMA MOCK SRL',
      nameSource: 'ONRC_EDITION',
      legalForm: 'SRL',
      codInmatriculare: 'J2007000001400',
      registrationDate: '2007-01-01',
      registrationDatePresent: true,
      headlineStatus: { code: '1048', label: 'funcțiune' },
      registry: rawEvidence(eligibility),
      territory: null,
      address: { county: 'Ilfov' },
      fiscal: { vatPayer: true, declaredFiscallyInactive: false, mainCaenCode: '4711', mainCaenRev: null, asOf: '2026-09-20' },
      caenActivities: [],
      publicMoney: null,
      asOf: { onrc: '2026-09-30', anaf: '2026-09-20' },
    },
    companyFinancials: { years: [], trajectory: null },
  }
}

const rejection = (...messages: string[]) =>
  new GraphQLRequestError('GraphQL request failed: 400', { status: 400, graphQLErrors: messages.map((message): GraphQLErrorEntry => ({ message })) })

const ELIGIBILITY_UNKNOWN = 'Cannot query field "legalPersonEligibility" on type "CompanyRegistryCuiProfile".'
const SELECTION_UNKNOWN = 'Cannot query field "activitySelection" on type "Company".'

describe('legalPersonEligibility in the profile', () => {
  it('is asked with the profile, in the same document', () => {
    expect(COMPANY_PROFILE_QUERY).toContain('legalPersonEligibility')
  })

  it('maps the API value, and reads a missing or unknown one as unknown', () => {
    expect(mapRegistryEvidence(rawEvidence('ELIGIBLE')).profile?.legalPersonEligibility).toBe('eligible')
    expect(mapRegistryEvidence(rawEvidence('EXCLUDED')).profile?.legalPersonEligibility).toBe('excluded')
    expect(mapRegistryEvidence(rawEvidence('UNRESOLVED')).profile?.legalPersonEligibility).toBe('unresolved')
    expect(mapRegistryEvidence(rawEvidence()).profile?.legalPersonEligibility).toBeNull()
    expect(mapRegistryEvidence(rawEvidence('SOMETHING_NEW')).profile?.legalPersonEligibility).toBeNull()
  })
})

describe('isCompanyProfileOpen', () => {
  const registryOf = (eligibility?: unknown, envelope?: RawRegistryEnvelope) => ({ registry: mapRegistryEvidence(rawEvidence(eligibility, envelope)) })

  it('opens only an eligible company in a published edition', () => {
    expect(isCompanyProfileOpen(registryOf('ELIGIBLE'))).toBe(true)
  })

  it('stays closed on everything else', () => {
    expect(isCompanyProfileOpen(registryOf('EXCLUDED'))).toBe(false)
    expect(isCompanyProfileOpen(registryOf('UNRESOLVED'))).toBe(false)
    expect(isCompanyProfileOpen(registryOf())).toBe(false)
    expect(isCompanyProfileOpen(registryOf('ELIGIBLE', { ...PUBLISHED, state: 'WITHDRAWN', scopeKey: 'onrc:withdrawn' }))).toBe(false)
    expect(isCompanyProfileOpen({ registry: { ...mapRegistryEvidence(rawEvidence('ELIGIBLE')), profile: null } })).toBe(false)
    expect(isCompanyProfileOpen(null)).toBe(false)
    expect(isCompanyProfileOpen(undefined)).toBe(false)
  })
})

describe('an API that does not know the field', () => {
  it('retries without the eligibility field and reads closed', async () => {
    transport.answers.push(
      () => Promise.reject(rejection(ELIGIBILITY_UNKNOWN)),
      () => Promise.resolve(rawCompany()),
    )
    const profile = await fetchPrivateCompanyProfileLive('22891860')

    expect(transport.calls).toHaveLength(2)
    expect(transport.calls[1]).not.toContain('legalPersonEligibility')
    expect(profile?.cui).toBe('22891860')
    expect(isCompanyProfileOpen(profile)).toBe(false)
  })

  it('steps down to the older documents when the field is refused alongside older ones', async () => {
    transport.answers.push(
      () => Promise.reject(rejection(ELIGIBILITY_UNKNOWN, SELECTION_UNKNOWN)),
      () => Promise.reject(rejection(SELECTION_UNKNOWN)),
      () => Promise.resolve(rawCompany()),
    )
    const profile = await fetchPrivateCompanyProfileLive('22891860')

    expect(transport.calls.slice(1).every((document) => !document.includes('legalPersonEligibility'))).toBe(true)
    expect(transport.calls[2]).toBe(companyProfileDocuments(false).legacy)
    expect(isCompanyProfileOpen(profile)).toBe(false)
  })

  it('reads open when the API answers the field', async () => {
    transport.answers.push(() => Promise.resolve(rawCompany('ELIGIBLE')))
    const profile = await fetchPrivateCompanyProfileLive('22891860')

    expect(transport.calls).toHaveLength(1)
    expect(isCompanyProfileOpen(profile)).toBe(true)
  })

  it('never reads another error as an older API', async () => {
    transport.answers.push(() => Promise.reject(rejection('Not authorized')))
    await expect(fetchPrivateCompanyProfileLive('22891860')).rejects.toBeInstanceOf(GraphQLRequestError)
    expect(transport.calls).toHaveLength(1)
  })
})
