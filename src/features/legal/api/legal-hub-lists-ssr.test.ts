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
const seedOf = (seeds: readonly { readonly queryKey: readonly unknown[]; readonly data: unknown; readonly readAt: number }[], key: readonly unknown[]) => seeds.find((seed) => JSON.stringify(seed.queryKey) === JSON.stringify(key))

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

  it('names the codes without a link while their signal could not be read, and leaves the changes alone', async () => {
    api.answers.legislationActsIndexing = (variables) => {
      if (Object.keys(variables).length === HUB_CODES.length) throw new Error('down')
      return aliased(variables, () => OPEN)
    }
    const { readHubListsForSsr } = await freshServer()
    const seeds = await readHubListsForSsr(TODAY)
    expect(seedOf(seeds, hubCodesKey)).toBeDefined()
    expect(seedOf(seeds, hubCodesHeldKey)?.data).toEqual(HUB_CODES.map((code) => code.actId))
    expect(seedOf(seeds, hubChangesKey(TODAY))).toBeDefined()
  })

  it('fills no changes while the signal of their acts could not be read', async () => {
    api.answers.legislationActsIndexing = (variables) => {
      if (Object.keys(variables).length !== HUB_CODES.length) throw new Error('down')
      return aliased(variables, () => OPEN)
    }
    const { readHubListsForSsr } = await freshServer()
    const seeds = await readHubListsForSsr(TODAY)
    expect(seedOf(seeds, hubChangesKey(TODAY))).toBeUndefined()
    expect(seedOf(seeds, hubCodesHeldKey)?.data).toEqual([])
  })

  /** Every answer of the API takes this long. */
  async function slowApi(ms: number, run: () => Promise<void>) {
    vi.useFakeTimers()
    const { graphqlQuery } = await import('@/lib/graphql/graphql-client')
    const quick = vi.mocked(graphqlQuery).getMockImplementation()
    vi.mocked(graphqlQuery).mockImplementation(async (...args) => {
      await new Promise((resolve) => setTimeout(resolve, ms))
      return quick?.(...args)
    })
    try {
      await run()
    } finally {
      if (quick) vi.mocked(graphqlQuery).mockImplementation(quick)
    }
  }

  it('the first render after a start waits for the lists, so that its page has their links too', async () => {
    await slowApi(600, async () => {
      const { readHubListsForSsr } = await freshServer()
      const settled = vi.fn()
      void readHubListsForSsr(TODAY).then(settled)
      await vi.advanceTimersByTimeAsync(1_200)
      expect(settled).toHaveBeenCalledTimes(1)
      const seeds = settled.mock.calls[0]?.[0] as Awaited<ReturnType<typeof readHubListsForSsr>>
      expect(seedOf(seeds, hubCodesKey)).toBeDefined()
      expect(seedOf(seeds, hubCodesHeldKey)?.data).toEqual([])
      expect(seedOf(seeds, hubChangesKey(TODAY))).toBeDefined()
    })
  })

  it('holds a render 2.5 s at most, however slow the API, and the next one finds the answers', async () => {
    await slowApi(3_000, async () => {
      const { readHubListsForSsr } = await freshServer()
      const settled = vi.fn()
      void readHubListsForSsr(TODAY).then(settled)
      await vi.advanceTimersByTimeAsync(2_499)
      expect(settled).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(1)
      expect(settled).toHaveBeenCalledExactlyOnceWith([])
      await vi.advanceTimersByTimeAsync(4_000)
      expect(seedOf(await readHubListsForSsr(TODAY), hubChangesKey(TODAY))).toBeDefined()
    })
  })

  it('says when each list was read, so that the browser reads an old one again', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T08:00:00Z') })
    const { readHubListsForSsr } = await freshServer()
    await readHubListsForSsr(TODAY)
    vi.setSystemTime(new Date('2026-12-24T08:04:00Z'))
    const seeds = await readHubListsForSsr(TODAY)
    expect(new Set(seeds.map((seed) => seed.readAt))).toEqual(new Set([new Date('2026-12-24T08:00:00Z').getTime()]))
  })

  it('serves what it kept through an outage: the changes for six hours, the codes and their signal for a day', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T04:00:00Z') })
    const { readHubListsForSsr } = await freshServer()
    expect(await readHubListsForSsr(TODAY)).not.toEqual([])
    api.answers = {}
    vi.setSystemTime(new Date('2026-12-24T09:59:00Z'))
    expect(seedOf(await readHubListsForSsr(TODAY), hubChangesKey(TODAY))).toBeDefined()
    vi.setSystemTime(new Date('2026-12-24T10:01:00Z'))
    const later = await readHubListsForSsr(TODAY)
    expect(seedOf(later, hubChangesKey(TODAY))).toBeUndefined()
    expect(seedOf(later, hubCodesHeldKey)?.data).toEqual([])
    vi.setSystemTime(new Date('2026-12-25T04:01:00Z'))
    expect(await readHubListsForSsr('2026-12-25')).toEqual([])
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

  it('a count slower than a render waits leaves the rows of the changes in place, and is there for a later page', async () => {
    vi.useFakeTimers()
    api.answers.legislationChangesCount = () => new Promise((resolve) => setTimeout(() => resolve({ legalRecentChanges: { totalCount: 7 } }), 3_400))
    const { readHubListsForSsr } = await freshServer()
    const first = readHubListsForSsr(TODAY)
    await vi.advanceTimersByTimeAsync(2_500)
    expect(seedOf(await first, hubChangesKey(TODAY))).toBeDefined()
    expect(seedOf(await first, hubChangesCountKey('2026-11-25', TODAY))).toBeUndefined()
    await vi.advanceTimersByTimeAsync(1_000)
    expect(seedOf(await readHubListsForSsr(TODAY), hubChangesCountKey('2026-11-25', TODAY))?.data).toBe(7)
  })

  it('a count that never answers costs no later page its rows', async () => {
    vi.useFakeTimers()
    api.answers.legislationChangesCount = () => new Promise(() => undefined)
    const { readHubListsForSsr } = await freshServer()
    void readHubListsForSsr(TODAY)
    // Past the limit of a read itself.
    await vi.advanceTimersByTimeAsync(11_000)
    const later = readHubListsForSsr(TODAY)
    await vi.advanceTimersByTimeAsync(0)
    expect(seedOf(await later, hubChangesKey(TODAY))).toBeDefined()
  })

  it.each([
    ['could not be read', () => { throw new Error('down') }],
    ['name an act that is not in search', null],
  ])('a render waits for no count when the rows %s', async (_why, feed) => {
    vi.useFakeTimers()
    if (feed) api.answers.legislationChangesFeed = feed
    else api.answers.legislationActsIndexing = (variables) => aliased(variables, (actId) => (actId === '168745' ? { indexing: 'CLOSED', indexingReason: 'REPEALED' } : OPEN))
    api.answers.legislationChangesCount = () => new Promise(() => undefined)
    const { readHubListsForSsr } = await freshServer()
    let seeds: Awaited<ReturnType<typeof readHubListsForSsr>> | null = null
    void readHubListsForSsr(TODAY).then((read) => void (seeds = read))
    await vi.advanceTimersByTimeAsync(50)
    expect(seeds).not.toBeNull()
    expect(seedOf(seeds ?? [], hubCodesKey)).toBeDefined()
    expect(seedOf(seeds ?? [], hubChangesKey(TODAY))).toBeUndefined()
    // The count's own read goes on: it started with the rows.
    expect(api.calls).toContain('legislationChangesCount')
  })

  it('a count read more than five minutes before the rows does not stand beside them, as after a failed read of the count', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T08:00:00Z') })
    const { readHubListsForSsr } = await freshServer()
    await readHubListsForSsr(TODAY)
    api.answers.legislationChangesCount = () => {
      throw new Error('down')
    }
    const later = new Date('2026-12-24T08:06:00Z').getTime()
    vi.setSystemTime(later)
    // Starts the next reads behind the kept answers.
    await readHubListsForSsr(TODAY)
    await vi.waitFor(async () => {
      const seeds = await readHubListsForSsr(TODAY)
      expect(seedOf(seeds, hubChangesKey(TODAY))?.readAt).toBe(later)
      expect(seedOf(seeds, hubChangesCountKey('2026-11-25', TODAY))).toBeUndefined()
    })
  })

  it.each([
    ['later the same day', '2026-12-24T08:00:00Z', '2026-12-24T08:06:00Z', '2026-12-24', '2026-11-25'],
    ['just after midnight', '2026-12-24T21:58:00Z', '2026-12-24T22:01:00Z', '2026-12-25', '2026-11-26'],
  ])('a count read more than five minutes after the rows, or on the next day, does not stand beside them, as after a failed read of the rows: %s', async (_when, before, after, day, since) => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(before) })
    const { readHubListsForSsr } = await freshServer()
    await readHubListsForSsr(TODAY)
    api.answers.legislationChangesFeed = () => {
      throw new Error('down')
    }
    vi.setSystemTime(new Date(after))
    // Starts the next reads behind the kept answers; the count's is here after it.
    await readHubListsForSsr(day)
    await vi.waitFor(() => expect(api.calls.filter((name) => name === 'legislationChangesCount')).toHaveLength(2))
    await new Promise((resolve) => setTimeout(resolve, 0))
    const seeds = await readHubListsForSsr(day)
    expect(seedOf(seeds, hubChangesKey(day))).toBeDefined()
    expect(seedOf(seeds, hubChangesCountKey(since, day))).toBeUndefined()
  })

  it('lets the dated rows of the day before stand while the new day\'s are read, without the count of its last thirty days', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T21:58:00Z') })
    const { readHubListsForSsr } = await freshServer()
    await readHubListsForSsr(TODAY)
    vi.setSystemTime(new Date('2026-12-24T22:01:00Z'))
    const seeds = await readHubListsForSsr('2026-12-25')
    const rows = seedOf(seeds, hubChangesKey('2026-12-25'))
    expect(rows?.data).toMatchObject({ items: [{ actId: '121318', effectiveDate: '2026-12-01' }, { actId: '53515' }] })
    // Three minutes old, and yet the browser has to read the new day's list.
    expect(rows?.readAt).toBe(0)
    expect(seedOf(seeds, hubChangesCountKey('2026-11-26', '2026-12-25'))).toBeUndefined()
    await vi.waitFor(async () => {
      const next = await readHubListsForSsr('2026-12-25')
      expect(seedOf(next, hubChangesCountKey('2026-11-26', '2026-12-25'))?.data).toBe(7)
      expect(seedOf(next, hubChangesKey('2026-12-25'))?.readAt).toBe(new Date('2026-12-24T22:01:00Z').getTime())
    })
  })
})
