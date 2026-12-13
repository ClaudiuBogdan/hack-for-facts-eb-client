import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/graphql/graphql-client', () => ({
  graphqlQuery: vi.fn(),
}))

import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { HUB_CODES } from '../lib/legal-hub-codes'
import { HUB_CODES_QUERY, fetchHubCodesFormDatesLive, fetchHubCodesTextsLive, formDateOf, hubCodesDatesQuery, servedTextOf } from './legal-hub-codes-api.live'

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

  it('asks which form the page shows when the latest has no text (owner, 13 December 2026: "Link all 16"), and not the version list', () => {
    expect(HUB_CODES_QUERY).toContain('defaultBasis latestAvailableDocumentId')
    expect(HUB_CODES_QUERY).not.toContain('documents')
  })
})

describe('servedTextOf: the latest form has no text (dev API, 13 December 2026)', () => {
  it('names the newest form with text, which the act page shows', () => {
    const served = servedTextOf({
      canonicalDocumentId: null,
      newerNotAvailable: 4,
      defaultBasis: 'latest_not_available',
      latestAvailableDocumentId: 'f238982',
      canonical: null,
      notices: [],
    })
    expect(served).toEqual({ canonicalDocumentId: null, newerNotAvailable: 4, versionDate: null, latestReadableDocumentId: 'f238982' })
  })

  it('names none for a current act, though the server sends its canonical id there too', () => {
    const served = servedTextOf({
      canonicalDocumentId: 'f274736',
      newerNotAvailable: 0,
      defaultBasis: 'current',
      latestAvailableDocumentId: 'f274736',
      canonical: { versionDate: '2026-05-03' },
      notices: [],
    })
    expect(served).toEqual({ canonicalDocumentId: 'f274736', newerNotAvailable: 0, versionDate: '2026-05-03' })
  })

  it('names none when no form has text, or no form is known', () => {
    for (const raw of [
      { canonicalDocumentId: null, newerNotAvailable: 1, defaultBasis: 'latest_not_available', latestAvailableDocumentId: null, canonical: null },
      { canonicalDocumentId: null, newerNotAvailable: 1, defaultBasis: 'latest_not_available', latestAvailableDocumentId: '', canonical: null },
      { canonicalDocumentId: null, newerNotAvailable: 0, defaultBasis: 'no_known_form', latestAvailableDocumentId: null, canonical: null },
    ]) {
      expect(servedTextOf(raw)).not.toHaveProperty('latestReadableDocumentId')
    }
  })
})

describe('hubCodesDatesQuery', () => {
  it("asks only the version list of the acts named, with what the act page's date rule reads, each by a BigInt variable", () => {
    const query = hubCodesDatesQuery(3)
    const documents = /legalAct\(actId: \$a\d+\) \{ documents \{ documentId versionKind caveat versionDate portalLabelDate firstPublicationDate \} \}/g
    expect(query.match(documents)).toHaveLength(3)
    expect(query.match(/\$a\d+: BigInt/g)).toHaveLength(3)
    expect(query).not.toContain('canonical')
  })
})

describe('formDateOf', () => {
  const act = { documents: [{ documentId: 'f275357', versionDate: '2026-08-08' }, { documentId: 'f238982', versionDate: '2026-05-08' }] }

  it("picks the named form's date from the act's version list", () => {
    expect(formDateOf(act, 'f238982')).toBe('2026-05-08')
  })

  it('is null when the form is not listed, its date is not a calendar day, or the list is unreadable', () => {
    expect(formDateOf(act, 'f1')).toBeNull()
    expect(formDateOf({ documents: [{ documentId: 'f1', versionDate: '2026-02-31' }] }, 'f1')).toBeNull()
    expect(formDateOf({ documents: [{ documentId: 'f1', versionDate: null }] }, 'f1')).toBeNull()
    for (const value of [null, undefined, {}, { documents: null }, { documents: [null, 7] }]) expect(formDateOf(value, 'f1')).toBeNull()
  })

  it('dates the form as the act page does (listedVersionDate)', () => {
    const date = (doc: Record<string, unknown>) => formDateOf({ documents: [{ documentId: 'f1', ...doc }] }, 'f1')
    // A consolidation by the Portal's date, known by its kind or by its caveat.
    expect(date({ versionKind: 'consolidare', caveat: null, versionDate: '2026-05-08', portalLabelDate: '2026-05-09' })).toBe('2026-05-09')
    expect(date({ versionKind: 'x', caveat: 'unofficial_consolidation', versionDate: '2026-05-08', portalLabelDate: '2026-05-09' })).toBe('2026-05-09')
    // Without the Portal's date, its own.
    expect(date({ versionKind: 'consolidare', versionDate: '2026-05-08', portalLabelDate: null })).toBe('2026-05-08')
    // Any other form by its own date, the Portal's ignored; else its first publication's.
    expect(date({ versionKind: 'republicare', versionDate: '2003-10-31', portalLabelDate: '2026-05-09' })).toBe('2003-10-31')
    expect(date({ versionKind: 'original', versionDate: null, firstPublicationDate: '2019-01-17' })).toBe('2019-01-17')
  })
})

describe('fetchHubCodesFormDatesLive', () => {
  it('reads the named acts only, in one request, and maps each date by act id', async () => {
    graphqlQueryMock.mockResolvedValueOnce({
      a0: { documents: [{ documentId: 'f238982', versionDate: '2026-05-08' }] },
      a1: { documents: [{ documentId: 'f1', versionDate: '2026-01-01' }] },
    })
    const dates = await fetchHubCodesFormDatesLive([
      { actId: '66150', documentId: 'f238982' },
      { actId: '99147', documentId: 'f247059' },
    ])
    expect(graphqlQueryMock).toHaveBeenCalledTimes(1)
    expect(graphqlQueryMock.mock.calls[0]?.[0]).toBe(hubCodesDatesQuery(2))
    expect(graphqlQueryMock.mock.calls[0]?.[1]).toEqual({ a0: '66150', a1: '99147' })
    expect(dates).toEqual(
      new Map([
        ['66150', '2026-05-08'],
        ['99147', null],
      ]),
    )
  })

  it('sends nothing when there is no form to date', async () => {
    expect(await fetchHubCodesFormDatesLive([])).toEqual(new Map())
    expect(graphqlQueryMock).not.toHaveBeenCalled()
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
