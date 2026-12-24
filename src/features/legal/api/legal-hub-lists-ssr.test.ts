import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HUB_CODES } from '../lib/legal-hub-codes'
import { hubChangesCountKey, hubChangesKey, hubCodesDatesKey, hubCodesHeldKey, hubCodesKey } from '../lib/legal-hub-lists'

/** The API behind the bands' own adapters: one answer per operation. */
const api = vi.hoisted(() => ({ answers: {} as Record<string, (variables: Record<string, unknown>) => unknown>, calls: [] as string[] }))
vi.mock('@/lib/graphql/graphql-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/graphql/graphql-client')>()),
  graphqlQuery: vi.fn(async (_query: string, variables: Record<string, unknown>, options: { readonly operationName: string }) => {
    api.calls.push(options.operationName)
    return api.answers[options.operationName]?.(variables)
  }),
}))

const TODAY = '2026-12-24'
const OPEN = { indexing: 'OPEN', indexingReason: 'OPEN' }
const aliased = (variables: Record<string, unknown>, answer: (actId: string) => unknown) => Object.fromEntries(Object.entries(variables).map(([alias, actId]) => [alias, answer(String(actId))]))
const change = (actId: string, source: string | null = null) => ({
  node: {
    eventId: `e${actId}`,
    eventKind: 'modificare',
    effectiveDate: '2026-12-01',
    eventSource: 'portal',
    actId,
    displayCitation: `OUG nr. ${actId}`,
    status: 'IN_VIGOARE',
    sourceAct: source === null ? null : { actId: source, displayCitation: `Legea nr. ${source}`, summary: { description: 'Ce spune rezumatul legii' } },
  },
})

/** A fresh server process: nothing kept. */
async function freshServer() {
  vi.resetModules()
  return import('./legal-hub-lists-ssr')
}
const seedOf = (seeds: readonly { readonly queryKey: readonly unknown[]; readonly data: unknown }[], key: readonly unknown[]) => seeds.find((seed) => JSON.stringify(seed.queryKey) === JSON.stringify(key))

describe('the lists of the legislation hub, read on the server', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_LEGAL_USE_LIVE_API', 'true')
    api.calls = []
    api.answers = {
      legislationHubCodes: (variables) =>
        aliased(variables, (actId) =>
          actId === '66150'
            ? { canonicalDocumentId: null, newerNotAvailable: 4, canonical: null, defaultBasis: 'latest_not_available', latestAvailableDocumentId: 'f238982', notices: [] }
            : { canonicalDocumentId: `f${actId}`, newerNotAvailable: 0, canonical: { versionDate: '2026-05-03' }, defaultBasis: 'current', latestAvailableDocumentId: `f${actId}`, notices: [] },
        ),
      legislationHubCodesDates: (variables) =>
        aliased(variables, () => ({ documents: [{ documentId: 'f238982', versionKind: 'consolidare', caveat: null, versionDate: '2026-05-08', portalLabelDate: '2026-05-08', firstPublicationDate: null }] })),
      legislationActsIndexing: (variables) => aliased(variables, () => OPEN),
      legislationChangesFeed: () => ({ legalRecentChanges: { pageInfo: { hasNextPage: true, endCursor: 'c' }, edges: [change('121318', '168745'), change('53515')] } }),
      legislationChangesCount: () => ({ legalRecentChanges: { totalCount: 7 } }),
    }
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })

  it('fills the codes band\'s own reads: every code\'s text, and the older form\'s date', async () => {
    const { readHubListsForSsr } = await freshServer()
    const seeds = await readHubListsForSsr(TODAY)
    const texts = seedOf(seeds, hubCodesKey)?.data as ReadonlyMap<string, unknown>
    expect([...texts.keys()]).toEqual(HUB_CODES.map((code) => code.actId))
    expect(seedOf(seeds, hubCodesHeldKey)?.data).toEqual([])
    const dates = seedOf(seeds, hubCodesDatesKey([{ actId: '66150', documentId: 'f238982' }]))?.data as ReadonlyMap<string, unknown>
    expect(dates.get('66150')).toBe('2026-05-08')
  })

  it('holds back the link of a code whose page is not in search, and of one whose signal does not read', async () => {
    api.answers.legislationActsIndexing = (variables) =>
      aliased(variables, (actId) => {
        if (actId === '33629') return { indexing: 'CLOSED', indexingReason: 'A_REASON_OF_TOMORROW' }
        if (actId === '6753') return null
        // Closed for its class alone: its page stays in search (`legalActAccess`).
        if (actId === '66150') return { indexing: 'CLOSED', indexingReason: 'UNPLACED' }
        return OPEN
      })
    const { readHubListsForSsr } = await freshServer()
    expect(seedOf(await readHubListsForSsr(TODAY), hubCodesHeldKey)?.data).toEqual(['33629', '6753'])
  })

  it('fills the changes band\'s own reads, without the summaries the band does not show', async () => {
    const { readHubListsForSsr } = await freshServer()
    const seeds = await readHubListsForSsr(TODAY)
    const feed = seedOf(seeds, hubChangesKey(TODAY))?.data as { readonly items: readonly { readonly actId: string; readonly sourceAct: { readonly displayCitation: string } | null }[] }
    expect(feed.items.map((item) => item.actId)).toEqual(['121318', '53515'])
    expect(feed.items[0]?.sourceAct?.displayCitation).toBe('Legea nr. 168745')
    expect(JSON.stringify(feed)).not.toContain('rezumatul')
    expect(seedOf(seeds, hubChangesCountKey('2026-11-25', TODAY))?.data).toBe(7)
  })

  it('leaves the changes to the browser when one act they name is not in search, the changing act included', async () => {
    for (const closed of ['53515', '168745']) {
      api.answers.legislationActsIndexing = (variables) => aliased(variables, (actId) => (actId === closed ? { indexing: 'CLOSED', indexingReason: 'A_REASON_OF_TOMORROW' } : OPEN))
      const { readHubListsForSsr } = await freshServer()
      const seeds = await readHubListsForSsr(TODAY)
      expect(seedOf(seeds, hubChangesKey(TODAY))).toBeUndefined()
      expect(seedOf(seeds, hubChangesCountKey('2026-11-25', TODAY))).toBeUndefined()
      expect(seedOf(seeds, hubCodesKey)).toBeDefined()
    }
  })

  it('asks for the signal of all the acts of a list in one request, once for every render', async () => {
    const { readHubListsForSsr } = await freshServer()
    await Promise.all([readHubListsForSsr(TODAY), readHubListsForSsr(TODAY)])
    await readHubListsForSsr(TODAY)
    // One per list: the codes and the changes.
    expect(api.calls.filter((name) => name === 'legislationActsIndexing')).toHaveLength(2)
    expect(api.calls).toHaveLength(6)
  })

  it('fills nothing for a list whose signal could not be read, and leaves the other list alone', async () => {
    api.answers.legislationActsIndexing = (variables) => {
      if (Object.keys(variables).length === HUB_CODES.length) throw new Error('down')
      return aliased(variables, () => OPEN)
    }
    const { readHubListsForSsr } = await freshServer()
    const seeds = await readHubListsForSsr(TODAY)
    expect(seedOf(seeds, hubCodesKey)).toBeUndefined()
    expect(seedOf(seeds, hubChangesKey(TODAY))).toBeDefined()
  })

  it('says when each list was read, so that the browser reads an old one again', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T08:00:00Z') })
    const { readHubListsForSsr } = await freshServer()
    await readHubListsForSsr(TODAY)
    vi.setSystemTime(new Date('2026-12-24T08:04:00Z'))
    const seeds = await readHubListsForSsr(TODAY)
    expect(new Set(seeds.map((seed) => seed.readAt))).toEqual(new Set([new Date('2026-12-24T08:00:00Z').getTime()]))
  })

  it('never serves lists kept from before an outage', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T08:00:00Z') })
    const { readHubListsForSsr } = await freshServer()
    expect(await readHubListsForSsr(TODAY)).not.toEqual([])
    api.answers = {}
    // The codes are kept twice their ten minutes, the changes twice their five.
    vi.setSystemTime(new Date('2026-12-24T08:12:00Z'))
    const later = await readHubListsForSsr(TODAY)
    expect(seedOf(later, hubCodesKey)).toBeDefined()
    expect(seedOf(later, hubChangesKey(TODAY))).toBeUndefined()
    vi.setSystemTime(new Date('2026-12-24T08:21:00Z'))
    expect(await readHubListsForSsr(TODAY)).toEqual([])
  })

  it('a count that could not be read leaves the rows of the changes in place', async () => {
    api.answers.legislationChangesCount = () => {
      throw new Error('down')
    }
    const { readHubListsForSsr } = await freshServer()
    const seeds = await readHubListsForSsr(TODAY)
    expect(seedOf(seeds, hubChangesKey(TODAY))).toBeDefined()
    expect(seedOf(seeds, hubChangesCountKey('2026-11-25', TODAY))).toBeUndefined()
  })

  it('asks a new day\'s changes anew', async () => {
    const { readHubListsForSsr } = await freshServer()
    await readHubListsForSsr(TODAY)
    const seeds = await readHubListsForSsr('2026-12-25')
    expect(seedOf(seeds, hubChangesKey('2026-12-25'))).toBeDefined()
    expect(seedOf(seeds, hubChangesKey(TODAY))).toBeUndefined()
  })
})
