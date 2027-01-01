import { describe, expect, it, vi } from 'vitest'
import { resolveEntityPageRouteHeadContract } from '../page-core/seo/entity-page-route-policy'

// The catalogues are compiled at build time and `msg` is mocked to the
// interpolated Romanian source here (`src/test/mocks/lingui-core-macro.ts`), so
// the stand-in translator marks what it translates for `en`: the tests pin
// which strings go through Lingui, and in which language.
const { translatorFor } = vi.hoisted(() => ({
  translatorFor: vi.fn((locale: string) => ({
    _: (message: string) => (locale === 'en' ? `[en] ${message}` : message),
  })),
}))
vi.mock('@/lib/i18n', () => ({ translatorFor }))
import { siteOrganizationId } from '@/lib/site-organization'
import { jsonLdNodes, jsonLdNodesOfType } from '@/test/json-ld'
import {
  buildEntityRouteHead,
  buildEntityShareImageUrl,
  schemaOrgTypeForEntity,
  type EntitySeoSnapshot,
} from './entity-share-seo'

type HeadMetaEntry = Record<string, string | undefined>

function metaContent(meta: readonly HeadMetaEntry[], key: { readonly name?: string; readonly property?: string }) {
  return meta.find((item) => (key.name ? item.name === key.name : item.property === key.property))?.content
}

function titleOf(meta: readonly HeadMetaEntry[]) {
  return meta.find((entry) => typeof entry.title === 'string')?.title
}

const BUCHAREST: EntitySeoSnapshot = {
  cui: '4267117',
  defaultReportType: 'PRINCIPAL_AGGREGATED',
  name: 'MUNICIPIUL BUCURESTI',
  entityType: 'uat',
  countyName: 'MUNICIPIUL BUCUREȘTI',
  population: 2124150,
  totalIncome: 10_300_000_000,
  totalExpenses: 10_220_000_000,
  budgetBalance: 77_600_000,
  filterContext: {
    year: 2025,
    period: 'YEAR',
    normalization: 'total',
    currency: 'RON',
    inflationAdjusted: false,
    showPeriodGrowth: false,
    lang: 'ro',
  },
}

function headFor(params: {
  readonly snapshot?: EntitySeoSnapshot | null
  readonly cui?: string
  readonly locale?: string
  readonly isStateVariant?: boolean
  readonly showsBudget?: boolean
  readonly routeId?: 'entities' | 'primarie'
  readonly now?: Date
  /** The page URL's own `lang`. */
  readonly urlLang?: string
  /** The page URL's own search. */
  readonly search?: Record<string, unknown>
}) {
  return buildEntityRouteHead({
    contract: resolveEntityPageRouteHeadContract({
      routeId: params.routeId ?? 'entities',
      cui: params.cui ?? params.snapshot?.cui ?? '4267117',
      requestOrigin: 'https://transparenta.eu',
      localeSearchContext: params.urlLang === undefined ? {} : { lang: params.urlLang },
      seoSnapshot: params.snapshot,
    }),
    locale: params.locale ?? 'ro',
    isStateVariant: params.isStateVariant ?? false,
    showsBudget: params.showsBudget ?? true,
    search: params.search,
    now: params.now ?? new Date('2026-11-28T12:00:00Z'),
  })
}

describe('buildEntityRouteHead', () => {
  it('names the entity as the page heading does, with the year and the site', () => {
    const head = headFor({ snapshot: BUCHAREST })

    expect(titleOf(head.meta)).toBe('Municipiul Bucuresti — Buget 2025 — Transparenta.eu')
    expect(metaContent(head.meta, { property: 'og:title' })).toBe(titleOf(head.meta))
    expect(metaContent(head.meta, { name: 'twitter:title' })).toBe(titleOf(head.meta))
  })

  it('writes the name in the title as the heading does: small words in lower case', () => {
    const head = headFor({ snapshot: { ...BUCHAREST, cui: '4288081', name: 'SPITALUL MUNICIPAL DE URGENTA TARGU SECUIESC', countyName: 'COVASNA' } })

    expect(titleOf(head.meta)).toBe('Spitalul Municipal de Urgenta Targu Secuiesc — Buget 2025 — Transparenta.eu')
  })

  it.each([
    ['COMUNA IZVOARELE', 'GIURGIU', 'Comuna Izvoarele (Giurgiu)'],
    ['COMUNA IZVOARELE', 'TELEORMAN', 'Comuna Izvoarele (Teleorman)'],
    ['COMUNA IZVOARELE', 'TULCEA', 'Comuna Izvoarele (Tulcea)'],
    ['COMUNA ALBAC', 'ALBA', 'Comuna Albac (Alba)'],
    ['MUNICIPIUL CLUJ-NAPOCA', 'CLUJ', 'Municipiul Cluj-Napoca'],
    ['MUNICIPIUL BUCURESTI', 'MUNICIPIUL BUCUREȘTI', 'Municipiul Bucuresti'],
    ['SECTORUL 1 AL MUNICIPIULUI BUCURESTI', 'MUNICIPIUL BUCUREȘTI', 'Sectorul 1 al Municipiului Bucuresti'],
    ['EXEMPLU DE COMUNA', null, 'Exemplu de Comuna'],
  ])('tells town halls of one name apart: %s of %s is %s in the title, in both languages', (name, countyName, named) => {
    for (const [locale, mark] of [['ro', ''], ['en', '[en] ']] as const) {
      const { meta, scripts } = headFor({ snapshot: { ...BUCHAREST, townHall: true, name, countyName }, locale })
      const title = `${named} — ${mark}Buget 2025 — Transparenta.eu`
      expect([titleOf(meta), metaContent(meta, { property: 'og:title' }), metaContent(meta, { name: 'twitter:title' })]).toEqual([title, title, title])
      expect(jsonLdNodesOfType(scripts, 'WebPage')[0]).toMatchObject({ name: title })
    }
  })

  it.each([
    ['MINISTERUL FINANTELOR', 'MUNICIPIUL BUCUREȘTI', 'Ministerul Finantelor'],
    ['SCOALA GIMNAZIALA NR. 1', 'CLUJ', 'Scoala Gimnaziala Nr. 1'],
    ['SPITALUL CLINIC JUDETEAN DE URGENTA', 'BIHOR', 'Spitalul Clinic Judetean de Urgenta'],
  ])('leaves the title of %s, no town hall, as its name', (name, countyName, named) => {
    for (const [locale, mark] of [['ro', ''], ['en', '[en] ']] as const) {
      expect(titleOf(headFor({ snapshot: { ...BUCHAREST, name, countyName }, locale }).meta)).toBe(`${named} — ${mark}Buget 2025 — Transparenta.eu`)
    }
  })

  // Only the title changed: a description names the county by its own, older rule.
  it.each([
    ['COMUNA IZVOARELE', 'GIURGIU', 'Comuna Izvoarele (Giurgiu)'],
    ['COMUNA ALBAC', 'ALBA', 'Comuna Albac'],
    ['MUNICIPIUL CLUJ-NAPOCA', 'CLUJ', 'Municipiul Cluj-Napoca'],
  ])('keeps the description of %s of %s', (name, countyName, named) => {
    for (const [locale, mark] of [['ro', ''], ['en', '[en] ']] as const) {
      const { meta } = headFor({ snapshot: { ...BUCHAREST, townHall: true, name, countyName }, locale })
      expect(metaContent(meta, { name: 'description' })?.startsWith(`${mark}${named}: `), locale).toBe(true)
    }
  })

  it.each([
    ['MINISTERUL FINANTELOR', 'Ministerul Finantelor'],
    ['SCOALA GIMNAZIALA NR. 1', 'Scoala Gimnaziala Nr. 1'],
  ])('still names Bucharest in the description of %s', (name, named) => {
    for (const [locale, mark] of [['ro', ''], ['en', '[en] ']] as const) {
      const description = metaContent(headFor({ snapshot: { ...BUCHAREST, name }, locale, showsBudget: false }).meta, { name: 'description' })
      expect(description?.startsWith(`${mark}${named} (Municipiul București): `), locale).toBe(true)
    }
  })

  it('gives the year figures in the description, without repeating a county the name already carries', () => {
    const description = metaContent(headFor({ snapshot: BUCHAREST }).meta, { name: 'description' }) ?? ''

    expect(description).toMatch(/^Municipiul Bucuresti: execuția bugetară în 2025, cu venituri de 10,3\s?mld\.\s?RON/u)
    expect(description).toContain('sold de 77,6')
    expect(description).not.toContain('(Municipiul')
    expect(description.length).toBeLessThanOrEqual(160)
  })

  it('never cuts a figure: a long name drops the county, then the figures', () => {
    const longName = 'SPITALUL CLINIC JUDETEAN DE URGENTA PENTRU COPII SI ADULTI DIN MUNICIPIUL TARGU SECUIESC'
    const description = metaContent(
      headFor({ snapshot: { ...BUCHAREST, cui: '4288080', name: longName, countyName: 'COVASNA', totalIncome: 6_660_000, totalExpenses: 6_500_000, budgetBalance: 160_000 } }).meta,
      { name: 'description' },
    ) ?? ''

    // Too long even without the county: the figure-free sentence, cut at a word if need be, never mid-figure.
    expect(description.length).toBeLessThanOrEqual(160)
    expect(description).not.toMatch(/RON/u)
    expect(description).not.toContain('(Covasna)')

    const mid = metaContent(
      headFor({ snapshot: { ...BUCHAREST, cui: '4288081', name: 'SPITALUL MUNICIPAL DE URGENTA TARGU SECUIESC', countyName: 'COVASNA', totalIncome: 6_660_000, totalExpenses: 6_500_000, budgetBalance: 160_000 } }).meta,
      { name: 'description' },
    ) ?? ''
    // Fits once the county goes: every figure whole, with its unit.
    expect(mid.length).toBeLessThanOrEqual(160)
    expect(mid).not.toContain('(Covasna)')
    expect(mid).toMatch(/sold de 160\s?mii\s?RON\.$/u)
  })

  it('names the county when the entity name does not', () => {
    const description = metaContent(
      headFor({ snapshot: { ...BUCHAREST, cui: '4562915', name: 'COMUNA CIUGUD', countyName: 'ALBA' } }).meta,
      { name: 'description' },
    )

    expect(description).toMatch(/^Comuna Ciugud \(Alba\): /u)
  })

  it('leaves the figures out when they are not a plain year in reported amounts', () => {
    for (const filterContext of [
      { ...BUCHAREST.filterContext, normalization: 'per_capita' as const },
      { ...BUCHAREST.filterContext, period: 'QUARTER' as const, quarter: 'Q2' },
      { ...BUCHAREST.filterContext, inflationAdjusted: true },
    ]) {
      const description = metaContent(headFor({ snapshot: { ...BUCHAREST, filterContext } }).meta, { name: 'description' })
      expect(description).not.toMatch(/RON|lei/u)
    }
  })

  it('never quotes the current, partial year as the year (2026 covers the months reported so far)', () => {
    const description = metaContent(
      headFor({ snapshot: { ...BUCHAREST, filterContext: { ...BUCHAREST.filterContext, year: 2026 } } }).meta,
      { name: 'description' },
    )

    expect(description).not.toMatch(/RON/u)
    expect(description).toContain('2026')
  })

  it('follows the data on which year is partial, as the page does, also in January', () => {
    const january = new Date('2027-01-15T12:00:00Z')
    const year2026 = (latestCompleteYear: number) => ({ ...BUCHAREST, latestCompleteYear, filterContext: { ...BUCHAREST.filterContext, year: 2026 } })
    // December 2026 not loaded yet: 2026 is partial, its totals are not the year's (the calendar alone would quote them).
    const partial = metaContent(headFor({ snapshot: year2026(2025), now: january }).meta, { name: 'description' })
    // Once its twelve months are in, they are.
    const whole = metaContent(headFor({ snapshot: year2026(2026), now: january }).meta, { name: 'description' })

    expect(partial).not.toMatch(/RON/u)
    expect(partial).toContain('2026')
    expect(whole).toMatch(/RON/u)
  })

  it('quotes no budget figures on a view that shows other data (contracts, INS, profile)', () => {
    const description = metaContent(headFor({ snapshot: BUCHAREST, showsBudget: false }).meta, { name: 'description' })

    expect(description).not.toMatch(/RON/u)
    expect(description).not.toContain('fără date')
  })

  it('advertises no budget share image on a view that shows other data (engine review #3)', () => {
    const head = headFor({ snapshot: BUCHAREST, showsBudget: false })

    expect(metaContent(head.meta, { property: 'og:image' }) ?? '').not.toContain('/share-image.png')
  })

  it('says the year has no budget data when the page shows none, never implying figures', () => {
    const description = metaContent(
      headFor({
        snapshot: { ...BUCHAREST, cui: '1', name: 'EXEMPLU FAMILIAL AF', entityType: null, countyName: null, totalIncome: null, totalExpenses: null, budgetBalance: null },
      }).meta,
      { name: 'description' },
    )

    expect(description).toBe('Exemplu Familial Af: fără date de execuție bugetară pentru 2025.')
  })

  it('makes no claim about the budget when it was not read (the INS view names the entity from its identity)', () => {
    const description = metaContent(
      headFor({
        snapshot: { ...BUCHAREST, totalIncome: undefined, totalExpenses: undefined, budgetBalance: undefined },
      }).meta,
      { name: 'description' },
    )

    expect(description).toBe('Municipiul Bucuresti: execuția bugetară în 2025, veniturile, cheltuielile și evoluția lor, din datele oficiale.')
  })

  it('indexes the bare page with one canonical and its English twin', () => {
    const head = headFor({ snapshot: BUCHAREST })

    expect(metaContent(head.meta, { name: 'robots' })).toBe('index,follow')
    expect(head.meta.some((entry) => entry.name === 'canonical')).toBe(false)
    expect(head.links).toEqual([
      { rel: 'canonical', href: 'https://transparenta.eu/entities/4267117' },
      { rel: 'alternate', hrefLang: 'ro', href: 'https://transparenta.eu/entities/4267117' },
      { rel: 'alternate', hrefLang: 'en', href: 'https://transparenta.eu/entities/4267117?lang=en' },
      { rel: 'alternate', hrefLang: 'x-default', href: 'https://transparenta.eu/entities/4267117' },
      { rel: 'alternate', type: 'text/markdown', href: 'https://transparenta.eu/entities/4267117.md' },
    ])
    expect(metaContent(head.meta, { property: 'og:url' })).toBe('https://transparenta.eu/entities/4267117')
  })

  it('writes the English page in English, under its own canonical', () => {
    const head = headFor({ snapshot: BUCHAREST, locale: 'en' })

    expect(titleOf(head.meta)).toBe('Municipiul Bucuresti — [en] Buget 2025 — Transparenta.eu')
    expect(metaContent(head.meta, { name: 'description' })).toMatch(/^\[en\] Municipiul Bucuresti: /u)
    expect(translatorFor).toHaveBeenLastCalledWith('en', '/entities/4267117')
    expect(head.links[0]).toEqual({ rel: 'canonical', href: 'https://transparenta.eu/entities/4267117?lang=en' })
    expect(metaContent(head.meta, { property: 'og:locale' })).toBe('en_US')
  })

  it('names an English image only for an English page URL, never for a cookie (owner, 3 Dec 2026)', () => {
    const image = (urlLang?: string) => new URL(metaContent(headFor({ snapshot: BUCHAREST, locale: 'en', urlLang }).meta, { property: 'og:image' }) ?? '')
    expect(image().searchParams.has('lang')).toBe(false)
    expect(image('en').searchParams.get('lang')).toBe('en')
    // The page's view stays in the image's query, versioned.
    expect(image('en').searchParams.get('year')).toBe('2025')
    expect(image('en').searchParams.get('iv')).toBe('5')
  })

  it('lets the picture go back to the last year with figures only when the page\'s address names no period', () => {
    const latest = (search?: Record<string, unknown>) => new URL(metaContent(headFor({ snapshot: BUCHAREST, search }).meta, { property: 'og:image' }) ?? '').searchParams.get('latest')
    expect(latest()).toBe('1')
    expect(latest({ normalization: 'per_capita', lang: 'en', year: undefined })).toBe('1')
    for (const search of [{ year: 2025 }, { period: 'MONTH', month: '03' }, { quarter: 'Q1' }]) expect(latest(search), JSON.stringify(search)).toBeNull()
  })

  it('says no year of a picture that may show another one than the page', () => {
    const alt = (snapshot: EntitySeoSnapshot, search?: Record<string, unknown>) => metaContent(headFor({ snapshot, search }).meta, { property: 'og:image:alt' })
    const closed = { ...BUCHAREST, totalIncome: null, totalExpenses: null, budgetBalance: null }
    expect(alt(BUCHAREST)).toBe('Municipiul Bucuresti: cheltuielile din 2025')
    expect(alt(closed)).toBe('Municipiul Bucuresti: cheltuielile din buget')
    expect(alt(closed, { year: 2025 })).toBe('Municipiul Bucuresti: cheltuielile din 2025')
  })

  it('says what part of the money the picture shows, and describes none where a part has no figures', () => {
    const view = (shown: string, totalExpenses: number | null, mainCreditorCui?: string, search: Record<string, unknown> = { year: 2025 }) => {
      const snapshot = { ...BUCHAREST, ownReportType: 'PRINCIPAL_AGGREGATED', defaultReportType: shown, totalExpenses, filterContext: { ...BUCHAREST.filterContext, reportType: shown, ...(mainCreditorCui ? { mainCreditorCui } : {}) } }
      const { meta } = headFor({ snapshot, search: { ...search, report_type: shown, main_creditor_cui: mainCreditorCui } })
      return [metaContent(meta, { property: 'og:image:alt' }), metaContent(meta, { property: 'og:image' }) !== undefined]
    }
    const said = 'Municipiul Bucuresti: cheltuielile din 2025'
    expect(view('PRINCIPAL_AGGREGATED', 9)).toEqual([said, true])
    expect(view('PRINCIPAL_AGGREGATED', null)).toEqual([said, true])
    expect(view('DETAILED', 9)).toEqual([`${said} (fără instituțiile subordonate)`, true])
    expect(view('PRINCIPAL_AGGREGATED', 9, '99')).toEqual([`${said} (un singur finanțator)`, true])
    expect(view('DETAILED', 9, '99')).toEqual([`${said} (un singur finanțator, fără subordonate)`, true])
    for (const search of [{ year: 2025 }, {}]) {
      expect(view('DETAILED', null, undefined, search)).toEqual([undefined, false])
      expect(view('PRINCIPAL_AGGREGATED', null, '99', search)).toEqual([undefined, false])
    }
    expect(view('SECONDARY_AGGREGATED', 9)).toEqual([undefined, false])
  })

  it('names no picture of its own, nor describes one, where the card would not show the name', () => {
    for (const name of ['Ex****u', BUCHAREST.cui]) {
      const { meta } = headFor({ snapshot: { ...BUCHAREST, name } })
      for (const property of ['og:image', 'og:image:alt']) expect(metaContent(meta, { property }), name).toBeUndefined()
    }
  })

  it('keeps view-state variants out of the index, with no canonical, og:url or alternates (D1)', () => {
    const head = headFor({ snapshot: BUCHAREST, isStateVariant: true })

    expect(metaContent(head.meta, { name: 'robots' })).toBe('noindex,follow')
    expect(head.links).toEqual([])
    expect(metaContent(head.meta, { property: 'og:url' })).toBeUndefined()
    expect(head.scripts).toEqual([])
  })

  it('keeps a budget reporter that is not on the institutions list out of the index', () => {
    const { meta, links, scripts } = headFor({ snapshot: { ...BUCHAREST, unlisted: true } })

    expect(metaContent(meta, { name: 'robots' })).toBe('noindex,follow')
    expect(links).toEqual([])
    expect(scripts).toEqual([])
  })

  function expectGeneric(head: ReturnType<typeof headFor>) {
    for (const property of ['og:image', 'og:image:alt']) expect(metaContent(head.meta, { property })).toBeUndefined()
    for (const name of ['twitter:image', 'twitter:image:alt']) expect(metaContent(head.meta, { name })).toBeUndefined()
    const description = metaContent(head.meta, { name: 'description' })
    expect(description).toContain('din datele oficiale')
    expect(description).not.toContain('fără date')
    expect(metaContent(head.meta, { property: 'og:description' })).toBe(description)
    expect(metaContent(head.meta, { name: 'twitter:description' })).toBe(description)
  }

  it.each(['ro', 'en'])('omits full amounts and artwork when transfers are excluded (%s)', (lang) => {
    for (const routeId of ['entities', 'primarie'] as const) {
      // The alias is otherwise fully pinned. The transfer switch must still win.
      const snapshot = { ...BUCHAREST, defaultReportType: 'DETAILED', filterContext: { ...BUCHAREST.filterContext, reportType: 'DETAILED', mainCreditorCui: '99' } }
      const search = { year: 2025, report_type: 'DETAILED', main_creditor_cui: '99' }
      const options = { snapshot, routeId, urlLang: lang, locale: lang, isStateVariant: true }
      const image = metaContent(headFor({ ...options, search }).meta, { property: 'og:image' })
      expect(image).toContain('report_type=DETAILED')
      expect(image).toContain('main_creditor_cui=99')
      expectGeneric(headFor({ ...options, search: { ...search, transferFilter: 'no-transfers' } }))
    }
    for (const totalExpenses of [BUCHAREST.totalExpenses, 0, null]) {
      const snapshot = { ...BUCHAREST, totalExpenses }
      expectGeneric(headFor({ snapshot, locale: lang, search: { transferFilter: 'no-transfers' } }))
    }
  })

  it('pins the report used for the headline even when it came from the institution default', () => {
    const snapshot = { ...BUCHAREST, defaultReportType: 'SECONDARY_AGGREGATED' }
    const head = headFor({ snapshot })
    expect(metaContent(head.meta, { property: 'og:image' })).toContain('report_type=SECONDARY_AGGREGATED')
    expect(metaContent(head.meta, { name: 'twitter:image' })).toBe(metaContent(head.meta, { property: 'og:image' }))
  })

  it('withholds amounts when the page and snapshot differ or the requested slice has no evidence', () => {
    const detail = { ...BUCHAREST, defaultReportType: 'DETAILED', ownReportType: 'PRINCIPAL_AGGREGATED' }
    expectGeneric(headFor({ snapshot: detail, search: { report_type: 'PRINCIPAL_AGGREGATED' } }))
    expectGeneric(headFor({ snapshot: detail, search: { main_creditor_cui: '99' } }))
    expectGeneric(headFor({ snapshot: { ...detail, filterContext: { ...detail.filterContext, reportType: 'SECONDARY_AGGREGATED' } } }))
    for (const mainCreditorCui of ['00', '01234', '', 'invalid']) {
      expectGeneric(headFor({ snapshot: { ...detail, filterContext: { ...detail.filterContext, mainCreditorCui } } }))
    }
    const funded = { ...detail, filterContext: { ...detail.filterContext, mainCreditorCui: '99' } }
    expectGeneric(headFor({ snapshot: funded, search: { main_creditor_cui: '77' } }))
    expectGeneric(headFor({ snapshot: { ...funded, totalIncome: null, totalExpenses: null, budgetBalance: null } }))
    expectGeneric(headFor({ snapshot: { ...detail, defaultReportType: 'SECONDARY_AGGREGATED' } }))
    const scoped = headFor({ snapshot: { ...funded, totalExpenses: 0 }, search: { report_type: 'DETAILED', main_creditor_cui: '99' } })
    expect(metaContent(scoped.meta, { property: 'og:image' })).toContain('main_creditor_cui=99')
    expect(metaContent(scoped.meta, { property: 'og:image:alt' })).toContain('un singur finanțator')
    expect(metaContent(scoped.meta, { name: 'description' })).toContain('din datele oficiale')
  })

  it('does not carry a previously selected report or creditor over to an unfiltered address', () => {
    const snapshot = {
      ...BUCHAREST, defaultReportType: 'DETAILED', ownReportType: 'PRINCIPAL_AGGREGATED',
      filterContext: { ...BUCHAREST.filterContext, reportType: 'DETAILED', mainCreditorCui: '99' },
    }
    for (const routeId of ['entities', 'primarie'] as const) {
      for (const search of [{}, { report_type: 'DETAILED' }, { main_creditor_cui: '99' }]) {
        expectGeneric(headFor({ routeId, snapshot, search }))
      }
    }
    expectGeneric(headFor({ snapshot: { ...snapshot, filterContext: BUCHAREST.filterContext }, search: {} }))
    expectGeneric(headFor({ snapshot: { ...BUCHAREST, defaultReportType: undefined }, search: {} }))
  })

  it.each([
    ['DETAILED', undefined],
    ['PRINCIPAL_AGGREGATED', '99'],
    [undefined, '99'],
  ] as const)('uses the alias fallback for report %s and creditor %s even when the snapshot matches', (reportType, mainCreditorCui) => {
    const snapshot = {
      ...BUCHAREST,
      defaultReportType: reportType ?? 'DETAILED',
      filterContext: { ...BUCHAREST.filterContext, reportType, mainCreditorCui },
    }
    const search = { report_type: reportType, main_creditor_cui: mainCreditorCui }
    expectGeneric(headFor({ snapshot, search, routeId: 'primarie' }))
    const entity = headFor({ snapshot, search, routeId: 'entities' })
    expect(metaContent(entity.meta, { property: 'og:image' })).toContain('report_type=' + snapshot.defaultReportType)
  })

  describe('/primarie, where the page can take the report and creditor of an institution above', () => {
    const cityHall = (over: Partial<EntitySeoSnapshot> = {}, context: Partial<EntitySeoSnapshot['filterContext']> = {}): EntitySeoSnapshot => ({
      ...BUCHAREST, standsAlone: true, filterContext: { ...BUCHAREST.filterContext, reportType: 'PRINCIPAL_AGGREGATED', ...context }, ...over,
    })
    const imageOf = (head: ReturnType<typeof headFor>) => metaContent(head.meta, { property: 'og:image' })

    it.each(['ro', 'en'])('shows the picture of its page on /entities when none stands above (%s)', (lang) => {
      const options = { locale: lang, urlLang: lang, search: {} }
      const head = headFor({ ...options, snapshot: cityHall(), routeId: 'primarie' })
      expect(imageOf(head)).toContain('/entities/4267117/share-image.png?')
      expect(imageOf(head)).toContain('report_type=PRINCIPAL_AGGREGATED')
      const own = headFor({ ...options, snapshot: BUCHAREST, routeId: 'entities' })
      for (const property of ['og:image', 'og:image:alt', 'og:description']) expect(metaContent(head.meta, { property }), property).toBe(metaContent(own.meta, { property }))
      expect(metaContent(head.meta, { name: 'robots' })).toBe('noindex,follow')
    })

    it('shows the general one when an institution stands above, or when it is not known', () => {
      expectGeneric(headFor({ snapshot: cityHall({ standsAlone: undefined }), routeId: 'primarie', search: {} }))
    })

    it('shows its own money alone when the address asks for the detailed report', () => {
      const snapshot = cityHall({ defaultReportType: 'DETAILED', ownReportType: 'PRINCIPAL_AGGREGATED' }, { reportType: 'DETAILED' })
      const head = headFor({ snapshot, routeId: 'primarie', search: { report_type: 'DETAILED' } })
      expect(imageOf(head)).toContain('report_type=DETAILED')
      expect(metaContent(head.meta, { property: 'og:image:alt' })).toContain('fără instituțiile subordonate')
      // Read for another address than this one.
      expectGeneric(headFor({ snapshot, routeId: 'primarie', search: {} }))
    })

    it('still shows the general one with transfers excluded, or on a view without the budget', () => {
      expectGeneric(headFor({ snapshot: cityHall(), routeId: 'primarie', search: { transferFilter: 'no-transfers' } }))
      expect(imageOf(headFor({ snapshot: cityHall(), routeId: 'primarie', search: {}, showsBudget: false }))).toBeUndefined()
    })
  })

  it('never indexes /primarie, which shares the builder', () => {
    const head = headFor({ snapshot: BUCHAREST, routeId: 'primarie' })

    expect(metaContent(head.meta, { name: 'robots' })).toBe('noindex,follow')
    expect(head.links).toEqual([])
    expectGeneric(head)
  })

  it('serves a nameless placeholder as noindex (the shell past the SSR deadline)', () => {
    const head = headFor({ snapshot: null, cui: '9999999' })

    expect(titleOf(head.meta)).toBe('CUI 9999999 — Transparenta.eu')
    expect(metaContent(head.meta, { name: 'robots' })).toBe('noindex,follow')
    expect(head.links).toEqual([])
  })

  it('describes the page and the entity in JSON-LD, escaping names from the source', () => {
    const name = 'PRIMARIA X</script><script>alert(1)</script>'
    const head = headFor({ snapshot: { ...BUCHAREST, name } })
    const [script] = head.scripts

    expect(script?.type).toBe('application/ld+json')
    expect(script?.children).not.toContain('<')
    const graph = (JSON.parse(script?.children ?? '{}') as { '@graph': Array<Record<string, unknown>> })['@graph']
    const page = graph.find((node) => node['@type'] === 'WebPage')
    const entity = graph.find((node) => node['@type'] === 'GovernmentOrganization')
    expect(page).toMatchObject({
      url: 'https://transparenta.eu/entities/4267117',
      inLanguage: 'ro',
      about: { '@id': entity?.['@id'] },
    })
    expect(entity).toMatchObject({
      legalName: name,
      taxID: '4267117',
      identifier: { '@type': 'PropertyValue', propertyID: 'CUI', value: '4267117' },
      address: { addressRegion: 'Municipiul București', addressCountry: 'RO' },
    })
  })

  // Search Console (5 Dec 2026) read the inline source as a Dataset item: no description, a GovernmentOrganization
  // publisher. The source is now the official address, and the site is the root's Organization node, by its @id.
  it('cites ANAF’s Forexebug reports by address and publishes no Dataset item, at any depth', () => {
    const head = headFor({ snapshot: BUCHAREST })
    const nodes = jsonLdNodes(head.scripts)
    const page = nodes.find((node) => node['@type'] === 'WebPage')

    expect(nodes.filter((node) => node['@type'] === 'Dataset')).toEqual([])
    expect(page?.isBasedOn).toBe('https://extranet.anaf.mfinante.gov.ro/anaf/extranet/EXECUTIEBUGETARA/Rapoarte_Forexe/')
    // The root's node is built on the configured site URL (`http://localhost:3000` in the test setup), not on the
    // request's origin (`https://transparenta.eu` here): the publisher must name that same node.
    expect(page?.publisher).toEqual({ '@id': 'http://localhost:3000#organization' })
    expect(page?.publisher).toEqual({ '@id': siteOrganizationId() })
  })

  it('types only the institution the page is about as a GovernmentOrganization', () => {
    const head = headFor({ snapshot: BUCHAREST })
    const page = jsonLdNodesOfType(head.scripts, 'WebPage')[0]
    const governmentBodies = jsonLdNodesOfType(head.scripts, 'GovernmentOrganization')

    expect(governmentBodies).toHaveLength(1)
    expect(governmentBodies[0]?.['@id']).toBe((page?.about as { readonly '@id': string })['@id'])
    // A school is no government body, and no source makes one appear.
    expect(jsonLdNodesOfType(headFor({ snapshot: { ...BUCHAREST, entityType: 'education' } }).scripts, 'GovernmentOrganization')).toEqual([])
  })

  it('keeps the bare page’s canonical, language alternates and breadcrumbs', () => {
    const head = headFor({ snapshot: BUCHAREST })
    const page = jsonLdNodesOfType(head.scripts, 'WebPage')[0]

    expect(head.links.filter((link) => link.rel === 'canonical')).toEqual([{ rel: 'canonical', href: 'https://transparenta.eu/entities/4267117' }])
    expect(head.links.filter((link) => link.rel === 'alternate').map((link) => link.hrefLang ?? link.type)).toEqual(['ro', 'en', 'x-default', 'text/markdown'])
    expect(page?.breadcrumb).toMatchObject({
      '@type': 'BreadcrumbList',
      itemListElement: [
        { position: 1, item: 'https://transparenta.eu/' },
        { position: 2, item: 'https://transparenta.eu/entities/4267117' },
      ],
    })
  })
})

describe('schemaOrgTypeForEntity', () => {
  it('types public authorities, schools, hospitals and everything else', () => {
    expect(schemaOrgTypeForEntity('uat')).toBe('GovernmentOrganization')
    expect(schemaOrgTypeForEntity('central_authority')).toBe('GovernmentOrganization')
    expect(schemaOrgTypeForEntity('public_entity')).toBe('GovernmentOrganization')
    expect(schemaOrgTypeForEntity('education')).toBe('EducationalOrganization')
    expect(schemaOrgTypeForEntity('health')).toBe('MedicalOrganization')
    expect(schemaOrgTypeForEntity('utilities')).toBe('Organization')
    expect(schemaOrgTypeForEntity('admin_commune_hall')).toBe('GovernmentOrganization')
    expect(schemaOrgTypeForEntity('edu_secondary_school')).toBe('EducationalOrganization')
    expect(schemaOrgTypeForEntity('health_general_hospital')).toBe('Hospital')
    expect(schemaOrgTypeForEntity('health_clinic')).toBe('MedicalOrganization')
    expect(schemaOrgTypeForEntity('utilities_water')).toBe('Organization')
    expect(schemaOrgTypeForEntity(null)).toBe('Organization')
  })
})

describe('buildEntityShareImageUrl', () => {
  it('builds dynamic image URL with preserved context query', () => {
    const imageUrl = buildEntityShareImageUrl({
      siteUrl: 'https://transparenta.eu',
      cui: '4305857',
      context: {
        year: 2024,
        period: 'MONTH',
        month: '03',
        reportType: 'PRINCIPAL_AGGREGATED',
        mainCreditorCui: '1234567',
        normalization: 'per_capita',
        currency: 'EUR',
        inflationAdjusted: true,
        showPeriodGrowth: true,
        lang: 'en',
      },
      routeId: 'entities',
    })

    const parsedUrl = new URL(imageUrl)
    expect(parsedUrl.pathname).toBe('/entities/4305857/share-image.png')
    expect(parsedUrl.searchParams.get('year')).toBe('2024')
    expect(parsedUrl.searchParams.get('period')).toBe('MONTH')
    expect(parsedUrl.searchParams.get('month')).toBe('03')
    expect(parsedUrl.searchParams.get('report_type')).toBe('PRINCIPAL_AGGREGATED')
    expect(parsedUrl.searchParams.get('main_creditor_cui')).toBe('1234567')
    expect(parsedUrl.searchParams.get('normalization')).toBe('per_capita')
    expect(parsedUrl.searchParams.get('currency')).toBe('EUR')
    expect(parsedUrl.searchParams.get('inflation_adjusted')).toBe('true')
    expect(parsedUrl.searchParams.get('show_period_growth')).toBe('true')
    expect(parsedUrl.searchParams.get('lang')).toBe('en')
  })

  it('resolves primarie share image URLs using the current route policy', () => {
    const imageUrl = buildEntityShareImageUrl({
      siteUrl: 'https://transparenta.eu',
      cui: '4305857',
      context: { ...BUCHAREST.filterContext, year: 2024 },
      routeId: 'primarie',
    })

    expect(new URL(imageUrl).pathname).toBe('/entities/4305857/share-image.png')
  })
})
