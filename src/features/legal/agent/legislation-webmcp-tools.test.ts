import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'
import { parseAppSearch } from '@/lib/router-search-codec'
import { isValidToolName, type WebMcpTool } from '@/lib/webmcp/model-context'
import type { LegalActsPage, LegalOutlineEntry, LegalSearchActHit, LegalSearchResultData, LegalSearchSectionHit } from '@/schemas/legal'
import { LEGAL_ACT_NEWER_VERSION_NOTICE, legalActDetailV2Fixture, legalActDetailV2LatestNotAvailableFixture } from '../mocks/fixtures/legal-act-detail'
import { LEGAL_CHANGES_KNOWN_UNTIL } from '../lib/act-data-limit'
import { defaultReadingOf, findVersion } from '../lib/legal-versions'
import { browseFilter, finderBrowseQueryKey, NO_SEARCH_FILTERS, readSearchFilters, searchOfFilters } from '../lib/search-filters'
import {
  ActProvisionInput,
  buildLegalActTools,
  buildLegislationFinderTools,
  finderFiltersOf,
  LegislationSearchInput,
  PROVISION_TEXT_MAX,
  readFinderBrowse,
  type LegalActToolsContext,
  type LegislationFinderToolsContext,
  type RenderedProvision,
} from './legislation-webmcp-tools'

/**
 * The legislation WebMCP tools: on the finder, a router action and a reader of the answer on screen; on the act page,
 * a reader of the act and the edition shown, and a reader of one provision of that edition. Fixtures are the typed
 * ones the act page's tests use (`legal-act-detail.ts`), and hand-made search answers of the server's shape.
 */

const SITE = 'https://transparenta.eu'
const signal = new AbortController().signal
const run = (tools: readonly WebMcpTool[], name: string, input: Record<string, unknown> = {}) => {
  const tool = tools.find((candidate) => candidate.name === name)
  if (tool === undefined) throw new Error(`no tool ${name}`)
  return tool.execute(input, { signal }) as Promise<Record<string, unknown>>
}
/** An on-site address read back as the router reads it. */
const searchOf = (url: unknown) => parseAppSearch(new URL(String(url)).search)

const actHit = (actId: string, citation: string, status: LegalSearchActHit['act']['status'] = 'in-vigoare'): LegalSearchActHit => ({
  score: 1,
  act: { actId, displayCitation: citation, actType: 'lege', actNumber: null, actYear: 2016, issuerSlug: 'parlamentul', status, inDegree: 120 },
  description: 'Rezumat automat.',
  name: null,
})
const answerOf = (acts: readonly LegalSearchActHit[], extra: Partial<LegalSearchResultData> = {}): LegalSearchResultData => ({
  acts: [...acts],
  sections: [],
  caveats: [],
  engine: 'opensearch',
  actsTotal: acts.length,
  totalsExhaustive: true,
  degraded: false,
  asOf: '2026-11-30',
  unhydratedHits: 0,
  ...extra,
})
const LAW_98 = { kind: 'act', value: '72159', label: 'Legea nr. 98/2016', score: 1, hint: 'modificat' }

function finderContext(overrides: Partial<LegislationFinderToolsContext> = {}): LegislationFinderToolsContext {
  return {
    siteUrl: SITE,
    locale: 'ro',
    readHref: () => '/legislation/search',
    q: '',
    filters: NO_SEARCH_FILTERS,
    answer: { status: 'pending' },
    resolveHits: [],
    resolving: false,
    resolved: true,
    readBrowse: () => ({ status: 'pending' }),
    navigate: vi.fn(async () => '/legislation/search?q=x'),
    ...overrides,
  }
}

const OUTLINE: readonly LegalOutlineEntry[] = [
  { documentId: 'f900012', path: '1', nodeKind: 'capitol', label: 'Capitolul I - Dispoziții generale', numberKey: 'I', numberStatus: 'parsed', depth: 4, orderIndex: 0, charStart: 0, charEnd: 5000 },
  { documentId: 'f900012', path: '1.1', nodeKind: 'articol', label: 'Articolul 1', numberKey: '1', numberStatus: 'parsed', depth: 7, orderIndex: 1, charStart: 10, charEnd: 22 },
  { documentId: 'f900012', path: '1.2', nodeKind: 'articol', label: 'Articolul 8^1', numberKey: '8^1', numberStatus: 'parsed', depth: 7, orderIndex: 2, charStart: 100, charEnd: 115 },
]

function actContext(overrides: Partial<LegalActToolsContext> = {}): LegalActToolsContext {
  const act = overrides.act ?? legalActDetailV2Fixture
  const defaultReading = defaultReadingOf(act)
  return {
    siteUrl: SITE,
    locale: 'ro',
    act,
    requestedDoc: null,
    requestedNod: null,
    docRequest: 'none',
    documentId: defaultReading.documentId,
    defaultReading,
    shown: findVersion(act, defaultReading.documentId),
    renderedDocumentId: defaultReading.documentId,
    text: { status: 'ready', parts: null },
    textSettled: () => true,
    outline: { status: 'ready', entries: OUTLINE },
    nodMissed: false,
    quotable: true,
    readRendered: () => null,
    ...overrides,
  }
}

describe('the act page’s tools', () => {
  it('quote a provision only on an act that may be quoted', () => {
    const names = (quotable: boolean) => buildLegalActTools(actContext({ quotable })).map((tool) => tool.name)
    expect(names(true)).toEqual(['get_legal_act', 'get_act_provision'])
    expect(names(false)).toEqual(['get_legal_act'])
  })
})

describe('a quote from the act page', () => {
  const quote = (rendered: Partial<RenderedProvision>) =>
    run(buildLegalActTools(actContext({ readRendered: () => ({ text: '(1) Text.', notesOmitted: 0, repealMark: 'no-mark', isNote: false, ...rendered }) })), 'get_act_provision', { nod: OUTLINE[1]?.path })

  it.each(['whole', 'in-part', 'no-mark'] as const)('says what of it the page marks as repealed, also when its words are cut: %s', async (repealMark) => {
    expect(await quote({ repealMark, text: 'a'.repeat(PROVISION_TEXT_MAX + 50) })).toMatchObject({ status: 'ready', repealMark, textState: 'truncated' })
  })

  it('closes a repealed passage that the limit cuts, and never cuts its mark', async () => {
    const inside = await quote({ repealMark: 'in-part', text: `(1) [repealed] ${'a'.repeat(PROVISION_TEXT_MAX)} [/repealed]` })
    expect(String(inside['text'])).toMatch(/^\(1\) \[repealed\] a+… \[\/repealed\]$/u)
    const before = 'a'.repeat(PROVISION_TEXT_MAX - 5)
    expect((await quote({ repealMark: 'in-part', text: `${before} [repealed] b [/repealed]` }))['text']).toBe(`${before} …`)
    const after = `[repealed] ${'a'.repeat(PROVISION_TEXT_MAX - 16)} [/repealed] (2) b`
    expect(String((await quote({ repealMark: 'in-part', text: after }))['text'])).toMatch(/^\[repealed\] a+ … \[\/repealed\]$/u)
  })

  it('quotes no Portal note as the law', async () => {
    const answer = await quote({ isNote: true })
    expect(answer).toMatchObject({ status: 'portal-note' })
    expect(answer).not.toHaveProperty('text')
  })
})

describe('where the tools say the status comes from', () => {
  it.each(['held_text', 'reviewed_text'])('is the texts for %s, as the page says', async (signal) => {
    const act = { ...legalActDetailV2Fixture, bridgedFields: [], repeal: null, rejectedBy: null, statusEvidence: { modifiedByCount: 0, contradictedAbrogations: 0, abrogatedByCount: 0, futureEventCount: 0, signal } }
    expect(JSON.stringify(await run(buildLegalActTools(actContext({ act })), 'get_legal_act'))).toContain('reviewed-against-legal-texts')
  })
})

describe('the legislation tools’ contract', () => {
  const tools = [...buildLegislationFinderTools(finderContext()), ...buildLegalActTools(actContext())]

  it('offers four tools with short domain names, titles, factual descriptions and strict schemas', () => {
    expect(tools.map((tool) => tool.name)).toEqual(['search_legislation', 'get_legislation_results', 'get_legal_act', 'get_act_provision'])
    for (const tool of tools) {
      expect(isValidToolName(tool.name)).toBe(true)
      expect(tool.name).toMatch(/^[a-z_]{1,30}$/u)
      expect(tool.title).toBeTruthy()
      expect(tool.description.length).toBeLessThanOrEqual(500)
      // Its own behaviour only: no instructions to the model, no sequencing of other tools.
      expect(tool.description).not.toMatch(/\b(you|should|must|always|call|first use)\b/iu)
      expect(tool.inputSchema).toMatchObject({ type: 'object', additionalProperties: false })
    }
  })

  it('marks the three readers read-only with untrusted content, and the router action neither', () => {
    const [action, ...readers] = tools
    expect(action?.annotations).toBeUndefined()
    for (const reader of readers) expect(reader.annotations).toEqual({ readOnlyHint: true, untrustedContentHint: true })
  })

  it('describes the search inputs in the schema, with their vocabularies and bounds', () => {
    const schema = tools[0]?.inputSchema as { readonly properties: Record<string, { readonly description?: string; readonly items?: { readonly enum?: readonly string[] }; readonly enum?: readonly string[]; readonly minimum?: number }> }
    expect(Object.keys(schema.properties)).toEqual(['q', 'status', 'types', 'yearFrom', 'yearTo', 'domains', 'categories', 'penaltiesMentioned'])
    expect(schema.properties['status']?.enum).toEqual(['default', 'all', 'in-vigoare', 'modificat', 'abrogat-partial', 'abrogat', 'suspendat', 'iesit-din-vigoare', 'necunoscut'])
    expect(schema.properties['types']?.items?.enum).toContain('oug')
    expect(schema.properties['yearFrom']?.minimum).toBe(1800)
    expect(schema.properties['q']?.description).toMatch(/Legea 98\/2016/u)
  })
})

describe('search_legislation', () => {
  it('writes the question and every filter key, as the page’s panel does, and returns the new address', async () => {
    const navigate = vi.fn(async () => '/legislation/search?q=%22achizi%C8%9Bii%22')
    const tools = buildLegislationFinderTools(finderContext({ navigate }))
    const out = await run(tools, 'search_legislation', { q: ' achiziții publice ', status: 'in-vigoare', types: ['oug', 'lege'], yearFrom: 2015, yearTo: 2020 })

    expect(navigate).toHaveBeenCalledWith({ q: 'achiziții publice', historical: undefined, stare: 'in-vigoare', tip: 'lege,oug', an: '2015-2020', domeniu: undefined, categorie: undefined, sanctiuni: undefined })
    expect(out).toMatchObject({ url: `${SITE}/legislation/search?q=%22achizi%C8%9Bii%22`, question: 'achiziții publice', shows: 'search-results' })
    expect(out['filters']).toEqual({ status: 'in-vigoare', types: ['lege', 'oug'], yearFrom: 2015, yearTo: 2020, domains: [], categories: [], penaltiesMentioned: false })
  })

  it('turns off every filter it is not given; „all" widens to repealed acts; filters alone list acts', async () => {
    const navigate = vi.fn(async () => '/legislation/search?historical=true')
    const out = await run(buildLegislationFinderTools(finderContext({ navigate })), 'search_legislation', { status: 'all' })
    expect(navigate).toHaveBeenCalledWith({ q: undefined, historical: true, stare: undefined, tip: undefined, an: undefined, domeniu: undefined, categorie: undefined, sanctiuni: undefined })
    expect(out['shows']).toBe('filtered-act-list')
  })

  it.each([
    [{ q: 'Legea 98/2016' }],
    [{ status: 'abrogat', yearFrom: 2010 }],
    [{ domains: ['fiscal-si-bugetar'], categories: ['ordonanta-de-urgenta'], penaltiesMentioned: true }],
    [{ yearFrom: 2016, yearTo: 2016 }],
  ])('reads back from the address as the filters it was given: %o', (input) => {
    const parsed = LegislationSearchInput.parse(input)
    const filters = finderFiltersOf(parsed)
    const written = buildAddress(filters)
    expect(readSearchFilters(written)).toEqual(filters)
  })

  it.each([
    [{ yearFrom: 2020, yearTo: 2015 }, /yearTo must not be before yearFrom/u],
    [{ types: ['lege', 'proiect'] }, /types\.1/u],
    [{ q: '   ' }, /^Invalid input: q /u],
    [{ status: 'repealed' }, /status/u],
    [{ page: 2 }, /Unrecognized key/u],
    [{ yearFrom: 1799 }, /yearFrom/u],
  ])('refuses %o, naming the field', async (input, message) => {
    const navigate = vi.fn(async () => '')
    await expect(run(buildLegislationFinderTools(finderContext({ navigate })), 'search_legislation', input)).rejects.toThrow(message)
    expect(navigate).not.toHaveBeenCalled()
  })
})

/** The finder's address for some filters, as `search_legislation` writes it (the router drops the undefined keys). */
function buildAddress(filters: ReturnType<typeof finderFiltersOf>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(searchOfFilters(filters)).filter(([, value]) => value !== undefined))
}

describe('get_legislation_results', () => {
  const read = (overrides: Partial<LegislationFinderToolsContext>) => run(buildLegislationFinderTools(finderContext(overrides)), 'get_legislation_results')

  it('says there is no question before one is asked', async () => {
    expect(await read({})).toMatchObject({ mode: 'none', status: 'no-question', question: null, url: `${SITE}/legislation/search` })
    // The page shows no answer and no list then, whatever the address still says.
    expect(await read({ q: 'codul', textTooLong: true })).toMatchObject({ mode: 'none', status: 'text-too-long', question: null })
  })

  it('answers loading, never the previous answer, while a question is read', async () => {
    const previous = answerOf([actHit('1', 'Legea nr. 1/2000')])
    expect(await read({ q: 'codul muncii', answer: { status: 'pending' } })).toMatchObject({ mode: 'search', status: 'loading' })
    const stale = await read({ q: 'codul muncii', answer: { status: 'ready', data: previous, stale: true } })
    expect(stale).toMatchObject({ status: 'loading' })
    expect(stale).not.toHaveProperty('rows')
    // A citation's answer waits for the resolver, as the page does.
    expect(await read({ q: 'Legea 98/2016', answer: { status: 'ready', data: previous, stale: false }, resolving: true })).toMatchObject({ status: 'loading' })
    expect(await read({ q: 'codul muncii', answer: { status: 'error' } })).toMatchObject({ status: 'error' })
  })

  it('leads with the act a citation names, and lists the rest in page order with source-reported status', async () => {
    const out = await read({
      q: 'Legea 98/2016',
      answer: { status: 'ready', data: answerOf([actHit('72159', 'Legea nr. 98/2016', 'modificat'), actHit('80000', 'HG nr. 395/2016', null)], { engine: 'postgres' }), stale: false },
      resolveHits: [LAW_98],
    })
    expect(out['changesMayBeMissingAfter']).toBe(LEGAL_CHANGES_KNOWN_UNTIL)
    expect(out).toMatchObject({ status: 'ready', outcome: 'matches', lead: { actId: '72159', citation: 'Legea nr. 98/2016', reportedStatus: 'modificat', url: `${SITE}/legislation/acts/72159` } })
    expect(out['rows']).toEqual([expect.objectContaining({ actId: '80000', reportedStatus: null, automatedDescription: 'Rezumat automat.', issuer: { slug: 'parlamentul', label: expect.any(String) } })])
    expect(out['search']).toMatchObject({ engine: 'postgres', searched: 'numbers-and-names', totalMatches: 2, totalIsLowerBound: false, repealedActsIncluded: true })
  })

  it('says whether the list can hold repealed acts, as the page searches', async () => {
    const included = async (q: string, search: Record<string, unknown> = {}, engine = 'opensearch') =>
      ((await read({ q, filters: readSearchFilters(search), answer: { status: 'ready', data: answerOf([actHit('80000', 'HG nr. 395/2016', null)], { engine }), stale: false } }))['search'] as { readonly repealedActsIncluded: boolean }).repealedActsIncluded
    expect(await included('codul muncii')).toBe(false)
    // One citation and no filter finds its act whatever its status; a number not held is searched among the words.
    expect(await included('Legea 98/2016', {}, 'postgres')).toBe(true)
    expect(await included('legea 393/2004')).toBe(false)
    expect(await included('Legea 98/2016', { tip: 'lege' })).toBe(false)
    // With its year as a filter it may come from the numbers too, and then without repealed acts.
    expect(await included('Legea 98/2016', { an: '2016' }, 'postgres')).toBe(false)
    expect(await included('codul muncii', { historical: true })).toBe(true)
    expect(await included('codul muncii', { stare: 'abrogat' })).toBe(true)
    // One status by name, and no repealed act among them.
    for (const stare of ['in-vigoare', 'abrogat-partial', 'iesit-din-vigoare']) expect(await included('Legea 98/2016', { stare }), stare).toBe(false)
  })

  it('says with the lead which law rejected an ordinance, as the card does', async () => {
    const rejected = { ...actHit('97858', 'OUG nr. 15/2000', 'iesit-din-vigoare'), rejectedBy: { actId: '144315', name: 'Legea nr. 117/2001' } }
    const lead = { kind: 'act', value: '97858', label: 'OUG nr. 15/2000', score: 1, hint: 'iesit-din-vigoare' }
    expect(await read({ q: 'OUG 15/2000', answer: { status: 'ready', data: answerOf([rejected]), stale: false }, resolveHits: [lead] })).toMatchObject({
      lead: { reportedStatus: 'iesit-din-vigoare', repeal: null, rejectedBy: { citation: 'Legea nr. 117/2001', url: `${SITE}/legislation/acts/144315` } },
    })
  })

  it('gives no lead under a filter that narrows, and offers several acts under one citation as candidates', async () => {
    const data = answerOf([])
    const narrowed = await read({ q: 'Legea 98/2016', filters: { ...NO_SEARCH_FILTERS, tip: ['decret'] }, answer: { status: 'ready', data, stale: false }, resolveHits: [LAW_98] })
    expect(narrowed).toMatchObject({ lead: null, candidates: [], outcome: 'no-matches' })
    const several = await read({ q: 'Legea 98/2016', answer: { status: 'ready', data, stale: false }, resolveHits: [LAW_98, { ...LAW_98, value: '99999', label: 'Decizia nr. 98/2016', hint: null }] })
    expect(several['lead']).toBeNull()
    expect(several['candidates']).toEqual([
      { actId: '72159', label: 'Legea nr. 98/2016', reportedStatus: 'modificat', url: `${SITE}/legislation/acts/72159` },
      { actId: '99999', label: 'Decizia nr. 98/2016', reportedStatus: null, url: `${SITE}/legislation/acts/99999` },
    ])
  })

  it('says when no act here carries the number asked for, once the resolver has answered', async () => {
    const asked = { q: 'legea 393/2004', answer: { status: 'ready' as const, data: answerOf([actHit('5', 'Legea nr. 216/2005')]), stale: false } }
    expect(await read(asked)).toMatchObject({ outcome: 'matches', citedActMissingFromData: true, search: { searched: 'numbers-names-titles-and-text', repealedActsIncluded: false } })
    expect(await read({ ...asked, resolved: false })).toMatchObject({ citedActMissingFromData: false })
    expect(await read({ ...asked, resolveHits: [LAW_98] })).toMatchObject({ citedActMissingFromData: false })
  })

  it('links a matched provision to its edition and place, with the consolidation it came from', async () => {
    const section = (nodePath: string, documentId: string): LegalSearchSectionHit => ({
      actId: '72159',
      documentId,
      nodePath,
      nodeLabel: 'Articolul 10',
      snippet: 'Autoritatea <em>contractantă</em> are dreptul',
      servedForm: { documentId, versionKind: 'consolidare', versionDate: '2024-01-01', caveat: 'unofficial_consolidation', portalLabelRaw: null, portalLabelDate: '2024-01-01' },
      actCitation: 'Legea nr. 98/2016',
    })
    const out = await read({ q: 'autoritate contractantă', answer: { status: 'ready', data: answerOf([actHit('72159', 'Legea nr. 98/2016')], { sections: [section('1.10', 'f123'), section('2.1', '54260')] }), stale: false } })
    const [row] = out['rows'] as readonly { readonly matchedProvisions: readonly { readonly url: string; readonly fragments: readonly string[]; readonly edition: unknown }[] }[]
    const [first, second] = row?.matchedProvisions ?? []
    // A path or a legacy id that reads as a number travels quoted: it reads back as the same text.
    expect(searchOf(first?.url)).toEqual({ doc: 'f123', nod: '1.10' })
    expect(searchOf(second?.url)).toEqual({ doc: '54260', nod: '2.1' })
    expect(first?.fragments).toEqual(['Autoritatea contractantă are dreptul'])
    expect(first?.edition).toMatchObject({ documentId: 'f123', unofficialConsolidation: true, portalNoteDate: '2024-01-01' })
  })

  it('returns at most 25 rows and says the page shows more', async () => {
    const acts = Array.from({ length: 30 }, (_, index) => actHit(String(1000 + index), `Legea nr. ${index + 1}/2020`))
    const out = await read({ q: 'achiziții', answer: { status: 'ready', data: answerOf(acts, { actsTotal: null, totalsExhaustive: false }), stale: false } })
    expect(out).toMatchObject({ rowsOnPage: 30, truncated: true })
    expect(out['rows']).toHaveLength(25)
    expect(out['search']).toMatchObject({ totalMatches: null, totalIsLowerBound: false })
  })

  it('keeps matches the engine could not load apart from no matches, and names a partial search', async () => {
    expect(await read({ q: 'codul muncii', answer: { status: 'ready', data: answerOf([], { unhydratedHits: 4 }), stale: false } })).toMatchObject({ status: 'ready', outcome: 'matches-not-loaded', unloadedMatches: 4, rows: [] })
    const none = await read({ q: 'concediu', answer: { status: 'ready', data: answerOf([], { degraded: true, caveats: ['semantic search unavailable', 'Un server a răspuns parțial.'] }), stale: false } })
    expect(none).toMatchObject({ status: 'ready', outcome: 'no-matches', rows: [], search: { searched: 'partial', semanticSearch: 'unavailable', degraded: true, serverCaveats: ['Un server a răspuns parțial.'] } })
  })

  it('keeps the act a citation names when the search itself loaded nothing, never „no results"', async () => {
    // The resolver names one act; the engine matched acts it could not load: the page shows the lead card above its notice.
    const unloaded = await read({ q: 'Legea 98/2016', answer: { status: 'ready', data: answerOf([], { unhydratedHits: 3 }), stale: false }, resolveHits: [LAW_98] })
    expect(unloaded).toMatchObject({ status: 'ready', outcome: 'lead-only', unloadedMatches: 3, lead: { actId: '72159', citation: 'Legea nr. 98/2016', reportedStatus: 'modificat' }, rows: [] })
    // The status gate hid the act from the search: the lead still stands.
    expect(await read({ q: 'Legea 98/2016', answer: { status: 'ready', data: answerOf([]), stale: false }, resolveHits: [LAW_98] })).toMatchObject({ outcome: 'lead-only', unloadedMatches: 0, lead: { actId: '72159' } })
    // A name's one candidate, offered as a possible match: not „no matches" either.
    expect(await read({ q: 'codul silvic', answer: { status: 'ready', data: answerOf([]), stale: false }, resolveHits: [{ ...LAW_98, value: '777', label: 'Codul silvic', hint: 'in-vigoare' }] })).toMatchObject({
      outcome: 'resolver-candidates-only',
      lead: null,
      possibleMatch: { actId: '777' },
    })
  })

  it('keeps the language the address names on the links it returns', async () => {
    const data = answerOf([actHit('72159', 'Legea nr. 98/2016')])
    const linkOf = async (overrides: Partial<LegislationFinderToolsContext>) => searchOf(((await read({ q: 'achiziții', answer: { status: 'ready', data, stale: false }, ...overrides }))['rows'] as readonly { readonly url: string }[])[0]?.url)
    expect(await linkOf({})).toEqual({})
    expect(await linkOf({ addressLang: 'ro', locale: 'en' })).toEqual({ lang: 'ro' })
    expect(await linkOf({ locale: 'en' })).toEqual({ lang: 'en' })
  })

  it('reads the filtered act list’s first page only, and the sign-in gate as such', async () => {
    const filters = { ...NO_SEARCH_FILTERS, tip: ['lege'] }
    const firstPage: LegalActsPage = { items: [{ ...actHit('72159', 'Legea nr. 98/2016').act, name: null }], endCursor: 'c1', totalCount: 4210 }
    expect(await read({ filters, readBrowse: () => ({ status: 'ready', firstPage, morePages: true }) })).toMatchObject({
      mode: 'filtered-act-list',
      status: 'ready',
      order: 'most-cited-first',
      totalActs: 4210,
      rows: [{ actId: '72159', citation: 'Legea nr. 98/2016', url: `${SITE}/legislation/acts/72159` }],
      laterPages: 'not-returned',
    })
    expect(await read({ filters, readBrowse: () => ({ status: 'error', signInRequired: true }) })).toMatchObject({ status: 'sign-in-required' })
  })

  it('reads the act list from the query cache, without a request', () => {
    const client = new QueryClient()
    const filter = browseFilter({ ...NO_SEARCH_FILTERS, tip: ['lege'] })
    expect(readFinderBrowse(client, filter)).toEqual({ status: 'pending' })
    const page: LegalActsPage = { items: [], endCursor: null, totalCount: 0 }
    client.setQueryData(finderBrowseQueryKey(filter), { pages: [page], pageParams: [null] })
    expect(readFinderBrowse(client, filter)).toEqual({ status: 'ready', firstPage: page, morePages: false })
  })
})

describe('get_legal_act', () => {
  const read = (overrides: Partial<LegalActToolsContext> = {}) => run(buildLegalActTools(actContext(overrides)), 'get_legal_act')

  it('counts no listed match in the proven issue as probable', async () => {
    const proven = { moIssueId: '39441', partCode: 'PI', issueNumber: 14, issueYear: 2015, issueDate: '2015-01-08', pdfUrl: null }
    const { act } = actContext()
    const listed = [{ ...proven, resolution: 'cluster', matchedVia: null }, { ...proven, moIssueId: '39442', issueNumber: 15, resolution: 'cluster', matchedVia: null }]
    expect(await read({ act: { ...act, gazettePublications: listed, gazetteLink: { ...proven, proof: 'archive' } } })).toMatchObject({
      publication: { issueNumber: 14, basis: 'gazette-match' },
      probableGazetteMatches: 1,
    })
  })

  it('keeps the source-reported status, entry into force, publication and edition apart, each with its evidence', async () => {
    const out = await read()
    expect(out).toMatchObject({
      url: `${SITE}/legislation/acts/900001`,
      act: { actId: '900001', citation: 'Hotărârea nr. 206/1996', dataSource: 'legal_v2' },
      reportedStatus: { value: 'in-vigoare', origin: 'bridged-from-previous-corpus', contradictedAbrogations: 0 },
      changesMayBeMissingAfter: LEGAL_CHANGES_KNOWN_UNTIL,
      entryIntoForce: null,
      // No sure gazette match: the Portal's own masthead line, for the day the original came out.
      publication: { gazette: 'Monitorul Oficial', issueNumber: 67, issueDate: '1996-04-03', basis: 'portal-masthead', portalUrl: 'https://legislatie.just.ro/Public/DetaliiDocumentAfis/900011' },
      text: { status: 'ready', parts: null },
      contents: { status: 'ready', entries: 3, articles: 2 },
    })
    expect(out['edition']).toMatchObject({
      request: { doc: null, state: 'none' },
      shown: { documentId: 'f900012', kind: 'consolidare', date: '2024-03-12', dateIs: 'portal-consolidation-date', unofficialConsolidation: true, selection: 'site-default', defaultBasis: 'canonical' },
      serverDefaultBasis: 'current',
    })
    // The edition's own link pins it: the site default may move on when the corpus is updated.
    expect(searchOf((out['edition'] as { readonly shown: { readonly url: string } }).shown.url)).toEqual({ doc: 'f900012' })
  })

  it('says when the act’s facts are left out, and names no publication then', async () => {
    const context = actContext()
    expect(await read({ act: { ...context.act, withheldReason: 'several_acts', status: null } })).toMatchObject({ factsWithheld: 'several_acts', publication: null, reportedStatus: { value: null } })
    expect(await read()).toMatchObject({ factsWithheld: null })
  })

  it('says when a text repeals the act, since when the act is repealed and by which law', async () => {
    const context = actContext()
    const stated = { ...context.act, bridgedFields: ['links', 'summary'], repeal: { from: '2026-08-25', by: { actId: '2861289', name: 'Legea nr. 169/2026' } } }
    expect((await read({ act: { ...stated, status: 'abrogat' } }))['reportedStatus']).toMatchObject({
      value: 'abrogat',
      origin: 'stated-in-legal-text',
      repeal: { state: 'repealed', from: '2026-08-25', by: { citation: 'Legea nr. 169/2026', url: `${SITE}/legislation/acts/2861289` } },
    })
    // Read against the texts, with no whole repeal in force: no text states this status.
    const reviewed = { modifiedByCount: 0, contradictedAbrogations: 0, abrogatedByCount: 0, futureEventCount: 0, signal: 'reviewed_text' }
    expect((await read({ act: { ...stated, status: 'modificat', statusEvidence: reviewed, repeal: { from: '2999-12-31', by: null } } }))['reportedStatus']).toMatchObject({
      value: 'modificat',
      origin: 'reviewed-against-legal-texts',
      repeal: { state: 'repeal-ahead', from: '2999-12-31', by: null },
    })
    expect((await read({ act: { ...stated, status: null, repeal: null } }))['reportedStatus']).toMatchObject({ origin: 'not-held', repeal: null })
    expect((await read())['reportedStatus']).toMatchObject({ repeal: null, rejectedBy: null })
    // An ordinance that Parliament rejected: out of force, with the law that says so, and no repeal.
    expect((await read({ act: { ...stated, status: 'iesit-din-vigoare', statusEvidence: reviewed, repeal: null, rejectedBy: { actId: '144315', name: 'Legea nr. 117/2001' } } }))['reportedStatus']).toMatchObject({
      value: 'iesit-din-vigoare',
      origin: 'stated-in-legal-text',
      repeal: null,
      rejectedBy: { citation: 'Legea nr. 117/2001', url: `${SITE}/legislation/acts/144315` },
    })
  })

  it('lists the editions newest first, with on-site links only for those with text here', async () => {
    const editions = (await read())['editions'] as { readonly total: number; readonly rows: readonly { readonly documentId: string; readonly textOnSite: boolean; readonly onScreen: boolean; readonly url: string | null }[] }
    expect(editions.total).toBe(3)
    expect(editions.rows.map((row) => [row.documentId, row.textOnSite, row.onScreen])).toEqual([
      ['f900012', true, true],
      ['f900013', false, false],
      ['f900011', true, false],
    ])
    expect(editions.rows[1]?.url).toBeNull()
  })

  it('names an edition the address asked for as requested, never as the site default', async () => {
    const shown = findVersion(legalActDetailV2Fixture, 'f900011')
    const out = await read({ requestedDoc: 'f900011', docRequest: 'own', documentId: 'f900011', shown, renderedDocumentId: 'f900011' })
    expect(out['edition']).toMatchObject({ request: { doc: 'f900011', state: 'own' }, shown: { documentId: 'f900011', kind: 'original', unofficialConsolidation: false, selection: 'requested', date: '1996-04-03', rendered: true } })
  })

  it('says a refused ?doc= was refused, labels the default shown beside the notice, and drops its ?nod=', async () => {
    const out = await read({ requestedDoc: 'nu-este-al-actului', requestedNod: 'r10', docRequest: 'refused' })
    expect(out['edition']).toMatchObject({ request: { doc: 'nu-este-al-actului', state: 'refused' }, shown: { documentId: 'f900012', selection: 'default-after-refused-request', rendered: true } })
    expect(out['provisionRequest']).toEqual({ nod: 'r10', state: 'ignored-with-refused-doc' })
  })

  it('tells the version list’s metadata from the rendered edition', async () => {
    const shown = findVersion(legalActDetailV2Fixture, 'f900011')
    // The edition asked for is named while its text loads, but not as rendered; the previous render does not count.
    const loading = await read({ requestedDoc: 'f900011', docRequest: 'own', documentId: 'f900011', shown, renderedDocumentId: null, text: { status: 'loading' } })
    expect(loading['edition']).toMatchObject({ shown: { documentId: 'f900011', rendered: false } })
    const otherServed = await read({ renderedDocumentId: 'f900011' })
    expect(otherServed['edition']).toMatchObject({ shown: { documentId: 'f900012', rendered: false } })
  })

  it('gives an edition only its own Portal page, never the act’s', async () => {
    const own = findVersion(legalActDetailV2Fixture, 'f900011')
    const withoutPage = own === null ? null : { ...own, sourceUrl: null }
    const out = await read({ requestedDoc: 'f900011', docRequest: 'own', documentId: 'f900011', shown: withoutPage, renderedDocumentId: 'f900011' })
    expect(out['edition']).toMatchObject({ shown: { documentId: 'f900011', portalUrl: null } })
    // The act's Portal page stays, under its own name.
    expect(out['portalUrl']).toBe('https://legislatie.just.ro/Public/DetaliiDocumentAfis/900012')
  })

  it('keeps the language the address names on its links', async () => {
    const out = await read({ addressLang: 'ro', locale: 'en' })
    expect(searchOf(out['url'])).toEqual({ lang: 'ro' })
    expect(searchOf((out['edition'] as { readonly shown: { readonly url: string } }).shown.url)).toEqual({ doc: 'f900012', lang: 'ro' })
  })

  it('names no edition while an old page id resolves, and none when no edition has text', async () => {
    expect((await read({ requestedDoc: '54260', docRequest: 'resolving', documentId: null, shown: null, text: { status: 'resolving' } }))['edition']).toMatchObject({ shown: null, request: { state: 'resolving' } })
    expect((await read({ documentId: null, shown: null, text: { status: 'none' } }))['text']).toEqual({ status: 'none' })
  })

  it('says the latest form has no text, and that the edition shown is the latest one that has', async () => {
    const out = await read({ act: legalActDetailV2LatestNotAvailableFixture })
    expect(out['edition']).toMatchObject({ shown: { documentId: 'f900012', defaultBasis: 'latest_available' }, serverDefaultBasis: 'latest_not_available', newerFormsWithoutText: 1 })
  })

  it('lists the server\'s notices among the act\'s facts, with the Portal page only when it is the Portal\'s public page', async () => {
    const differ = { ...LEGAL_ACT_NEWER_VERSION_NOTICE, kind: 'text_may_differ', portalUrl: 'https://legislatie.just.ro/api/acts/234679', pageId: null, newestListedDate: null, newestListedLabel: null, newerVersions: null }
    const elsewhere = { ...LEGAL_ACT_NEWER_VERSION_NOTICE, portalUrl: 'https://example.org/Public/DetaliiDocumentAfis/234679', newerVersions: null }
    const act = { ...legalActDetailV2Fixture, notices: [LEGAL_ACT_NEWER_VERSION_NOTICE, differ, elsewhere] }
    const out = await read({ act })
    expect(out['notices']).toEqual([
      { kind: 'newer_version_not_served', portalUrl: 'https://legislatie.just.ro/Public/DetaliiDocumentAfis/234679', newestListedDate: '2026-08-08', newestListedLabel: 'Consolidarea din 08.08.2026', newerVersions: 4 },
      { kind: 'text_may_differ', portalUrl: null, newestListedDate: null, newestListedLabel: null, newerVersions: null },
      { kind: 'newer_version_not_served', portalUrl: null, newestListedDate: '2026-08-08', newestListedLabel: 'Consolidarea din 08.08.2026', newerVersions: null },
    ])
    // The act's facts, not the edition's: get_act_provision's edition carries none (Codex, 9 December 2026).
    expect(out['edition']).not.toHaveProperty('notices')
    const provision = await run(buildLegalActTools(actContext({ act })), 'get_act_provision', { nod: '1.2' })
    expect(provision['edition']).toBeDefined()
    expect(provision['edition']).not.toHaveProperty('notices')
    expect((await read())['notices']).toEqual([])
  })

  it('reports a text that failed by its kind', async () => {
    expect((await read({ text: { status: 'failed', failure: { kind: 'restricted', retryable: false } } }))['text']).toEqual({ status: 'failed', failure: { kind: 'restricted', renderStatus: null, retryable: false } })
  })
})

describe('get_act_provision', () => {
  const ask = (input: Record<string, unknown>, overrides: Partial<LegalActToolsContext> = {}) => run(buildLegalActTools(actContext(overrides)), 'get_act_provision', input)
  const rendered = (texts: Record<string, string>) => (path: string) => (path in texts ? { text: texts[path] ?? '', notesOmitted: 1, repealMark: 'no-mark' as const, isNote: false } : null)

  it('quotes an article of the edition shown, with its place and a link pinned to edition and provision', async () => {
    const out = await ask({ article: 'art. 8¹' }, { readRendered: rendered({ '1.2': 'Articolul 8^1 (1) Autoritatea contractantă publică anunțul.' }) })
    expect(out).toMatchObject({
      status: 'ready',
      citation: { act: 'Hotărârea nr. 206/1996', provision: 'Articolul 8^1', path: '1.2', within: ['Capitolul I - Dispoziții generale'] },
      edition: { shown: { documentId: 'f900012', unofficialConsolidation: true, date: '2024-03-12' } },
      text: 'Articolul 8^1 (1) Autoritatea contractantă publică anunțul.',
      textState: 'whole',
      changesMayBeMissingAfter: LEGAL_CHANGES_KNOWN_UNTIL,
      amendmentNotesOmitted: 1,
    })
    expect(searchOf(out['url'])).toEqual({ doc: 'f900012', nod: '1.2' })
  })

  it('takes a path below a heading, and names the heading it is in', async () => {
    const out = await ask({ nod: '1.2.3' }, { readRendered: rendered({ '1.2.3': '(3) Termenul este de 10 zile.' }) })
    expect(out).toMatchObject({ status: 'ready', citation: { provision: null, path: '1.2.3', within: ['Capitolul I - Dispoziții generale', 'Articolul 8^1'] }, text: '(3) Termenul este de 10 zile.' })
  })

  it('does not quote a heading above a path whose own block is not on the page', async () => {
    const out = await ask({ nod: '1.2.3' }, { readRendered: rendered({ '1.2': 'Articolul 8^1 (1) …' }) })
    expect(out).toEqual({ status: 'path-not-verified', asked: { nod: '1.2.3' }, nearestHeading: { nod: '1.2', label: 'Articolul 8^1' }, edition: expect.any(Object) })
  })

  it('offers the places an article number names when the act uses it more than once', async () => {
    const annexed: readonly LegalOutlineEntry[] = [
      ...OUTLINE,
      { documentId: 'f900012', path: '2', nodeKind: 'anexa', label: 'Anexa nr. 1', numberKey: '1', numberStatus: 'parsed', depth: 1, orderIndex: 3, charStart: 6000, charEnd: 9000 },
      { documentId: 'f900012', path: '2.1', nodeKind: 'articol', label: 'Articolul 1', numberKey: '1', numberStatus: 'parsed', depth: 7, orderIndex: 4, charStart: 6100, charEnd: 6112 },
    ]
    const out = await ask({ article: '1' }, { outline: { status: 'ready', entries: annexed }, readRendered: rendered({ '1.1': 'Articolul 1 Obiectul legii.', '2.1': 'Articolul 1 Anexă.' }) })
    expect(out).toMatchObject({
      status: 'ambiguous',
      choicesTotal: 2,
      choices: [
        { nod: '1.1', label: 'Articolul 1', within: ['Capitolul I - Dispoziții generale'] },
        { nod: '2.1', label: 'Articolul 1', within: ['Anexa nr. 1'] },
      ],
    })
    expect(out).not.toHaveProperty('text')
    expect(out).not.toHaveProperty('url')
    // The choice, by its path, is quoted.
    expect(await ask({ nod: '2.1' }, { outline: { status: 'ready', entries: annexed }, readRendered: rendered({ '2.1': 'Articolul 1 Anexă.' }) })).toMatchObject({ status: 'ready', text: 'Articolul 1 Anexă.', citation: { within: ['Anexa nr. 1'] } })
  })

  it('quotes nothing and links nothing under a refused ?doc=, even with the default text rendered', async () => {
    const out = await ask({ article: '1' }, { requestedDoc: 'nu-este-al-actului', docRequest: 'refused', readRendered: rendered({ '1.1': 'Articolul 1 Obiectul legii.' }) })
    expect(out).toEqual({ status: 'edition-refused', request: { doc: 'nu-este-al-actului' }, edition: expect.objectContaining({ request: { doc: 'nu-este-al-actului', state: 'refused' } }) })
  })

  it('quotes nothing and links nothing while the rendered edition is not the one asked for, or is not the act’s own', async () => {
    const words = rendered({ '1.1': 'Articolul 1 Obiectul legii.' })
    // The render served another edition than the reader asked for.
    expect(await ask({ article: '1' }, { renderedDocumentId: 'f900011', readRendered: words })).toEqual({ status: 'edition-unverified', edition: expect.any(Object) })
    // No render has succeeded yet for this edition.
    expect(await ask({ article: '1' }, { renderedDocumentId: null, readRendered: words })).toEqual({ status: 'edition-unverified', edition: expect.any(Object) })
    // An id that is not one of the act's documents: no link could pin it, so no citation.
    expect(await ask({ nod: '1.1' }, { documentId: 'f777', renderedDocumentId: 'f777', readRendered: words })).toEqual({ status: 'edition-unverified', edition: expect.any(Object) })
  })

  it('cuts a long provision and says so, and gives no words for a part of the text not loaded', async () => {
    const long = await ask({ article: '1' }, { readRendered: rendered({ '1.1': 'a'.repeat(PROVISION_TEXT_MAX + 50) }) })
    expect(long).toMatchObject({ textState: 'truncated', textChars: PROVISION_TEXT_MAX + 50 })
    expect(String(long['text'])).toHaveLength(PROVISION_TEXT_MAX + 1)
    expect(await ask({ article: '1' })).toMatchObject({ status: 'ready', text: null, textState: 'not-loaded' })
  })

  it('answers loading, unavailable or not found instead of another edition’s words', async () => {
    // The previous edition's words are still in the page while the next loads: none of them is quoted.
    const stillOnPage = rendered({ '1.1': 'Articolul 1 Obiectul legii.' })
    expect(await ask({ article: '1' }, { text: { status: 'resolving' }, readRendered: stillOnPage })).toEqual({ status: 'loading' })
    expect(await ask({ article: '1' }, { text: { status: 'loading' }, readRendered: stillOnPage })).toEqual({ status: 'loading' })
    // Asked for again, answered anew or refused, and the page not drawn yet.
    expect(await ask({ article: '1' }, { textSettled: () => false, readRendered: stillOnPage })).toEqual({ status: 'loading' })
    const failed = await ask({ article: '1' }, { text: { status: 'failed', failure: { kind: 'transport', retryable: true } }, readRendered: stillOnPage })
    expect(failed).toMatchObject({ status: 'text-unavailable' })
    expect(failed).not.toHaveProperty('text', expect.any(String))
    expect(failed).not.toHaveProperty('url')
    expect(await ask({ article: '1' }, { outline: { status: 'loading', entries: [] } })).toEqual({ status: 'loading' })
    expect(await ask({ article: '1' }, { text: { status: 'failed', failure: { kind: 'unavailable', renderStatus: 'not_loaded', retryable: false } } })).toMatchObject({
      status: 'text-unavailable',
      text: { status: 'failed', failure: { renderStatus: 'not_loaded' } },
    })
    expect(await ask({ article: '99' })).toMatchObject({ status: 'not-found', asked: { article: '99' }, articlesInContents: 2 })
    expect(await ask({ nod: '7.7' })).toMatchObject({ status: 'not-found' })
    expect(await ask({ article: '1' }, { outline: { status: 'failed', entries: [] } })).toMatchObject({ status: 'contents-unavailable' })
  })

  it.each([
    [{ article: '1', nod: '1.1' }],
    [{}],
    [{ article: 'x'.repeat(41) }],
    [{ section: '1' }],
  ])('refuses %o, naming the field', async (input) => {
    await expect(ask(input)).rejects.toThrow(/^Invalid input: /u)
  })

  it('accepts the documented examples', () => {
    for (const example of [{ article: '5' }, { article: '8^1' }, { article: 'art. 8¹' }, { nod: '1.10' }]) expect(ActProvisionInput.safeParse(example).success).toBe(true)
  })
})
