import { ShareWorkerPool } from '../share-images/pool'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { PNRR_FIXTURE_RELEASE_ID, pnrrFixtureFacts, pnrrFixtureOverview, pnrrFixtureRelease } from '../share-images/adapters/pnrr-share.fixture'
import {
  buildPnrrShareImageResponseHeaders,
  handlePnrrShareImageRequest,
  readPnrrShareImageFacts,
  type PnrrShareImageFacts,
} from './pnrr-share-image'

vi.mock('@/lib/graphql/graphql-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/graphql/graphql-client')>()),
  graphqlQuery: vi.fn(),
}))

// The share card must never build the legacy snapshot.
vi.mock('@/features/pnrr/seo/pnrr-seo-snapshot', () => {
  throw new Error('The PNRR share image must not build a raw-file snapshot')
})

const RELEASE_ID = PNRR_FIXTURE_RELEASE_ID
const makeRelease = pnrrFixtureRelease

// The image's model carries no release id: releases with the same visible figures share one rendering (the engine
// keys it by the model). A test that needs its own rendering gives its facts their own sum received.
const makeFacts = (releaseId = RELEASE_ID, received?: number): PnrrShareImageFacts => pnrrFixtureFacts({ releaseId, ...(received === undefined ? {} : { received }) })

// The image's model (pnrrShareModel) is tested in src/server/share-images/templates/pnrr.test.tsx.

function answerGraphql({
  release = () => ({ pnrrCurrentRelease: makeRelease() }),
}: {
  readonly release?: () => unknown
} = {}) {
  vi.mocked(graphqlQuery).mockImplementation((async (
    _query: string,
    variables?: Record<string, unknown>,
    options?: { readonly operationName?: string },
  ) => {
    switch (options?.operationName) {
      case 'PnrrRelease':
        return release()
      case 'PnrrCapabilities':
        return {
          pnrrCapabilities: [
            {
              id: 'payments',
              releaseId: (variables as { assertReleaseId: string }).assertReleaseId,
              state: 'abstained',
              reasonCodes: ['payment_policy_pending'],
              limitation: null,
            },
          ],
        }
      default:
        throw new Error(`Unexpected PNRR read ${options?.operationName}`)
    }
  }) as typeof graphqlQuery)
}

const operations = () =>
  vi.mocked(graphqlQuery).mock.calls.map(([, , options]) => options?.operationName)

describe('readPnrrShareImageFacts', () => {
  const fetchSpy = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('fetch', fetchSpy)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('reads the active release, and the overview /pnrr shows only from the server memory: no API overview, no project page, no raw file', async () => {
    answerGraphql()
    const readOverview = vi.fn(() => pnrrFixtureOverview())

    const facts = await readPnrrShareImageFacts(undefined, undefined, readOverview)

    expect(facts?.release.releaseId).toBe(RELEASE_ID)
    expect(facts?.overview.meta).toEqual({ officialAllocatedTotalEur: 20_110_000_000, officialReceivedTotalEur: 13_270_000_000 })
    expect(readOverview).toHaveBeenCalledWith(RELEASE_ID)
    expect(operations()).not.toContain('PnrrOverview')
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('fails while the release model is not in memory, and starts loading it beside the request, so that the next try finds it', async () => {
    answerGraphql()
    const warm = vi.fn()

    await expect(readPnrrShareImageFacts(undefined, undefined, () => null, warm)).rejects.toThrow('not in memory')
    expect(warm.mock.calls).toEqual([[RELEASE_ID]])

    // In memory: nothing to load.
    warm.mockClear()
    await readPnrrShareImageFacts(undefined, undefined, () => pnrrFixtureOverview(), warm)
    expect(warm).not.toHaveBeenCalled()
  })

  it('reads no facts under an abstained release', async () => {
    answerGraphql({ release: () => ({ pnrrCurrentRelease: makeRelease(RELEASE_ID, 'abstained') }) })
    const readOverview = vi.fn(() => pnrrFixtureOverview())

    expect(await readPnrrShareImageFacts(undefined, undefined, readOverview)).toBeNull()
    expect(readOverview).not.toHaveBeenCalled()
  })

  it('refuses an overview built from another release', async () => {
    answerGraphql()

    await expect(readPnrrShareImageFacts(undefined, undefined, () => pnrrFixtureOverview({ releaseId: 'pnrr-release-v1:other' }), vi.fn())).rejects.toThrow('not in memory')
  })

  it('gives up at its deadline instead of holding the request open', async () => {
    vi.mocked(graphqlQuery).mockImplementation(((
      _query: string,
      _variables?: Record<string, unknown>,
      options?: { readonly signal?: AbortSignal },
    ) =>
      new Promise((_resolve, reject) => {
        options?.signal?.addEventListener('abort', () => reject(options.signal?.reason))
      })) as typeof graphqlQuery)

    await expect(readPnrrShareImageFacts(10)).rejects.toThrow()
  })
})

describe('handlePnrrShareImageRequest', () => {
  afterEach(() => vi.restoreAllMocks())
  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47])

  it('reuses the rendering for the active release', async () => {
    const render = vi.spyOn(ShareWorkerPool.prototype, 'run').mockResolvedValue(png)
    const facts = makeFacts('pnrr-release-v1:render-once')
    const readFacts = vi.fn().mockResolvedValue(facts)

    const first = await handlePnrrShareImageRequest(
      new Request(`https://transparenta.eu/pnrr/share-image.png?release=${encodeURIComponent(facts.release.releaseId)}`),
      { readFacts },
    )
    const second = await handlePnrrShareImageRequest(
      new Request('https://transparenta.eu/pnrr/share-image.png?components=%5B%22C7%22%5D'),
      { readFacts },
    )

    expect(first.status).toBe(200)
    expect(second.status).toBe(200)
    expect(first.headers.get('cache-control')).toContain('max-age=3600')
    expect(render).toHaveBeenCalledTimes(1)
    expect(render.mock.calls[0]?.[0].data).toMatchObject({ who: 'Planul de redresare: bani de la UE' })
  })

  it('does not put the new release under an older share URL', async () => {
    const render = vi.spyOn(ShareWorkerPool.prototype, 'run').mockResolvedValue(png)
    const facts = makeFacts('pnrr-release-v1:current')
    const response = await handlePnrrShareImageRequest(
      new Request('https://transparenta.eu/pnrr/share-image.png?release=older'),
      { readFacts: async () => facts },
    )

    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(render).not.toHaveBeenCalled()
  })

  it('serves the section card, uncached, when the API has no active release', async () => {
    const render = vi.spyOn(ShareWorkerPool.prototype, 'run').mockResolvedValue(png)

    const response = await handlePnrrShareImageRequest(
      new Request('https://transparenta.eu/pnrr/share-image.png'),
      { readFacts: async () => null },
    )

    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(render).not.toHaveBeenCalled()
  })

  it('asks to come again when the card could not be drawn', async () => {
    vi.spyOn(ShareWorkerPool.prototype, 'run').mockRejectedValue(new Error('no fonts'))
    const response = await handlePnrrShareImageRequest(
      new Request('https://transparenta.eu/pnrr/share-image.png'),
      {
        readFacts: async () => makeFacts('pnrr-release-v1:render-fails', 11.1e9),
      },
    )

    expect(response.status).toBe(503)
    expect(response.headers.get('cache-control')).toBe('no-store')
  })
})

describe('buildPnrrShareImageResponseHeaders', () => {
  it('builds cacheable and fallback response headers', () => {
    expect(buildPnrrShareImageResponseHeaders({ cacheable: true })).toMatchObject({
      'content-type': 'image/png',
      'cdn-cache-control': expect.stringContaining('max-age=3600'),
    })
    expect(buildPnrrShareImageResponseHeaders({ cacheable: false })).toEqual({
      'content-type': 'image/png',
      'cache-control': 'no-store',
    })
  })
})

it('uses Romanian despite an English cookie and Accept-Language, and English only for lang=en', async () => {
  const readFacts = async () => makeFacts('pnrr-release-v1:language-fixture', 12.2e9)
  const url = 'https://example.test/pnrr/share-image.png'
  const headers = { Cookie: 'user-locale=en', 'Accept-Language': 'en-GB,en;q=0.9' }
  const draw = vi.spyOn(ShareWorkerPool.prototype, 'run')
  try {
    const implicit = await handlePnrrShareImageRequest(new Request(url, { headers }), { readFacts })
    const explicitRo = await handlePnrrShareImageRequest(new Request(url + '?lang=ro'), { readFacts })
    const explicitEn = await handlePnrrShareImageRequest(new Request(url + '?lang=en'), { readFacts })
    const bytes = Buffer.from(await implicit.arrayBuffer())
    expect(implicit.headers.get('cache-control')).toContain('s-maxage')
    expect(bytes.equals(Buffer.from(await explicitRo.arrayBuffer()))).toBe(true)
    expect(bytes.equals(Buffer.from(await explicitEn.arrayBuffer()))).toBe(false)
    expect(draw.mock.calls.map(([job]) => job.locale)).toEqual(['ro', 'en'])
    expect(draw.mock.calls[0][0].data).toMatchObject({ who: 'Planul de redresare: bani de la UE' })
    expect(draw.mock.calls[1][0].data).toMatchObject({ who: 'Recovery plan: money from the EU' })
  } finally {
    draw.mockRestore()
  }
})
