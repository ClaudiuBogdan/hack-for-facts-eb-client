import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/graphql/graphql-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/graphql/graphql-client')>()),
  graphqlQuery: vi.fn(),
}))

import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { fetchLegalActDetailLive } from './legal-act-api.live'

const graphqlQueryMock = vi.mocked(graphqlQuery)

/**
 * These tests exist because `LegalReferenceConnection.totalCount` is the page
 * size, not a total (`docs/design/legal/act-detail.md` §9.1). Every case below
 * is a way the page could print a number it cannot support.
 */
const edge = (actId: string) => ({
  relation: 'MODIFICA',
  resolution: 'unique',
  confidence: 1,
  targetRaw: `Legea ${actId}`,
  targetAct: {
    actId,
    displayCitation: `Legea nr. ${actId}/2020`,
    actType: 'lege',
    actNumber: actId,
    actYear: 2020,
    issuerSlug: 'parlamentul',
    status: 'IN_VIGOARE',
    inDegree: 0,
  },
  sourceAct: {
    actId,
    displayCitation: `Legea nr. ${actId}/2020`,
    actType: 'lege',
    actNumber: actId,
    actYear: 2020,
    issuerSlug: 'parlamentul',
    status: 'IN_VIGOARE',
    inDegree: 0,
  },
})

function respond(overrides: Record<string, unknown> = {}) {
  graphqlQueryMock.mockResolvedValue({
    legalAct: {
      actId: '1',
      displayCitation: 'Legea nr. 1/2020',
      actType: 'lege',
      actNumber: '1',
      actYear: 2020,
      issuerSlug: 'parlamentul',
      status: 'IN_VIGOARE',
      statusEvidence: {},
      entryIntoForce: '2020-01-01',
      inDegree: 0,
      aliases: [],
      amendedAfterPublication: 0,
      canonicalDocumentId: '999',
      canonical: null,
      summary: null,
      timeline: [],
      gazettePublications: [],
      outLinks: { totalCount: 0, edges: [] },
      inLinks: { totalCount: 0, edges: [] },
      incomingAnchors: { totalCount: 0, edges: [] },
      documents: [],
      ...overrides,
    },
  } as never)
}

describe('fetchLegalActDetailLive', () => {
  beforeEach(() => {
    graphqlQueryMock.mockReset()
  })

  it('reads the repeal a text states, and shows the status as served', async () => {
    respond({ actId: '50717', status: 'ABROGAT', repeal: { from: '2026-08-25', by: { actId: '2861289', displayCitation: 'Doc nr. 313329', canonical: { den: 'CODUL AMENAJĂRII TERITORIULUI' } } } })
    expect(await fetchLegalActDetailLive('50717')).toMatchObject({ status: 'abrogat', repeal: { from: '2026-08-25', by: { actId: '2861289', name: 'Legea nr. 169/2026' } } })
    // An API that does not serve the field, and one that states none: no repeal, the page as before.
    respond({ actId: '50717', status: 'MODIFICAT' })
    expect(await fetchLegalActDetailLive('50717')).toMatchObject({ status: 'modificat', repeal: null })
  })

  it('keeps a totalCount that came back below the page size', async () => {
    respond({ outLinks: { totalCount: 3, edges: [edge('2'), edge('3')] } })

    const act = await fetchLegalActDetailLive('1')

    expect(act?.outLinks?.totalCount).toBe(3)
    expect(act?.outLinks?.hasMore).toBe(false)
  })

  it('treats a saturated totalCount as unknown rather than exact', async () => {
    // 60 back on a `first: 60` request tells us nothing about the real total.
    respond({
      outLinks: {
        totalCount: 60,
        edges: Array.from({ length: 60 }, (_, i) => edge(String(i))),
      },
    })

    const act = await fetchLegalActDetailLive('1')

    expect(act?.outLinks?.totalCount).toBeNull()
    expect(act?.outLinks?.hasMore).toBe(true)
  })

  it('does not turn an absent totalCount into a confident zero', async () => {
    respond({ outLinks: { edges: [edge('2')] } })

    const act = await fetchLegalActDetailLive('1')

    expect(act?.outLinks?.totalCount).toBeNull()
    expect(act?.outLinks?.hasMore).toBe(true)
  })

  it('prefers inDegree over the saturating incoming count', async () => {
    respond({
      inDegree: 2621,
      inLinks: {
        totalCount: 12,
        edges: Array.from({ length: 12 }, (_, i) => edge(String(i))),
      },
    })

    const act = await fetchLegalActDetailLive('1')

    expect(act?.inLinks?.totalCount).toBe(2621)
    expect(act?.inLinks?.hasMore).toBe(true)
  })

  it('distrusts an inDegree that is smaller than the rows it returned', async () => {
    // The stored column can lag the edge table. Believing it here would print
    // "1 trimitere" above three of them.
    respond({
      inDegree: 1,
      inLinks: { totalCount: 3, edges: [edge('2'), edge('3'), edge('4')] },
    })

    const act = await fetchLegalActDetailLive('1')

    expect(act?.inLinks?.totalCount).toBeNull()
    expect(act?.inLinks?.hasMore).toBe(true)
  })

  it('reports an exact incoming total when inDegree matches the rows', async () => {
    respond({
      inDegree: 2,
      inLinks: { totalCount: 2, edges: [edge('2'), edge('3')] },
    })

    const act = await fetchLegalActDetailLive('1')

    expect(act?.inLinks?.totalCount).toBe(2)
    expect(act?.inLinks?.hasMore).toBe(false)
  })

  it('drops a confidence that is not on the 0–1 scale', async () => {
    // `formatLegalPercent` multiplies by 100, so 95 would render "9.500%".
    respond({ summary: { plainLanguageSummary: 'Rezumat.', confidence: 95 } })

    const act = await fetchLegalActDetailLive('1')

    expect(act?.summary?.confidence).toBeNull()
  })

  it('keeps a null gazette issue id instead of fabricating one', async () => {
    respond({
      gazettePublications: [
        { moIssueId: null, resolution: 'cluster', sourcePdfUrl: null, issue: null },
      ],
    })

    const act = await fetchLegalActDetailLive('1')

    expect(act?.gazettePublications[0]?.moIssueId).toBeNull()
  })

  it('reads the proven gazette issue as a publication line, and null when the server sends none', async () => {
    respond({
      gazetteLink: {
        proof: 'portal_line',
        issue: { moIssueId: '39441', partCode: 'PI', issueNumber: 14, issueYear: 2015, issueDate: '2015-01-08', pdfUrl: 'https://monitoruloficial.ro/x.html' },
      },
    })
    expect((await fetchLegalActDetailLive('1'))?.gazetteLink).toEqual({
      moIssueId: '39441', partCode: 'PI', issueNumber: 14, issueYear: 2015, issueDate: '2015-01-08', pdfUrl: 'https://monitoruloficial.ro/x.html', proof: 'portal_line',
    })

    respond({ gazetteLink: null })
    expect((await fetchLegalActDetailLive('1'))?.gazetteLink).toBeNull()
  })

  it('derives the official text link from the canonical document id', async () => {
    respond({ canonicalDocumentId: '171282' })

    const act = await fetchLegalActDetailLive('1')

    expect(act?.officialTextUrl).toBe(
      'https://legislatie.just.ro/Public/DetaliiDocument/171282',
    )
  })

  it('no longer requests the tree field the server SDL never shipped', async () => {
    respond()

    await fetchLegalActDetailLive('1')

    const [query] = graphqlQueryMock.mock.calls[0] as unknown as [string]
    expect(query).not.toContain('tree(')
    expect(query).toContain('incomingAnchors')
    expect(query).toContain('documents')
    // The live lane serves no structure labels until the outline transport lands.
    expect(graphqlQueryMock.mock.calls).toHaveLength(1)
  })

  it('requests and maps timelineComplete (I-20)', async () => {
    respond({ timelineComplete: false })
    const cut = await fetchLegalActDetailLive('1')
    const [query] = graphqlQueryMock.mock.calls[0] as unknown as [string]
    expect(query).toContain('timelineComplete')
    expect(cut?.timelineComplete).toBe(false)

    respond({ timelineComplete: true })
    expect((await fetchLegalActDetailLive('1'))?.timelineComplete).toBe(true)

    // A server that does not say is UNKNOWN — never a complete history.
    respond({ timelineComplete: undefined })
    expect((await fetchLegalActDetailLive('1'))?.timelineComplete).toBeNull()
    respond({ timelineComplete: null })
    expect((await fetchLegalActDetailLive('1'))?.timelineComplete).toBeNull()
  })

  it('maps document versions with their render availability', async () => {
    respond({
      documents: [
        {
          documentId: '171282',
          versionKind: 'corp',
          versionDate: '2015-09-10',
          isCanonical: true,
          title: 'COD FISCAL',
          firstPublicationDate: '2015-09-10',
          render: { renderStatus: 'served', chunkCount: 4 },
        },
        {
          documentId: 'c-1',
          versionKind: 'consolidare',
          versionDate: '2026-07-01',
          isCanonical: false,
          title: null,
          firstPublicationDate: null,
          render: null,
        },
      ],
    })

    const act = await fetchLegalActDetailLive('1')

    expect(act?.documents).toHaveLength(2)
    expect(act?.documents[0]?.render?.chunkCount).toBe(4)
    // A never-compiled expression keeps render null — "text indisponibil încă".
    expect(act?.documents[1]?.render).toBeNull()
  })

  it('trusts the anchors totalCount only when it covers the returned rows', async () => {
    respond({
      incomingAnchors: {
        totalCount: 395,
        edges: [
          {
            node: {
              sourceDocumentId: '279811',
              linkText: 'art. 291 din Codul fiscal',
              targetFragment: 'art. 291',
              targetResolution: 'held_fragment_resolved',
              sourceAct: edge('7').sourceAct,
            },
          },
        ],
      },
    })

    const act = await fetchLegalActDetailLive('1')

    expect(act?.incomingAnchors?.totalCount).toBe(395)
    expect(act?.incomingAnchors?.items[0]?.targetFragment).toBe('art. 291')

    respond({
      incomingAnchors: {
        totalCount: 0,
        edges: [{ node: { sourceDocumentId: 'x', sourceAct: null } }],
      },
    })
    const inconsistent = await fetchLegalActDetailLive('1')
    // A count below the rows it came with is not a count: unknown, not the
    // page length.
    expect(inconsistent?.incomingAnchors?.totalCount).toBeNull()

    respond({ incomingAnchors: { totalCount: null, edges: [] } })
    // A missing count is unknown — never a confident zero.
    expect((await fetchLegalActDetailLive('1'))?.incomingAnchors?.totalCount).toBeNull()
  })

  it('returns null for an act the server does not have', async () => {
    graphqlQueryMock.mockResolvedValue({ legalAct: null } as never)

    expect(await fetchLegalActDetailLive('999999999')).toBeNull()
  })
})

/**
 * The legal_v2 source (server LEGAL_SOURCE=v2): documents are forms with an
 * opaque `f<form_id>` id and the form fields; status, its evidence, in-degree
 * and the amendment count are BRIDGED and null when the previous corpus does
 * not hold the act. Shapes from the server's typedefs and contract test
 * (branch feat/legal-v2-dev).
 */
describe('fetchLegalActDetailLive on legal_v2', () => {
  beforeEach(() => {
    graphqlQueryMock.mockReset()
  })

  const consolidation = {
    documentId: 'f900012',
    versionKind: 'consolidare',
    versionDate: '2024-03-12',
    isCanonical: true,
    title: null,
    firstPublicationDate: null,
    readable: true,
    caveat: 'unofficial_consolidation',
    portalLabelRaw: null,
    portalLabelDate: '2024-03-12',
    held: false,
    formKey: 'cons:2024-03-12',
    sourceUrl: 'https://legislatie.just.ro/Public/DetaliiDocumentAfis/900012',
    render: { renderStatus: 'served', chunkCount: 1 },
  }
  const notLoaded = {
    ...consolidation,
    documentId: 'f900013',
    versionDate: '2025-06-01',
    isCanonical: false,
    readable: false,
    portalLabelDate: '2025-06-01',
    formKey: 'cons:2025-06-01',
    sourceUrl: null,
    render: { renderStatus: 'not_loaded', chunkCount: null },
  }
  const { render: _render, ...canonicalForm } = consolidation
  void _render

  it('requests the act-level and form-level legal_v2 fields', async () => {
    respond()
    await fetchLegalActDetailLive('1')
    const [query] = graphqlQueryMock.mock.calls[0] as unknown as [string]
    for (const field of [
      'dataSource',
      'bridgedFields',
      'newerNotAvailable',
      'defaultBasis',
      'readable',
      'caveat',
      'portalLabelRaw',
      'portalLabelDate',
      'held',
      'formKey',
      'sourceUrl',
    ]) {
      expect(query).toContain(field)
    }
  })

  it('maps forms with their opaque ids and form fields, and the act-level facts', async () => {
    respond({
      dataSource: 'legal_v2',
      bridgedFields: ['status', 'inDegree', 'summary'],
      newerNotAvailable: 1,
      defaultBasis: 'latest_consolidation',
      canonicalDocumentId: 'f900012',
      canonical: { ...canonicalForm, den: null, issuerRaw: null, publicationRaw: null, extractionStatus: null, compatibilityTier: null },
      documents: [consolidation, notLoaded],
    })

    const act = await fetchLegalActDetailLive('1')

    expect(act?.dataSource).toBe('legal_v2')
    expect(act?.bridgedFields).toEqual(['status', 'inDegree', 'summary'])
    expect(act?.newerNotAvailable).toBe(1)
    expect(act?.defaultBasis).toBe('latest_consolidation')
    expect(act?.canonical?.documentId).toBe('f900012')
    expect(act?.canonical?.caveat).toBe('unofficial_consolidation')
    expect(act?.documents.map((doc) => doc.documentId)).toEqual(['f900012', 'f900013'])
    expect(act?.documents[0]).toMatchObject({
      readable: true,
      caveat: 'unofficial_consolidation',
      portalLabelDate: '2024-03-12',
      held: false,
      formKey: 'cons:2024-03-12',
    })
    expect(act?.documents[1]?.render?.renderStatus).toBe('not_loaded')
    expect(act?.documents[1]?.readable).toBe(false)
  })

  it.each([
    ['current', true, null],
    ['latest_not_available', false, 'f900012'],
    ['no_known_form', null, null],
  ])('maps defaultBasis %s with its order review and latest available form', async (basis, reviewed, latest) => {
    respond({
      dataSource: 'legal_v2',
      defaultBasis: basis,
      defaultOrderReviewed: reviewed,
      latestAvailableDocumentId: latest,
      latestDocumentId: basis === 'no_known_form' ? null : 'f900014',
      ...(basis !== 'current' && { canonicalDocumentId: null, canonical: null }),
    })
    const act = await fetchLegalActDetailLive('1')
    expect(act?.latestDocumentId).toBe(basis === 'no_known_form' ? null : 'f900014')
    expect(act?.defaultBasis).toBe(basis)
    expect(act?.defaultOrderReviewed).toBe(reviewed)
    expect(act?.latestAvailableDocumentId).toBe(latest)
    const [query] = graphqlQueryMock.mock.calls[0] as unknown as [string]
    expect(query).toMatch(
      /defaultBasis\s+defaultOrderReviewed\s+latestAvailableDocumentId\s+latestDocumentId/,
    )
  })

  it("links the Portal through the canonical form's own page, never an f<id>", async () => {
    respond({
      dataSource: 'legal_v2',
      canonicalDocumentId: 'f900012',
      canonical: { ...canonicalForm, den: null, issuerRaw: null, publicationRaw: null, extractionStatus: null, compatibilityTier: null },
    })
    expect((await fetchLegalActDetailLive('1'))?.officialTextUrl).toBe(
      'https://legislatie.just.ro/Public/DetaliiDocumentAfis/900012',
    )

    respond({
      dataSource: 'legal_v2',
      canonicalDocumentId: 'f900012',
      canonical: { ...canonicalForm, sourceUrl: null, den: null, issuerRaw: null, publicationRaw: null, extractionStatus: null, compatibilityTier: null },
    })
    expect((await fetchLegalActDetailLive('1'))?.officialTextUrl).toBeNull()

    // Not even the legacy derivation turns an f<id> into a Portal URL.
    respond({ canonicalDocumentId: 'f900012' })
    expect((await fetchLegalActDetailLive('1'))?.officialTextUrl).toBeNull()
  })

  it('keeps null bridged facts null — never a guessed status or a confident zero', async () => {
    respond({
      dataSource: 'legal_v2',
      bridgedFields: [],
      status: null,
      statusEvidence: null,
      inDegree: null,
      amendedAfterPublication: null,
      inLinks: { totalCount: 0, edges: [] },
    })

    const act = await fetchLegalActDetailLive('1')

    expect(act?.status).toBeNull()
    expect(act?.statusEvidence).toBeNull()
    expect(act?.inDegree).toBeNull()
    expect(act?.amendedAfterPublication).toBeNull()
    // With no authoritative in-degree the incoming total is not asserted
    // from it either.
    expect(act?.inLinks?.totalCount).toBe(0)
  })

  it('keeps null links, anchors and timeline null — "not available", never empty and complete', async () => {
    respond({
      dataSource: 'legal_v2',
      bridgedFields: [],
      outLinks: null,
      inLinks: null,
      incomingAnchors: null,
      timeline: null,
      timelineComplete: null,
    })
    const act = await fetchLegalActDetailLive('1')
    expect(act?.outLinks).toBeNull()
    expect(act?.inLinks).toBeNull()
    expect(act?.incomingAnchors).toBeNull()
    expect(act?.timeline).toBeNull()
    expect(act?.timelineComplete).toBeNull()
  })

  it('keeps a linked act with a null status or in-degree null', async () => {
    const target = { ...edge('7').targetAct, status: null, inDegree: null }
    respond({
      outLinks: { totalCount: 1, edges: [{ ...edge('7'), targetAct: target }] },
    })
    const act = await fetchLegalActDetailLive('1')
    expect(act?.outLinks?.items[0]?.act).toMatchObject({ status: null, inDegree: null })
  })
})

/**
 * `LegalAct.notices`: what the server says about the act's text against the Portal (legislation session, checked on
 * dev 8 December 2026). The example is act 66150's notice as the dev API serves it.
 */
describe('fetchLegalActDetailLive: the act\'s notices', () => {
  beforeEach(() => {
    graphqlQueryMock.mockReset()
  })

  const served = {
    kind: 'newer_version_not_served',
    portalUrl: 'https://legislatie.just.ro/Public/DetaliiDocumentAfis/234679',
    pageId: '234679',
    documentId: null,
    newestListedDate: '2026-08-08',
    newestListedLabel: 'Consolidarea din 08.08.2026',
    newerVersions: 4,
  }

  it('asks for every field of the notices', async () => {
    respond()
    await fetchLegalActDetailLive('1')
    const [query] = graphqlQueryMock.mock.calls[0] as unknown as [string]
    expect(query).toMatch(
      /notices\s*\{\s*kind\s+portalUrl\s+pageId\s+documentId\s+newestListedDate\s+newestListedLabel\s+newerVersions\s*\}/,
    )
  })

  it('keeps a full notice as served', async () => {
    respond({ notices: [served] })
    expect((await fetchLegalActDetailLive('1'))?.notices).toEqual([served])
  })

  it('reads a notice without its optional fields, blanks as absent', async () => {
    respond({ notices: [{ kind: 'text_may_differ' }, { kind: 'annex_not_served', portalUrl: '', newestListedLabel: '  ', newestListedDate: '' }] })
    const empty = { portalUrl: null, pageId: null, documentId: null, newestListedDate: null, newestListedLabel: null, newerVersions: null }
    expect((await fetchLegalActDetailLive('1'))?.notices).toEqual([
      { kind: 'text_may_differ', ...empty },
      { kind: 'annex_not_served', ...empty },
    ])
  })

  it.each([
    ['zero', 0],
    ['negative', -2],
    ['fractional', 2.5],
    ['a string', '4'],
    ['null', null],
    ['beyond the safe integers', 9007199254740992],
  ])('says no count when newerVersions is %s', async (_case, newerVersions) => {
    respond({ notices: [{ ...served, newerVersions }] })
    expect((await fetchLegalActDetailLive('1'))?.notices[0]?.newerVersions).toBeNull()
  })

  // Guarded once, here: a rejected address never reaches the act's data (serialized with the page) nor the agents'
  // tools (data owner and Codex, 9 December 2026).
  it.each([
    ['credentials', 'https://reader@legislatie.just.ro/Public/DetaliiDocumentAfis/234679'],
    ['another port', 'https://legislatie.just.ro:8443/Public/DetaliiDocumentAfis/234679'],
    ['plain http', 'http://legislatie.just.ro/Public/DetaliiDocumentAfis/234679'],
    ['an API path', 'https://legislatie.just.ro/api/Public/DetaliiDocumentAfis/234679'],
    ['a JSON answer', 'https://legislatie.just.ro/Public/DetaliiDocumentAfis/234679.json'],
    ['a REST path', 'https://legislatie.just.ro/rest/acts/234679'],
    ['another site', 'https://example.org/Public/DetaliiDocumentAfis/234679'],
  ])('stores no Portal address with %s', async (_case, portalUrl) => {
    respond({ notices: [{ ...served, portalUrl }] })
    const notice = (await fetchLegalActDetailLive('1'))?.notices[0]
    expect(notice?.portalUrl).toBeNull()
    // The notice itself stays.
    expect(notice?.newestListedLabel).toBe('Consolidarea din 08.08.2026')
  })

  it('drops an entry with no kind, an empty one or one that is not a string, and keeps the rest in order', async () => {
    respond({
      notices: [
        { ...served, kind: undefined },
        { ...served, newestListedLabel: 'Consolidarea din 01.07.2026' },
        { ...served, kind: '' },
        { ...served, kind: 7 },
        null,
        'newer_version_not_served',
        { kind: 'a_kind_not_known_yet' },
        served,
      ],
    })
    const notices = (await fetchLegalActDetailLive('1'))?.notices ?? []
    expect(notices.map((notice) => [notice.kind, notice.newestListedLabel])).toEqual([
      ['newer_version_not_served', 'Consolidarea din 01.07.2026'],
      ['a_kind_not_known_yet', null],
      ['newer_version_not_served', 'Consolidarea din 08.08.2026'],
    ])
  })

  it.each([
    ['null', null],
    ['absent', undefined],
    ['not a list', { kind: 'newer_version_not_served' }],
  ])('reads a notices field that is %s as no notices', async (_case, notices) => {
    respond({ notices })
    expect((await fetchLegalActDetailLive('1'))?.notices).toEqual([])
  })
})

describe('fetchLegalActDetailLive: a missing act is only the API saying so', () => {
  it('returns null for the API\'s legalAct: null', async () => {
    graphqlQueryMock.mockResolvedValue({ legalAct: null })
    await expect(fetchLegalActDetailLive('999999999')).resolves.toBeNull()
  })

  it('refuses an answer without the field: an incomplete response is never a 404 (review legislation-seo #3)', async () => {
    graphqlQueryMock.mockResolvedValue({})
    await expect(fetchLegalActDetailLive('6753')).rejects.toThrow()
  })
})

