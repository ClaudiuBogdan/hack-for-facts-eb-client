import { beforeEach, describe, expect, it, vi } from 'vitest'

const { readPlaceForSsr, identityOptions, notFoundError } = vi.hoisted(() => ({
  readPlaceForSsr: vi.fn(),
  identityOptions: vi.fn((siruta: string) => ({ queryKey: ['elections-place', 'identity', siruta] })),
  notFoundError: new Error('not found'),
}))

vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => (options: Record<string, unknown>) => options,
  notFound: () => notFoundError,
}))
vi.mock('@/features/elections/place/api/place-api', () => ({ readPlaceForSsr }))
vi.mock('@/features/elections/place/hooks/use-place', () => ({ placeIdentityQueryOptions: identityOptions }))
// The request: a loader marks a page it could not read as a 503 (`markRecordUnread`).
const setResponseStatus = vi.hoisted(() => vi.fn())
vi.mock('@tanstack/react-start/server', () => ({ setResponseStatus }))
vi.mock('@/config/env', () => ({ getSiteUrl: () => 'https://transparenta.eu' }))
vi.mock('@/lib/i18n', () => ({ translatorFor: () => ({ _: (descriptor: { readonly message?: string; readonly values?: Record<string, unknown> }) => JSON.stringify(descriptor.values ?? descriptor) }) }))

const { Route } = await import('./$siruta')

type LoaderInput = {
  readonly context: { readonly queryClient: { readonly ensureQueryData: ReturnType<typeof vi.fn> } }
  readonly params: { readonly siruta: string }
  readonly abortController: AbortController
}
const route = Route as unknown as {
  readonly loader: (input: LoaderInput) => Promise<Record<string, unknown>>
  readonly head: (input: { readonly params: { readonly siruta: string }; readonly loaderData?: Record<string, unknown>; readonly match: { readonly context: { readonly locale: string; readonly siteUrl?: string } } }) => {
    readonly meta: readonly Record<string, string>[]
    readonly links: readonly Record<string, string>[]
    readonly scripts: readonly { readonly children: string }[]
  }
}

const input = (siruta: string, identity: unknown = IDENTITY): LoaderInput => ({
  context: { queryClient: { ensureQueryData: vi.fn(async () => identity) } },
  params: { siruta },
  abortController: new AbortController(),
})

async function asServerRender<T>(body: () => Promise<T>): Promise<T> {
  const realWindow = globalThis.window
  Reflect.deleteProperty(globalThis, 'window')
  try {
    return await body()
  } finally {
    Object.defineProperty(globalThis, 'window', { value: realWindow, configurable: true, writable: true })
  }
}

const IDENTITY = { siruta: '54975', name: 'MUNICIPIUL CLUJ-NAPOCA', countyCode: 'CJ', countyName: 'CLUJ', shape: 'locality' }

beforeEach(() => {
  setResponseStatus.mockReset()
  readPlaceForSsr.mockReset()
  identityOptions.mockClear()
})

describe('/alegeri/loc/$siruta', () => {
  it('is no page for an address that is not a SIRUTA, and asks nothing', async () => {
    await expect(route.loader(input('abc'))).rejects.toBe(notFoundError)
    await expect(asServerRender(() => route.loader(input('12345678')))).rejects.toBe(notFoundError)
    expect(readPlaceForSsr).not.toHaveBeenCalled()
  })

  it('answers 404 when neither identity source knows a well-formed SIRUTA', async () => {
    readPlaceForSsr.mockResolvedValue({ identity: null })
    await expect(asServerRender(() => route.loader(input('9999999')))).rejects.toBe(notFoundError)
  })

  it('answers an inconclusive identity lookup with a 503 the browser reads again, never a noindex', async () => {
    readPlaceForSsr.mockResolvedValue({})
    const loaderData = await asServerRender(() => route.loader(input('9999999')))
    const head = route.head({ params: { siruta: '9999999' }, loaderData, match: { context: { locale: 'ro' } } })
    expect(setResponseStatus).toHaveBeenCalledExactlyOnceWith(503)
    expect(head).toEqual({})
  })

  it('renders the place and its turnout on the server, and marks a failed read for the page to read again', async () => {
    readPlaceForSsr.mockResolvedValue({ identity: IDENTITY, turnouts: { p2025b: null } })
    await expect(asServerRender(() => route.loader(input('54975')))).resolves.toEqual({ siruta: '54975', identity: IDENTITY, turnouts: { p2025b: null } })
    const leads = { mayor2024: { first: { name: 'Ana Exemplu · PNL', votes: 60, share: 0.6, line: 'pnl' }, room: [12.5, 6.875] }, r2019a: { first: null } }
    readPlaceForSsr.mockResolvedValue({ identity: IDENTITY, leads })
    await expect(asServerRender(() => route.loader(input('54975')))).resolves.toEqual({ siruta: '54975', identity: IDENTITY, leads })
    readPlaceForSsr.mockResolvedValue({})
    await expect(asServerRender(() => route.loader(input('54975')))).resolves.toEqual({ siruta: '54975', recordUnread: true })
  })

  it('waits for the place’s small identity read in the browser, so the head names it and an unknown place is a 404', async () => {
    const loaderInput = input('54975')
    await expect(route.loader(loaderInput)).resolves.toEqual({ siruta: '54975', identity: IDENTITY })
    expect(loaderInput.context.queryClient.ensureQueryData).toHaveBeenCalledWith({ queryKey: ['elections-place', 'identity', '54975'] })
    expect(readPlaceForSsr).not.toHaveBeenCalled()
    await expect(route.loader(input('9999999', null))).rejects.toBe(notFoundError)
    // A failed read leaves the page its own retry.
    const failing = input('54975')
    failing.context.queryClient.ensureQueryData.mockRejectedValueOnce(new Error('offline'))
    await expect(route.loader(failing)).resolves.toEqual({ siruta: '54975' })
  })

  it('names the place with its county in the head, indexed, canonical on its own address', () => {
    const head = route.head({ params: { siruta: '54975' }, loaderData: { siruta: '54975', identity: IDENTITY }, match: { context: { locale: 'ro', siteUrl: 'https://request.example' } } })
    // The county is said unless the name already carries it (the entity head's rule).
    expect(head.meta[0]?.['title']).toMatch(/^Municipiul Cluj-Napoca — .* — Transparenta\.eu$/u)
    expect(head.meta).toContainEqual({ name: 'robots', content: 'index,follow' })
    expect(head.links).toContainEqual({ rel: 'canonical', href: 'https://request.example/alegeri/loc/54975' })
    const commune = route.head({ params: { siruta: '119386' }, loaderData: { siruta: '119386', identity: { siruta: '119386', name: 'SÂNGER', countyCode: 'MS', countyName: 'MUREȘ', shape: 'locality' } }, match: { context: { locale: 'ro' } } })
    expect(commune.meta[0]?.['title']).toMatch(/^Sânger \(Mureș\) — /u)
  })

  /** The head's three names of a place: its title, its structured data and the last step of its breadcrumb. */
  const namesOf = (name: string, countyCode: string, locale: string, shape = 'locality') => {
    const head = route.head({ params: { siruta: '1' }, loaderData: { siruta: '1', identity: { siruta: '1', name, countyCode, countyName: null, shape } }, match: { context: { locale } } })
    const [page, trail] = head.scripts.map(({ children }) => JSON.parse(children)) as [{ about: { name: string } }, { itemListElement: { name: string }[] }]
    return [head.meta[0]?.['title']?.split(' — ')[0], page.about.name, trail.itemListElement[trail.itemListElement.length - 1]?.name]
  }

  // The six places whose name holds their county's only inside a longer word („Alba" in „Albac").
  it.each([
    ['ALBAC', 'AB', 'Albac (Alba)'],
    ['VĂRĂDIA DE MUREȘ', 'AR', 'Vărădia de Mureș (Arad)'],
    ['ORAȘ OCNA SIBIULUI', 'SB', 'Oraș Ocna Sibiului (Sibiu)'],
    ['ORAȘ MIERCUREA SIBIULUI', 'SB', 'Oraș Miercurea Sibiului (Sibiu)'],
    ['POIANA SIBIULUI', 'SB', 'Poiana Sibiului (Sibiu)'],
    ['MUNICIPIUL TIMIȘOARA', 'TM', 'Municipiul Timișoara (Timiș)'],
  ])('says the county of %s everywhere the head names it', (name, countyCode, expected) => {
    for (const locale of ['ro', 'en']) expect(namesOf(name, countyCode, locale)).toEqual([expected, expected, expected])
  })

  it('leaves the county out where the name says it as a word, and for the Capital', () => {
    expect(namesOf('MUNICIPIUL SATU MARE', 'SM', 'ro')[0]).toBe('Municipiul Satu Mare')
    expect(namesOf('DĂRĂȘTI-ILFOV', 'IF', 'ro')[0]).toBe('Dărăști-Ilfov')
    for (const locale of ['ro', 'en']) expect(namesOf('MUNICIPIUL BUCUREȘTI', 'B', locale, 'capital')[0]).not.toContain('(')
  })

  it.each([['ro', ''], ['en', '?lang=en']])('gives the page one address in %s: its canonical, its structured data and its breadcrumb', (locale, query) => {
    const head = route.head({ params: { siruta: '54975' }, loaderData: { siruta: '54975', identity: IDENTITY }, match: { context: { locale, siteUrl: 'https://request.example' } } })
    const [page, trail] = head.scripts.map(({ children }) => JSON.parse(children)) as [{ '@type': string; url: string; inLanguage: string }, { itemListElement: { item: string }[] }]
    const address = `https://request.example/alegeri/loc/54975${query}`
    expect(head.links).toContainEqual({ rel: 'canonical', href: address })
    expect(page).toMatchObject({ '@type': 'WebPage', url: address, inLanguage: locale })
    expect(trail.itemListElement[trail.itemListElement.length - 1]?.item).toBe(address)
  })

  it('keeps a place the server could not read out of the index, naming no SIRUTA; a 404 has no head', () => {
    const head = route.head({ params: { siruta: '54975' }, loaderData: { siruta: '54975' }, match: { context: { locale: 'ro' } } })
    expect(head.meta).toContainEqual({ name: 'robots', content: 'noindex,follow' })
    expect(head.links.filter((link) => link['rel'] === 'canonical')).toEqual([])
    expect(JSON.stringify(head)).not.toContain('54975"}')
    expect(head.meta[0]?.['title']).not.toContain('SIRUTA')
    expect(route.head({ params: { siruta: '9999999' }, match: { context: { locale: 'ro' } } })).toEqual({})
  })
})
