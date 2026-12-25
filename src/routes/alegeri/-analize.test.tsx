import { beforeEach, describe, expect, it, vi } from 'vitest'
import { indexedLinks } from '@/test/route-head'

const { readMandatesForSsr, mandatesOptions } = vi.hoisted(() => ({
  readMandatesForSsr: vi.fn(),
  mandatesOptions: vi.fn(() => ({ queryKey: ['mandates'] })),
}))

vi.mock('@tanstack/react-router', () => ({ createFileRoute: () => (options: Record<string, unknown>) => options }))
vi.mock('@/features/elections/analytics/api/elections-analytics-ssr', () => ({ readLocalMandatesForSsr: readMandatesForSsr }))
vi.mock('@/features/elections/analytics/hooks/use-elections-analytics', () => ({ localMandatesQueryOptions: mandatesOptions }))
vi.mock('@/config/env', () => ({ getSiteUrl: () => 'https://transparenta.eu' }))
vi.mock('@/lib/i18n', () => ({ translatorFor: (locale: string) => ({ locale, _: (descriptor: unknown) => String(descriptor) }) }))

const { Route } = await import('./analize')

type LoaderInput = {
  readonly context: { readonly queryClient: { readonly prefetchQuery: ReturnType<typeof vi.fn> } }
  readonly deps: { readonly mandates: boolean }
  readonly abortController: AbortController
}
const route = Route as unknown as {
  readonly validateSearch: (search: unknown) => Record<string, unknown>
  readonly loader: (input: LoaderInput) => Promise<Record<string, unknown>>
  readonly headers: () => Record<string, string>
  readonly head: (input: { readonly match: { readonly context: { readonly locale: string }; readonly search: Record<string, unknown> } }) => {
    readonly meta: readonly Record<string, string>[]
    readonly links: readonly Record<string, string>[]
  }
}

const input = (mandates = true): LoaderInput => ({
  context: { queryClient: { prefetchQuery: vi.fn(() => new Promise(() => undefined)) } },
  deps: { mandates },
  abortController: new AbortController(),
})

/** Runs `body` with `globalThis.window` removed: the real loader-blocking sniff then says „server". */
async function asServerRender<T>(body: () => Promise<T>): Promise<T> {
  const realWindow = globalThis.window
  Reflect.deleteProperty(globalThis, 'window')
  try {
    return await body()
  } finally {
    Object.defineProperty(globalThis, 'window', { value: realWindow, configurable: true, writable: true })
  }
}

const MANDATES = { mayors: null, councillors: null, countyCouncil: { first: null, second: null }, counties: [], missing: [], mayorMissing: [], suspect: false }

beforeEach(() => {
  readMandatesForSsr.mockReset()
  mandatesOptions.mockClear()
})

describe('/alegeri/analize', () => {
  it('reads the view, its section and the county, and returns every key, an unreadable one as undefined', () => {
    expect(route.validateSearch(undefined)).toEqual({ tip: undefined, dupa: undefined, judet: undefined, alegere: undefined, partid: undefined })
    expect(route.validateSearch({ tip: 'harta', dupa: 'fluxuri', judet: 'CJ', lang: 'en' })).toEqual({ tip: 'harta', dupa: 'fluxuri', judet: 'CJ' })
    expect(route.validateSearch({ tip: 'nimic', dupa: 'nimic', judet: 'XX' })).toEqual({ tip: undefined, dupa: undefined, judet: undefined, alegere: undefined, partid: undefined })
    // A section is the view's own: the Mandate view (the default) has no „fluxuri"; „toString" is no view.
    expect(route.validateSearch({ dupa: 'fluxuri', tip: 'toString' })).toEqual({ tip: undefined, dupa: undefined, judet: undefined, alegere: undefined, partid: undefined })
    expect(route.validateSearch({ dupa: 'consiliu', judet: 'B' })).toEqual({ tip: undefined, dupa: 'consiliu', judet: 'B' })
  })

  it('reads the Hartă view’s election and party, drops an unknown one, and drops both on any other view', () => {
    expect(route.validateSearch({ tip: 'harta', alegere: 'eu2024', partid: 'aur' })).toMatchObject({ alegere: 'eu2024', partid: 'aur' })
    expect(route.validateSearch({ tip: 'harta', alegere: 'c1990', partid: 'other' })).toMatchObject({ alegere: undefined, partid: undefined })
    const elsewhere = route.validateSearch({ tip: 'partide', alegere: 'eu2024', partid: 'aur' })
    expect(Object.keys(elsewhere)).toEqual(expect.arrayContaining(['alegere', 'partid']))
    expect(elsewhere).toMatchObject({ alegere: undefined, partid: undefined })
  })

  it.each(['putere', 'primarii'])('retains the selected Diferențe year when validating a drill into %s', (dupa) => {
    const initial = route.validateSearch({ tip: 'harta', dupa: 'diferente', an: '2012', alegere: 'c2024', partid: 'pnl' })
    const drill = { ...initial, dupa, nivel: 'localitati', judet: 'CJ' }
    expect(route.validateSearch(drill)).toMatchObject({ ...drill, an: 2012 })
    expect(route.validateSearch({ ...drill, an: undefined }).an).toBeUndefined()
    expect(route.validateSearch({ ...drill, an: 2016 }).an).toBeUndefined()
  })

  it('starts the read in the browser and returns at once', async () => {
    const loaderInput = input()
    await expect(route.loader(loaderInput)).resolves.toEqual({})
    expect(loaderInput.context.queryClient.prefetchQuery).toHaveBeenCalledWith({ queryKey: ['mandates'] })
    expect(readMandatesForSsr).not.toHaveBeenCalled()
  })

  it('reads the mandates while server-rendering, and leaves a failed read to the page', async () => {
    readMandatesForSsr.mockResolvedValue(MANDATES)
    const loaderInput = input()
    await expect(asServerRender(() => route.loader(loaderInput))).resolves.toEqual({ mandates: MANDATES })
    expect(readMandatesForSsr).toHaveBeenCalledWith(loaderInput.abortController.signal)
    readMandatesForSsr.mockResolvedValue(undefined)
    await expect(asServerRender(() => route.loader(input()))).resolves.toEqual({})
  })

  it('reads the mandates only for the Mandate view, the default; another view reads nothing', async () => {
    const deps = (route as unknown as { readonly loaderDeps: (input: { readonly search: Record<string, unknown> }) => { readonly mandates: boolean } }).loaderDeps
    expect(deps({ search: { tip: undefined, judet: 'CJ', dupa: 'consiliu' } })).toEqual({ mandates: true })
    expect(deps({ search: { tip: 'mandate' } })).toEqual({ mandates: true })
    expect(deps({ search: { tip: 'curse', judet: 'CJ' } })).toEqual({ mandates: false })
    const loaderInput = input(false)
    await expect(asServerRender(() => route.loader(loaderInput))).resolves.toEqual({})
    await expect(route.loader(loaderInput)).resolves.toEqual({})
    expect(readMandatesForSsr).not.toHaveBeenCalled()
    expect(loaderInput.context.queryClient.prefetchQuery).not.toHaveBeenCalled()
  })

  it('indexes the bare page under its canonical address, and a reader’s question not at all', () => {
    const bare = route.head({ match: { context: { locale: 'ro' }, search: { tip: undefined, dupa: undefined, judet: undefined } } })
    expect(bare.links).toEqual(indexedLinks('https://transparenta.eu/alegeri/analize'))
    expect(bare.meta).toContainEqual({ name: 'robots', content: 'index,follow' })
    expect(bare.meta).toContainEqual({ property: 'og:url', content: 'https://transparenta.eu/alegeri/analize' })
    // The language is the site's key, not a question.
    const english = route.head({ match: { context: { locale: 'en' }, search: { lang: 'en', tip: undefined, dupa: undefined, judet: undefined } } })
    expect(english.links).toEqual(indexedLinks('https://transparenta.eu/alegeri/analize', 'en'))
    expect(english.meta).toContainEqual({ name: 'robots', content: 'index,follow' })
    const asked = route.head({ match: { context: { locale: 'ro' }, search: { tip: 'mandate', dupa: undefined, judet: 'CJ' } } })
    expect(asked.links).toEqual([])
    expect(asked.meta).toContainEqual({ name: 'robots', content: 'noindex,follow' })
  })

  it.each([
    [{ tip: 'harta', alegere: 'p2024a' }, /Hartă.*2024.*anulat/u],
    [{ tip: 'partide' }, /Partide/u],
    [{ tip: 'prezenta' }, /Prezență/u],
    [{ tip: 'referendum', referendum: 'r2007b' }, /Referendum.*25 noiembrie 2007/u],
    [{ tip: 'curse', an: 2024 }, /Cursele.*2024/u],
  ] as const)('describes the selected view and ballot %o', (search, expected) => {
    const { meta } = route.head({ match: { context: { locale: 'ro' }, search } })
    expect(meta.find((item) => item.title)?.title).toMatch(expected)
    const description = meta.find((item) => item.name === 'description')?.content
    expect(description?.length).toBeLessThanOrEqual(160)
    expect(description).not.toContain('Cine a obținut primăriile')
  })

  it('describes the Prezență view by ballot, not by voting day (O-FIX §M4 decision)', () => {
    const { meta } = route.head({ match: { context: { locale: 'ro' }, search: { tip: 'prezenta' } } })
    expect(meta.find((item) => item.name === 'description')?.content).toBe('Prezența la vot în țară și în străinătate, pe scrutine, județe și localități, la alegerile din 1990–2025.')
  })

  it('names the referendums view in its own title, not the local elections’, and keeps it out of the index', () => {
    const head = route.head({ match: { context: { locale: 'ro' }, search: { tip: 'referendum', dupa: undefined, judet: undefined } } })
    const text = JSON.stringify(head)
    expect(text).toContain('Referendumurile naționale, 1991–2019 — Transparenta.eu')
    expect(text).not.toContain('locale 2024')
    expect(head.meta).toContainEqual({ name: 'robots', content: 'noindex,follow' })
  })

  it('names the Curse year in its title, not the 2024 mandates', () => {
    const text = JSON.stringify(route.head({ match: { context: { locale: 'ro' }, search: { tip: 'curse', an: 2012, dupa: undefined, judet: 'CJ' } } }))
    expect(text).toContain('Cursele pentru primărie, alegerile locale 2012 — Transparenta.eu')
    expect(JSON.stringify(route.head({ match: { context: { locale: 'ro' }, search: { tip: 'curse', an: '2004b', dupa: undefined, judet: 'CJ' } } }))).toContain('alegerile locale 2004, turul 2')
  })

  it('is served once and never kept', () => {
    expect(route.headers()).toMatchObject({ 'CDN-Cache-Control': 'no-store' })
  })
})

it('keeps 2020 for Diferențe and names the selected mayor ballot', () => {
  const search = route.validateSearch({ tip: 'harta', dupa: 'diferente', nivel: 'localitati', an: '2020' })
  expect(search.an).toBe(2020)
  expect(JSON.stringify(route.head({ match: { context: { locale: 'ro' }, search } }))).toContain('Primari 2020')
})

it.each([
  ['primarii', '2004-2012', 'Primării · 2004 → 2012'],
  ['fluxuri', undefined, 'Fluxuri · 2020 → 2024'],
])('names the %s comparison in the document title', (dupa, pereche, expected) => {
  const search = { tip: 'harta', dupa, pereche, alegere: 'p2025b' }
  const { meta } = route.head({ match: { context: { locale: 'ro' }, search } })
  expect(meta.find(item => item.title)?.title).toContain(expected)
})

it.each([
  ['primarii', '2004-2012', 'Primăriile păstrate și cele schimbate între 2004 și 2012, pe județe și localități.'],
  ['fluxuri', undefined, 'Câte primării au trecut de la o linie politică la alta între 2020 și 2024.'],
])('describes the %s comparison in its own words (review, 13 December 2026)', (dupa, pereche, expected) => {
  const { meta } = route.head({ match: { context: { locale: 'ro' }, search: { tip: 'harta', dupa, pereche } } })
  const description = meta.find((item) => item.name === 'description')?.content
  expect(description).toBe(expected)
  expect(description?.length).toBeLessThanOrEqual(160)
})
