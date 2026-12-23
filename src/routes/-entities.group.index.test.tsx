import { beforeAll, describe, expect, it, vi } from 'vitest'
import { getRouter } from '@/router'
import { parseAppSearch } from '@/lib/router-search-codec'
import { Route } from './entities.group.index'

const readRequestOriginMock = vi.hoisted(() => vi.fn<() => Promise<string | undefined>>())
// The request's origin lives in a request; here it is a stand-in.
vi.mock('@/lib/ssr/page-response', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/ssr/page-response')>()),
  readRequestOrigin: readRequestOriginMock,
}))

type LoaderData = { readonly requestSiteUrl: string | undefined }
type Head = { readonly meta?: readonly Record<string, string>[]; readonly links?: readonly Record<string, string>[]; readonly scripts?: readonly unknown[] }
type Options = {
  readonly loader: () => Promise<LoaderData>
  readonly head: (input: {
    readonly match: {
      readonly loaderData?: LoaderData
      readonly search: Record<string, unknown>
      readonly pathname: string
      readonly context: { readonly locale: 'ro' | 'en' }
    }
  }) => Head
}
const options = Route.options as unknown as Options

const headAt = (address: string, locale: 'ro' | 'en' = 'ro') =>
  options.head({ match: { loaderData: { requestSiteUrl: 'https://transparenta.eu' }, search: parseAppSearch(address), pathname: '/entities/group', context: { locale } } })

describe('/entities/group head', () => {
  it('names the page and keeps it out of the index', () => {
    const { meta, scripts } = headAt('')

    expect(meta?.find((entry) => 'title' in entry)?.title).toBe('Grup nou de instituții — Transparenta.eu')
    expect(meta?.find((entry) => entry.name === 'description')?.content).toBe('Alege cel puțin două instituții publice și vezi-le veniturile și cheltuielile la un loc.')
    expect(meta?.find((entry) => entry.name === 'robots')?.content).toBe('noindex,follow')
    expect(scripts ?? []).toEqual([])
  })

  it.each([
    ['ro', 'https://transparenta.eu/entities/group'],
    ['en', 'https://transparenta.eu/entities/group?lang=en'],
  ] as const)('has one canonical in %s, without the draft', (locale, href) => {
    const head = headAt('?cuis=4267117-4505359&name=Zona', locale)

    expect(head.links?.filter((link) => link.rel === 'canonical')).toEqual([{ rel: 'canonical', href }])
    expect(JSON.stringify(head)).not.toMatch(/4267117|Zona/u)
  })
})

describe('/entities/group loader', () => {
  it('carries the request’s origin to the browser, and nothing else', async () => {
    readRequestOriginMock.mockResolvedValueOnce('https://transparenta.eu')
    await expect(options.loader()).resolves.toEqual({ requestSiteUrl: 'https://transparenta.eu' })
  })

  it('never throws when the origin cannot be read', async () => {
    readRequestOriginMock.mockRejectedValueOnce(new Error('no request'))
    await expect(options.loader()).resolves.toEqual({ requestSiteUrl: undefined })
  })
})

describe('the addresses beside it', () => {
  let router: ReturnType<typeof getRouter>
  beforeAll(() => {
    router = getRouter()
  })

  it.each([
    ['/entities/group', '/entities/group/'],
    ['/entities/group/', '/entities/group/'],
    ['/entities/group/4267117-4505359', '/entities/group/$cuis'],
    ['/entities/4305857', '/entities/$cui'],
    ['/entities', '/entities/'],
  ])('%s is the page of %s', (address, routeId) => {
    expect(router.getMatchedRoutes(address).foundRoute?.id).toBe(routeId)
  })
})
