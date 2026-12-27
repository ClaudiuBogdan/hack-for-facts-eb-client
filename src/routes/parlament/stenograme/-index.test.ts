import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ParliamentSpeechesSearchSchema,
  ParliamentStenogramReaderSearchSchema,
} from '@/schemas/parliament-search'

const routeStub = vi.fn((options: Record<string, unknown>) => options)
const createFileRouteMock = vi.fn(() => routeStub)
const cacheHeadersMock = vi.fn((opts: Record<string, unknown>) => ({
  'cache-control': 'public',
  ...opts,
}))

vi.mock('@tanstack/react-router', () => ({
  createFileRoute: createFileRouteMock,
}))
vi.mock('@/lib/http-cache', () => ({
  createPublicPageCacheHeaders: cacheHeadersMock,
}))

describe('/parlament/stenograme routes', () => {
  beforeEach(() => {
    vi.resetModules()
    routeStub.mockClear()
    createFileRouteMock.mockClear()
    cacheHeadersMock.mockClear()
  })

  it('list route sets public page cache headers for a whole page and the search schema', async () => {
    const { Route } = await import('../_lists/stenograme/index')
    const route = Route as unknown as {
      headers: (context: { loaderData?: unknown }) => unknown
      validateSearch: { parse: (input: unknown) => unknown }
    }
    // Identity varies across vi.resetModules() — assert the lenient behavior.
    expect(route.validateSearch.parse({ camera: 'junk', an: '2026' })).toEqual({
      an: 2026,
    })
    route.headers({ loaderData: { complete: true } })
    expect(cacheHeadersMock).toHaveBeenCalledWith({
      sharedMaxAgeSeconds: 600,
      staleWhileRevalidateSeconds: 3600,
    })
  })

  it('list route reads a person across legislatures, and numbers the router parsed out of text keys', () => {
    // `q=2024` reaches the schema as a number: it stays the words typed.
    expect(ParliamentSpeechesSearchSchema.parse({ q: 2024 })).toEqual({ q: '2024' })
    // A person's id stays a number, so the links that carry it write it unquoted (no redirect to `"29283"`).
    expect(ParliamentSpeechesSearchSchema.parse({ persoana: 29283 })).toEqual({ persoana: 29283 })
    expect(ParliamentSpeechesSearchSchema.parse({ persoana: ' 29283 ', vorbitor: '2:2024:248' })).toEqual({ persoana: 29283, vorbitor: '2:2024:248' })
    // Digits only: anything else is dropped here, never sent to the API (where it failed the whole read).
    expect(ParliamentSpeechesSearchSchema.parse({ persoana: 'p-12' })).toEqual({})
    expect(ParliamentSpeechesSearchSchema.parse({ persoana: '12a', vorbitor: '2:2024:248' })).toEqual({ vorbitor: '2:2024:248' })
    expect(ParliamentSpeechesSearchSchema.parse({ persoana: -5 })).toEqual({})
    // A decimal the router parsed out of `q` is the words typed too (the shared number-as-text reader, fix pass 2).
    expect(ParliamentSpeechesSearchSchema.parse({ persoana: '', q: 1.5 })).toEqual({ q: '1.5' })
  })

  it('legacy speech route sets cache headers, and a standalone turn is not indexed (gsc-duplicates-20261207)', async () => {
    const { Route } = await import('./$speechKey')
    const route = Route as unknown as {
      headers: (context: { loaderData?: unknown }) => unknown
      head: (context: { loaderData?: unknown; match: { context: { locale: 'ro' | 'en' } } }) => { meta?: Array<{ name?: string; content?: string }> }
    }
    route.headers({ loaderData: undefined })
    expect(cacheHeadersMock).toHaveBeenCalled()
    expect(route.head({ loaderData: { status: 'unlisted' }, match: { context: { locale: 'ro' } } }).meta).toContainEqual({ name: 'robots', content: 'noindex,follow' })
  })

  it('sitting reader route validates `interventie` and caches publicly', async () => {
    const { Route } = await import('./sedinte.$sessionKey')
    const route = Route as unknown as {
      headers: (context: { loaderData?: unknown }) => unknown
      head: (context: never) => { meta: Array<{ title?: string }> }
      validateSearch: { parse: (input: unknown) => unknown }
    }
    expect(
      route.validateSearch.parse({ interventie: 'canon:sp:3', junk: 1 }),
    ).toEqual({ interventie: 'canon:sp:3' })
    route.headers({ loaderData: undefined })
    expect(cacheHeadersMock).toHaveBeenCalledWith({
      sharedMaxAgeSeconds: 600,
      staleWhileRevalidateSeconds: 3600,
    })
    // The sitting names itself from the record the server read (gsc-duplicates-20261207).
    const facts = { kind: 'sitting', path: '/parlament/stenograme/sedinte/cdep%3A8980', chamber: 'camera_deputatilor', date: '2026-02-25', speeches: 179, speakers: 63, transcribed: true }
    const head = route.head({ loaderData: { status: 'found', facts }, match: { context: { locale: 'ro', siteUrl: 'https://transparenta.eu' }, search: {} } } as never)
    expect(head.meta[0]?.title).toContain('Stenograma: Ședința Camerei Deputaților din 25 februarie 2026')
  })
})

describe('ParliamentSpeechesSearchSchema (lenient URL contract)', () => {
  it('accepts a full, valid search and RESTORES every facet', () => {
    expect(
      ParliamentSpeechesSearchSchema.parse({
        view: 'interventii',
        an: '2026',
        camera: 'senat',
        vorbitor: '2:2020:12',
        from: '2026-01-01',
        to: '2026-03-31',
        q: 'buget',
        disponibilitate: 'PARTIAL',
      }),
    ).toEqual({
      view: 'interventii',
      an: 2026,
      camera: 'senat',
      vorbitor: '2:2020:12',
      from: '2026-01-01',
      to: '2026-03-31',
      q: 'buget',
      disponibilitate: 'PARTIAL',
    })
  })

  it('restores a shared sittings URL with the availability facet', () => {
    expect(
      ParliamentSpeechesSearchSchema.parse({
        camera: 'comun',
        disponibilitate: 'SOURCE_ONLY',
        an: '2025',
      }),
    ).toEqual({ camera: 'comun', disponibilitate: 'SOURCE_ONLY', an: 2025 })
  })

  it('the DEFAULT view renders with no params at all', () => {
    expect(ParliamentSpeechesSearchSchema.parse({})).toEqual({})
  })

  it('junk never throws — bad facets fall to undefined', () => {
    const parsed = ParliamentSpeechesSearchSchema.parse({
      view: 'grafice', // not a view
      an: 'abc',
      camera: 'plen',
      vorbitor: '  ',
      from: '2026-99-99', // impossible calendar date
      to: 'yesterday',
      q: 'x'.repeat(500), // oversized
      disponibilitate: 'MAYBE',
    })
    expect(parsed).toEqual({})
  })

  it('an unknown availability value never leaks into a GraphQL enum', () => {
    expect(
      ParliamentSpeechesSearchSchema.parse({ disponibilitate: 'complete' })
        .disponibilitate,
    ).toBeUndefined()
  })
})

describe('ParliamentStenogramReaderSearchSchema', () => {
  it('accepts a canonical key', () => {
    expect(
      ParliamentStenogramReaderSearchSchema.parse({
        interventie: 'canon:cdep:9043:718',
      }),
    ).toEqual({ interventie: 'canon:cdep:9043:718' })
  })

  it('accepts a LEGACY key — old shared links keep landing correctly', () => {
    expect(
      ParliamentStenogramReaderSearchSchema.parse({
        interventie: 'cdep:cdep_stenogram:9043:9:718',
      }),
    ).toEqual({ interventie: 'cdep:cdep_stenogram:9043:9:718' })
  })

  it('drops a blank interventie rather than requesting an empty highlight', () => {
    expect(
      ParliamentStenogramReaderSearchSchema.parse({ interventie: '   ' }),
    ).toEqual({})
    expect(ParliamentStenogramReaderSearchSchema.parse({})).toEqual({})
  })

  it('junk never throws', () => {
    expect(
      ParliamentStenogramReaderSearchSchema.parse({ interventie: 42 }),
    ).toEqual({})
  })
})

describe('the reader speaker filter param (`vorbitori`)', () => {
  const parse = (input: unknown) =>
    ParliamentStenogramReaderSearchSchema.parse(input)

  it('accepts ONE speaker as a bare string', () => {
    expect(parse({ vorbitori: 'Ion Popescu' })).toEqual({
      vorbitori: ['Ion Popescu'],
    })
  })

  it('accepts a repeated param as an array, in order', () => {
    expect(parse({ vorbitori: ['Ion Popescu', 'Maria Ionescu'] })).toEqual({
      vorbitori: ['Ion Popescu', 'Maria Ionescu'],
    })
  })

  it('does not silently cap a dense sitting selection', () => {
    const speakers = Array.from({ length: 60 }, (_, index) => `Vorbitor ${index}`)
    expect(parse({ vorbitori: speakers })).toEqual({ vorbitori: speakers })
  })

  it('trims and DEDUPES, so a shared URL cannot double-count a speaker', () => {
    expect(
      parse({ vorbitori: [' Ion Popescu ', 'Ion Popescu', 'Maria Ionescu'] }),
    ).toEqual({ vorbitori: ['Ion Popescu', 'Maria Ionescu'] })
  })

  it('never splits a printed name on its commas', () => {
    // A stenogram may print "Popescu, Ion" — the value IS the printed name.
    expect(parse({ vorbitori: 'Popescu, Ion' })).toEqual({
      vorbitori: ['Popescu, Ion'],
    })
  })

  it('drops blanks and junk without throwing, leaving no empty facet', () => {
    expect(parse({ vorbitori: '   ' })).toEqual({})
    expect(parse({ vorbitori: [] })).toEqual({})
    expect(parse({ vorbitori: 42 })).toEqual({})
    expect(parse({ vorbitori: { name: 'Ion' } })).toEqual({})
    expect(parse({ vorbitori: ['', '  ', 7, null, 'Ion Popescu'] })).toEqual({
      vorbitori: ['Ion Popescu'],
    })
    expect(parse({ vorbitori: 'x'.repeat(400) })).toEqual({})
  })

  it('carries the filter and the deep link TOGETHER — both are shareable', () => {
    expect(
      parse({ interventie: 'canon:sp:3', vorbitori: ['Maria Ionescu'] }),
    ).toEqual({
      interventie: 'canon:sp:3',
      vorbitori: ['Maria Ionescu'],
    })
  })

  it('the unfiltered reading needs no param at all', () => {
    expect(parse({})).toEqual({})
  })
})
