import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/graphql/graphql-client', () => ({
  graphqlQuery: vi.fn(),
}))

import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { HUB_CODES } from '../lib/legal-hub-codes'
import { HUB_CODES_QUERY, fetchHubCodesTextsLive, servedTextOf } from './legal-hub-codes-api.live'

const graphqlQueryMock = vi.mocked(graphqlQuery)

beforeEach(() => {
  graphqlQueryMock.mockReset()
})

describe('HUB_CODES_QUERY', () => {
  it('asks for every code in one request, each act by a BigInt variable', () => {
    expect(HUB_CODES_QUERY.match(/legalAct\(actId: \$a\d+\)/g)).toHaveLength(HUB_CODES.length)
    expect(HUB_CODES_QUERY.match(/\$a\d+: BigInt/g)).toHaveLength(HUB_CODES.length)
  })

  it('asks only what the text state needs', () => {
    expect(HUB_CODES_QUERY).toContain('canonicalDocumentId newerNotAvailable canonical { versionDate }')
    expect(HUB_CODES_QUERY).not.toContain('summary')
  })

  it("asks for the act's notices, for the Portal's newer versions (owner, 9 December 2026)", () => {
    expect(HUB_CODES_QUERY).toContain('notices { kind newestListedDate newerVersions }')
  })
})

describe('servedTextOf', () => {
  it('reads a served act', () => {
    expect(servedTextOf({ canonicalDocumentId: 'f238982', newerNotAvailable: 0, canonical: { versionDate: '2026-05-08' } })).toEqual({
      canonicalDocumentId: 'f238982',
      newerNotAvailable: 0,
      versionDate: '2026-05-08',
    })
  })

  it('is null for a missing act or an unreadable count', () => {
    expect(servedTextOf(null)).toBeNull()
    expect(servedTextOf({ canonicalDocumentId: 'f1', newerNotAvailable: null })).toBeNull()
    expect(servedTextOf({ canonicalDocumentId: 'f1', newerNotAvailable: Number.NaN })).toBeNull()
  })

  it('is null for a negative or fractional count (Codex, round 1)', () => {
    expect(servedTextOf({ canonicalDocumentId: 'f1', newerNotAvailable: -1 })).toBeNull()
    expect(servedTextOf({ canonicalDocumentId: 'f1', newerNotAvailable: 0.5 })).toBeNull()
  })

  it('drops a day the calendar does not have (Codex, round 1)', () => {
    expect(servedTextOf({ canonicalDocumentId: 'f1', newerNotAvailable: 0, canonical: { versionDate: '2026-02-31' } })?.versionDate).toBeNull()
    expect(servedTextOf({ canonicalDocumentId: 'f1', newerNotAvailable: 0, canonical: { versionDate: '2024-02-29' } })?.versionDate).toBe('2024-02-29')
  })

  it('drops a blank document id and a date that is not a day', () => {
    expect(servedTextOf({ canonicalDocumentId: '', newerNotAvailable: 0, canonical: { versionDate: '8 mai 2026' } })).toEqual({
      canonicalDocumentId: null,
      newerNotAvailable: 0,
      versionDate: null,
    })
  })
})

describe('servedTextOf: the Portal lists newer versions (owner, 9 December 2026)', () => {
  const act = (notices: unknown) => ({ canonicalDocumentId: 'f238982', newerNotAvailable: 0, canonical: { versionDate: '2026-05-08' }, notices })

  it('keeps the newest listed date of the first notice of a newer version not served', () => {
    const served = servedTextOf(
      act([
        { kind: 'text_may_differ', newestListedDate: null, newerVersions: null },
        { kind: 'newer_version_not_served', newestListedDate: '2026-08-08', newerVersions: 2 },
        { kind: 'newer_version_not_served', newestListedDate: '2026-09-01', newerVersions: 1 },
      ]),
    )
    expect(served).toEqual({ canonicalDocumentId: 'f238982', newerNotAvailable: 0, versionDate: '2026-05-08', newerOnPortal: { date: '2026-08-08' } })
  })

  it('keeps the notice without its date when the date is not a calendar day, or absent', () => {
    expect(servedTextOf(act([{ kind: 'newer_version_not_served', newestListedDate: '2026-02-31' }]))?.newerOnPortal).toEqual({ date: null })
    expect(servedTextOf(act([{ kind: 'newer_version_not_served', newestListedDate: '8 august 2026' }]))?.newerOnPortal).toEqual({ date: null })
    expect(servedTextOf(act([{ kind: 'newer_version_not_served' }]))?.newerOnPortal).toEqual({ date: null })
  })

  it('says nothing for other kinds, no notices, or a malformed list, and still reads the act', () => {
    for (const notices of [[{ kind: 'text_may_differ' }, { kind: 'annex_not_served' }], [], null, undefined, 'newer_version_not_served', [null, 7, 'x', { kind: 3 }]]) {
      const served = servedTextOf(act(notices))
      expect(served).toEqual({ canonicalDocumentId: 'f238982', newerNotAvailable: 0, versionDate: '2026-05-08' })
      expect(served).not.toHaveProperty('newerOnPortal')
    }
  })
})

describe('fetchHubCodesTextsLive', () => {
  it('sends each act id under its alias and maps the answers by act id', async () => {
    graphqlQueryMock.mockResolvedValueOnce({
      a0: { canonicalDocumentId: null, newerNotAvailable: 1, canonical: null },
      a3: { canonicalDocumentId: 'f238982', newerNotAvailable: 0, canonical: { versionDate: '2026-05-08' } },
    })
    const texts = await fetchHubCodesTextsLive()
    const variables = graphqlQueryMock.mock.calls[0]?.[1] as Record<string, string>
    expect(variables.a0).toBe(HUB_CODES[0]?.actId)
    expect(Object.keys(variables)).toHaveLength(HUB_CODES.length)
    expect(texts.get('185829')).toEqual({ canonicalDocumentId: null, newerNotAvailable: 1, versionDate: null })
    expect(texts.get('66150')?.versionDate).toBe('2026-05-08')
    // An alias with no answer is an act that did not come back.
    expect(texts.get('33629')).toBeNull()
  })
})
