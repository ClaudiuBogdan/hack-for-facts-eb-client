import { describe, expect, it } from 'vitest'
import { parseAppSearch, stringifyAppSearch } from '@/lib/router-search-codec'
import type { StudyMeta } from '../registry/study-types'
import { buildStudyHead, studyPath } from './study-head'
import { isBareAddress } from './study-route-head'
import { parseChapterShare, parseStudyExplorerSearch, parseStudyPlaySearch, parseThemeShare } from './studies-route-contract'

const SITE = 'https://transparenta.eu'

const study = (status: StudyMeta['status']): StudyMeta => ({
  slug: 'populatia-si-mobilitatea-romaniei',
  status,
  title: { ro: 'Titlu' },
  subtitle: { ro: 'Subtitlu' },
  description: { ro: 'Descriere' },
  ...(status === 'published' ? { publishedAt: '2027-01-15' } : {}),
  revisedAt: '2027-01-15',
  edition: '2027-01',
  revisions: [{ date: '2027-01-15', edition: '2027-01', kind: 'edition', summary: { ro: 'Prima ediție.' } }],
  authors: [
    { id: 'autor', name: 'Autor Uman', kind: 'person', url: 'https://example.org/autor' },
    { id: 'claude', name: 'Claude', kind: 'ai' },
  ],
  readingMinutes: 20,
  chapters: [],
  relatedSlugs: [],
  pages: { methodology: true, explorer: true },
})

const head = (overrides: Partial<Parameters<typeof buildStudyHead>[0]> = {}) =>
  buildStudyHead({
    siteUrl: SITE,
    locale: 'ro',
    study: study('published'),
    kind: 'article',
    title: 'Titlu — Studii — Transparenta.eu',
    description: 'Descriere',
    translated: false,
    bareAddress: true,
    crumbs: { catalogue: 'Studii' },
    ...overrides,
  })

const robots = (result: ReturnType<typeof head>) => result.meta.find((tag) => tag.name === 'robots')?.content
const canonical = (result: ReturnType<typeof head>) => result.links.find((link) => link.rel === 'canonical')?.href
const alternates = (result: ReturnType<typeof head>) => result.links.filter((link) => link.rel === 'alternate' && link.hrefLang)

describe('study heads', () => {
  it('indexes a published study’s Romanian page with its canonical, Article and breadcrumb', () => {
    const result = head()
    expect(robots(result)).toBe('index,follow')
    expect(canonical(result)).toBe(`${SITE}/studii/populatia-si-mobilitatea-romaniei`)
    const types = result.scripts.map((script) => (JSON.parse(script.children) as { '@type': string })['@type'])
    expect(types).toEqual(['Article', 'BreadcrumbList'])
  })

  it('links the published article to its Markdown while keeping previews out of discovery', () => {
    const result = head()
    expect(result.links).toContainEqual({ rel: 'alternate', type: 'text/markdown', href: canonical(result) + '.md' })
    expect(result.meta).toContainEqual({ property: 'og:type', content: 'article' })
    const preview = head({ study: study('preview') })
    expect(robots(preview)).toBe('noindex,follow')
    expect(preview.links).toEqual([])
    expect(preview.scripts).toEqual([])
  })

  it('credits people as Article authors and leaves AI co-authors to the byline', () => {
    const article = JSON.parse(head().scripts[0]?.children ?? '{}') as { author: unknown }
    expect(article.author).toEqual([{ '@type': 'Person', name: 'Autor Uman', url: 'https://example.org/autor' }])
  })

  it('never indexes a draft', () => {
    const result = head({ study: study('draft') })
    expect(robots(result)).toBe('noindex,follow')
    expect(canonical(result)).toBeUndefined()
    expect(result.scripts).toEqual([])
  })

  it('keeps an untranslated study’s English twin out of the index and names no alternates', () => {
    const result = head({ locale: 'en', translated: false })
    expect(robots(result)).toBe('noindex,follow')
    expect(alternates(result)).toEqual([])
    expect(alternates(head({ translated: false }))).toEqual([])
  })

  it('names ro, en and x-default once the study is translated', () => {
    const result = head({ locale: 'en', translated: true })
    expect(robots(result)).toBe('index,follow')
    expect(canonical(result)).toBe(`${SITE}/studii/populatia-si-mobilitatea-romaniei?lang=en`)
    expect(alternates(result).map((link) => link.hrefLang)).toEqual(['ro', 'en', 'x-default'])
  })

  it('keeps an explorer selection out of the index (D1)', () => {
    const result = head({ kind: 'explorer', bareAddress: false })
    expect(robots(result)).toBe('noindex,follow')
    expect(canonical(result)).toBeUndefined()
  })

  it('builds each page’s address', () => {
    expect(studyPath('x', 'article')).toBe('/studii/x')
    expect(studyPath('x', 'demography')).toBe('/studii/x/demografie')
    expect(studyPath('x', 'methodology')).toBe('/studii/x/metodologie')
    expect(studyPath('x', 'editions')).toBe('/studii/x/editii')
    expect(studyPath('x', 'visuals')).toBe('/studii/x/sinteza')
    expect(studyPath('x', 'play')).toBe('/studii/x/play')
    expect(studyPath('x', 'explorer')).toBe('/studii/x/exploreaza')
  })
})

describe('study addresses', () => {
  it('treats lang and dropped keys as the bare address', () => {
    expect(isBareAddress('explorer', {})).toBe(true)
    expect(isBareAddress('explorer', { lang: 'en' })).toBe(true)
    expect(isBareAddress('explorer', { siruta: undefined })).toBe(true)
    expect(isBareAddress('explorer', { siruta: 54975 })).toBe(false)
    // How a reader came here is no view of the page (D1).
    expect(isBareAddress('explorer', { utm_source: 'newsletter', fbclid: 'x' })).toBe(true)
    expect(isBareAddress('explorer', { utm_source: 'newsletter', siruta: 54975 })).toBe(false)
    // Another page's key shows nothing here.
    for (const kind of ['catalogue', 'methodology'] as const) expect(isBareAddress(kind, { loc: 54975 }), kind).toBe(true)
    const read = { explorer: Object.keys(parseStudyExplorerSearch.schema().shape), play: Object.keys(parseStudyPlaySearch.schema().shape), article: Object.keys(parseChapterShare.schema().shape), visuals: Object.keys(parseThemeShare.schema().shape) } as const
    const kinds = Object.keys(read) as (keyof typeof read)[]
    for (const kind of kinds) {
      expect(read[kind].length, kind).toBeGreaterThan(0)
      // Its own keys make a view of it, the other pages' keys do not.
      for (const key of kinds.flatMap((of) => read[of])) expect(isBareAddress(kind, { [key]: 'x' }), `${kind} ${key}`).toBe(!read[kind].includes(key))
    }
  })

  it('reads the explorer’s selection and drops what it cannot read', () => {
    expect(parseStudyExplorerSearch.parse({ siruta: 54975, compara: '55268,40198' })).toEqual({ siruta: 54975, compara: [55268, 40198] })
    expect(parseStudyExplorerSearch.parse({})).toEqual({})
    const unreadable = parseStudyExplorerSearch['~standard'].validate({ siruta: 'Cluj', compara: '1,2,3,4,5' })
    expect(unreadable).toEqual({ value: { siruta: undefined, compara: undefined } })
  })

  // Through the app's own search codec, as the router reads and writes the address.
  const roundTrip = (searchStr: string) => stringifyAppSearch(parseStudyExplorerSearch.parse(parseAppSearch(searchStr)))

  it('round-trips Play links for a commune, county or metropolitan area and rejects other input', () => {
    for (const address of ['?loc=57706', '?loc=judet-cluj', '?loc=zona-54975']) {
      expect(stringifyAppSearch(parseStudyPlaySearch.parse(parseAppSearch(address)))).toBe(address)
    }
    for (const loc of [false, 0, 'zona-0', 'judet-', 'other', ['judet-cluj']]) {
      expect(parseStudyPlaySearch['~standard'].validate({ loc })).toEqual({ value: { loc: undefined } })
    }
  })

  it('keeps a SIRUTA code unquoted when the router writes the address back', () => {
    expect(roundTrip('?siruta=179132')).toBe('?siruta=179132')
  })

  it('drops a value that is not a SIRUTA code instead of coercing it', () => {
    expect(parseStudyExplorerSearch['~standard'].validate(parseAppSearch('?siruta=true&compara=true'))).toEqual({ value: { siruta: undefined, compara: undefined } })
  })

  it('keeps a single compared locality', () => {
    expect(parseStudyExplorerSearch.parse(parseAppSearch('?compara=55268'))).toEqual({ compara: [55268] })
  })

  it('reads a comma list and writes it back as one stable value', () => {
    const written = roundTrip('?siruta=54975&compara=55268,40198')
    expect(parseStudyExplorerSearch.parse(parseAppSearch(written))).toEqual({ siruta: 54975, compara: [55268, 40198] })
    expect(roundTrip(written)).toBe(written)
  })
})
