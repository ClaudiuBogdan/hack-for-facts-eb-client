import type { TranslationMetadata } from '../../dataset/translation'
import type { MetricId } from '@/features/eurostat/model'
import type { Metric } from '../labels'

type CatalogRow = readonly [
  code: string,
  title: string,
  type: string,
  updated: string,
  structure: string,
  start: string,
  end: string,
  count: string,
  pathIndices: readonly number[],
  geoMask: number,
]

type CatalogFixture = readonly [rows: readonly CatalogRow[], paths: readonly string[]]

/** A dataset as its catalogue lists it, before the search derives anything from it. */
export interface ProductSource {
  readonly code: string
  readonly title: string
  readonly metadata?: TranslationMetadata
  /** The official page. */
  readonly url: string
  readonly start: string
  readonly end: string
  /** Every place in Eurostat's tree of topics, from the widest topic to the narrowest. */
  readonly paths: readonly string[]
  /** Whether the dataset has the geographic code; `null` when its catalogue entry does not say. */
  readonly hasRomania: boolean | null
  readonly hasUnion: boolean | null
  /**
   * Whether its values are in the release this catalogue belongs to, which need not be the one the charts show.
   * Undefined in the gallery, whose catalogue has none.
   */
  readonly isAvailable?: boolean
}

export interface Product extends ProductSource {
  readonly period: string
  readonly endYear: number
  /** The narrowest topic of the first placement, in Eurostat's own words. */
  readonly topic: string
  readonly themes: readonly string[]
  readonly titleText: string
  readonly topicText: string
}

export interface CatalogIndex {
  readonly products: readonly Product[]
  /** Top-level Eurostat topics, those with the most datasets first. */
  readonly themes: readonly string[]
}

export interface CatalogFilters {
  /** A top-level topic; empty for all of them. */
  readonly theme: string
  readonly romania: boolean
  readonly union: boolean
}

const ROMANIA_BIT = 1
const UNION_BIT = 2

const STOP_WORDS = new Set([
  'de',
  'pe',
  'la',
  'in',
  'si',
  'din',
  'cu',
  'al',
  'ale',
  'a',
  'pentru',
  'randul',
  'the',
  'of',
  'and',
])

/** Romanian word stems and the English terms Eurostat uses. Stems of three letters or fewer match whole words only. */
const ALIASES: readonly (readonly [stem: string, terms: readonly string[]])[] = [
  ['pib', ['gdp', 'gross domestic product']],
  ['locuitor', ['per capita', 'inhabitant']],
  ['popula', ['population']],
  ['somaj', ['unemployment']],
  // People, not the rate.
  ['somer', ['unemployed']],
  ['tiner', ['youth', 'young']],
  ['rata', ['rate']],
  ['sarac', ['poverty']],
  ['excluziun', ['exclusion']],
  ['pret', ['price', 'hicp']],
  ['inflat', ['hicp', 'inflation']],
  ['datori', ['debt']],
  ['deficit', ['deficit']],
  ['buget', ['government', 'budget']],
  ['public', ['government', 'public']],
  ['cheltui', ['expenditure']],
  ['venit', ['revenue', 'income']],
  ['taxel', ['tax']],
  ['impozit', ['tax']],
  ['contribut', ['contribution']],
  ['social', ['social']],
  ['educat', ['education']],
  ['invatam', ['education']],
  ['scoal', ['school', 'education']],
  ['scoli', ['school']],
  ['elev', ['pupils']],
  ['student', ['students']],
  ['sanat', ['health']],
  ['spital', ['hospital']],
  ['paturi', ['beds']],
  ['medic', ['physicians', 'medical', 'doctors']],
  ['protect', ['protection']],
  ['pensi', ['pension']],
  ['aparar', ['defence']],
  ['munc', ['labour', 'employment', 'work']],
  ['ocupar', ['employment']],
  ['angajat', ['employees', 'employment']],
  ['salar', ['earnings', 'wage', 'salary', 'salaries']],
  ['castig', ['earnings']],
  // Also what "mediu" becomes after pay or income. See toEnglishContext.
  ['average', ['mean']],
  ['judet', ['nuts 3']],
  ['regiun', ['nuts', 'region']],
  ['regional', ['nuts', 'regional']],
  ['oras', ['cities', 'urban']],
  ['energ', ['energy']],
  ['electric', ['electricity']],
  ['gaz', ['gas']],
  ['emisi', ['emissions']],
  ['mediu', ['environment']],
  ['deseu', ['waste']],
  ['apa', ['water', 'freshwater', 'wastewater']],
  // Not "alimentare", which is also a supply of water or energy.
  ['alimente', ['food']],
  ['sperant', ['life expectancy']],
  ['viat', ['life']],
  ['natal', ['births', 'fertility']],
  ['naster', ['births']],
  ['deces', ['deaths']],
  ['mortal', ['mortality', 'deaths']],
  ['migrat', ['migration', 'immigration', 'emigration']],
  ['azil', ['asylum']],
  ['locuint', ['housing', 'dwelling', 'house']],
  ['chiri', ['rent']],
  ['gospodari', ['household']],
  ['agricol', ['agricultural', 'farm']],
  ['agricult', ['agriculture', 'agricultural']],
  ['padur', ['forest']],
  ['turis', ['tourism', 'tourist']],
  ['transport', ['transport']],
  ['drum', ['road']],
  ['firm', ['enterprise', 'business']],
  ['companii', ['enterprise', 'business']],
  ['intreprinder', ['enterprise']],
  ['industri', ['industry', 'industrial']],
  ['comert', ['trade']],
  ['export', ['export', 'trade']],
  ['import', ['import', 'trade']],
  ['cercetar', ['research', 'r d']],
  ['inovar', ['innovation']],
  ['infractiun', ['offences', 'crime']],
  ['copii', ['children']],
  ['femei', ['women', 'sex']],
  ['varst', ['age']],
]

/** What an alias says is measured. It must be in the title: a topic named "expenditure" also holds hospital beds. */
const MEASURE_TERMS = new Set(['expenditure', 'rate', 'mean'])

/** Terms that begin unrelated words: "household", "means-testing", and for "apă" both "apărare" and "apartment". */
const WHOLE_WORDS = new Set(['house', 'mean', 'apa'])

/** "Pensii" with nothing else: spending and beneficiaries come before subgroups. Not "pensionari" or "pension". */
const PENSIONS = ['pensia', 'pensie', 'pensii'] as const

/**
 * Whole queries, as word stems in any order, for datasets that a word by word search misses or ranks low.
 * Every word of the query must be accounted for, so "pensie medie" or "pensii private" does not land here.
 */
const PRODUCT_PHRASES: Readonly<Record<string, readonly string[]>> = {
  gov_10a_taxag: [
    'taxe',
    'impozit',
    'taxe impozit',
    'venit fiscal',
    'venit taxe',
    'venit impozit',
    'tax revenue',
    // "Impozit pe venit", as toEnglishContext rewrites it: the set has taxes on income (D51, D51A).
    'impozit income',
  ],
  // Inflation as a whole, before the shorter titles of its parts, such as food.
  teicp000: ['inflat', 'hicp'],
  tec00118: ['inflat'],
  // Every age and the longest history, before the table at birth alone.
  demo_mlexpec: ['sperant viat'],
  // Homes, before farmland. Not "chiriași", the tenants.
  prc_hri_dwe_m: ['chirie', 'chirii', 'pret chirie', 'pret chirii'],
  hlth_sha11_hp: ['cheltui spital'],
  spr_exp_pens: PENSIONS,
  tps00103: PENSIONS,
  // Counts people.
  spr_pns_ben: [...PENSIONS, 'pensionar', 'numar pensionar', 'beneficiar pensii'],
  // Unemployment as a whole, before the tax traps that only name it in their titles.
  // Age groups and thousands of people are available in the table, beyond the chart's rate.
  une_rt_a: ['somaj', 'somer', 'numar somer', 'tiner somer'],
}

/**
 * Words a reader may use for the reviewed indicators beyond the title.
 * Only synonyms: a part of the total (pensions, taxes, hospitals) is a different measure.
 */
const METRIC_TAGS: Readonly<Record<MetricId, string>> = {
  B9: 'deficit bugetar excedent sold buget balance surplus',
  GD: 'datorie publica guvernamentala debt',
  TE: 'cheltuieli bugetare publice buget stat expenditure',
  TR: 'venituri bugetare publice buget stat revenue',
  GF09: 'cheltuieli educatie invatamant education cofog',
  GF07: 'cheltuieli sanatate health healthcare cofog',
  GF10: 'cheltuieli protectie sociala social protection cofog',
  GF02: 'cheltuieli aparare armata militar defence defense cofog',
  AROPE: 'saracie excluziune sociala risc arope poverty',
  UNE: 'somaj unemployment',
  PPS: 'pib pe cap de locuitor putere de cumparare pps gdp per capita',
}

/** Full names, beside the title, that mean this indicator and no other. Enter opens it directly. */
const METRIC_NAMES: Readonly<Partial<Record<MetricId, readonly string[]>>> = {
  B9: ['deficit bugetar', 'deficit public', 'budget deficit'],
  GD: ['datoria publica', 'datorie publica', 'public debt'],
  AROPE: ['arope'],
  UNE: ['rata somajului', 'unemployment rate'],
}

/** Lower case without accents, as the published catalogue keeps its search text. */
export const normalize = (text: string): string => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').trim()

/** Plain words between single spaces, with a leading one so that " term" finds a word start. */
const toWords = (text: string): string =>
  ` ${normalize(text)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()}`

const toTokens = (query: string): readonly string[] =>
  normalize(query)
    .split(/[^a-z0-9_]+/)
    .filter((token) => /[a-z0-9]/.test(token) && !STOP_WORDS.has(token))

/** The saved catalogue joins the topics with " › ", the published one with " / ". */
export const topicsOf = (path: string): string[] =>
  // Some source folders are visual separators such as "---". Keep them in the original paths.
  path.split(/ [›/] /u).filter((label) => !/^[-_.]+$/u.test(label))

export function toProduct(source: ProductSource): Product {
  const { title, start, end, paths } = source
  const ro = source.metadata?.unofficialRo
  return {
    ...source,
    period: start === end ? start : [start, end].filter(Boolean).join('–'),
    endYear: Number(end.slice(0, 4)) || 0,
    topic: topicsOf(paths[0] ?? '').pop() ?? '',
    themes: [...new Set(paths.map((path) => topicsOf(path)[0]).filter(Boolean))],
    titleText: toWords(ro ? [title, ro.title].join(' ') : title),
    topicText: toWords([...paths, ...(ro?.paths ?? [])].join(' ')),
  }
}

function fromRow(row: CatalogRow, paths: readonly string[]): Product {
  const [code, title, , , , start, end, , pathIndices, geoMask] = row
  return toProduct({
    code,
    title,
    url: dataBrowserUrl(code),
    start,
    end,
    paths: pathIndices.map((index) => paths[index] ?? ''),
    hasRomania: (geoMask & ROMANIA_BIT) !== 0,
    hasUnion: (geoMask & UNION_BIT) !== 0,
  })
}

/**
 * The gallery's saved catalogue, as text: TypeScript need not infer 7,752 rows, and a bare JSON URL goes through the
 * app router in development. A glob, because a build may lack `src/development` altogether; there it finds nothing.
 */
const savedCatalog: Readonly<Record<string, () => Promise<string>>> = import.meta.env.DEV
  ? import.meta.glob<string>('/src/development/prototypes/eurostat/fixtures/catalog.json', {
      query: '?raw',
      import: 'default',
    })
  : {}

/** For the development gallery only. The public page asks the API, one page of results at a time. */
export async function loadCatalog({ signal }: { readonly signal: AbortSignal }): Promise<CatalogIndex> {
  const [load] = Object.values(savedCatalog)
  if (!load) throw new Error('The saved Eurostat catalogue exists only in development')
  const raw = await load()
  signal.throwIfAborted()
  const [rows, paths] = JSON.parse(raw) as CatalogFixture
  const products = rows.map((row) => fromRow(row, paths))
  const counts = new Map<string, number>()
  for (const product of products) {
    for (const theme of product.themes) counts.set(theme, (counts.get(theme) ?? 0) + 1)
  }
  const themes = [...counts].sort((a, b) => b[1] - a[1]).map(([theme]) => theme)
  return { products, themes }
}

function aliasTerms(token: string): readonly string[] {
  return ALIASES.flatMap(([stem, terms]) => {
    if (stem.length <= 3) return token === stem ? terms : []
    const matches = token.startsWith(stem) || (token.length >= 4 && stem.startsWith(token))
    return matches ? terms : []
  })
}

function matchesPhrase(code: string, tokens: readonly string[]): boolean {
  const phrases = PRODUCT_PHRASES[code.toLowerCase()] ?? []
  return phrases.some((phrase) => {
    const stems = phrase.split(' ')
    return stems.length === tokens.length && stems.every((stem) => tokens.some((token) => token.startsWith(stem)))
  })
}

/** Words whose meaning depends on the ones beside them, in the terms Eurostat uses. Expects normalized text. */
const toEnglishContext = (query: string): string =>
  query
    // "Venit mediu" and "salariul net mediu pe economie" are averages; any other "mediu" is the environment.
    .replace(
      /\b((?:venit|salar|castig)[a-z]*(?:\s+(?:net|brut)[a-z]*)?)\s+(?:mediu|medie|medii)\b(?:\s+pe\s+economie\b)?/g,
      '$1 average'
    )
    // An average income query needs the income sense of venit.
    .replace(/\bvenit[a-z]* average\b/g, 'income average')
    // "Impozit pe venit" is a tax on income; "venit" alone may also be revenue.
    .replace(/\bpe venit[a-z]*/g, 'income')
    // "Speranța de viață la naștere" is about an age, not the number of births.
    .replace(/\bla nastere\b/g, 'birth')

const hasWord = (text: string, term: string): boolean =>
  WHOLE_WORDS.has(term) ? `${text} `.includes(` ${term} `) : text.includes(` ${term}`)

/** Only typed text may match inside a word, except "rent": it must not find "current" or "ilc_caparents". */
const isWordStartOnly = (token: string): boolean => token.startsWith('rent')

function scoreTerm(product: Product, term: string, isAlias = false): number {
  if (hasWord(product.titleText, term)) return 10
  if (isAlias && MEASURE_TERMS.has(term)) return 0
  const wordStartOnly = isAlias || isWordStartOnly(term)
  const code = `_${product.code.toLowerCase()}`
  if (term.length >= 3 && code.includes(wordStartOnly ? `_${term}` : term)) return 6
  if (!wordStartOnly && term.length >= 4 && product.titleText.includes(term)) return 5
  if (hasWord(product.topicText, term)) return 3
  return 0
}

/** One word of a query, with the English terms it may stand for. */
interface Term {
  readonly token: string
  readonly aliases: readonly string[]
}

/** Expects normalized text. */
const toTerms = (query: string): readonly Term[] =>
  toTokens(toEnglishContext(query)).map((token) => ({
    token,
    aliases: aliasTerms(token),
  }))

/** Every word must be found, as typed or through its English terms; else 0. */
function scoreTerms(product: Product, terms: readonly Term[]): number {
  let score = 0
  for (const { token, aliases } of terms) {
    const best = Math.max(scoreTerm(product, token), ...aliases.map((term) => scoreTerm(product, term, true)))
    if (best === 0) return 0
    score += best
  }
  return score
}

/** Only the products that have every word, those with the words in the title before those with them in a topic. */
export const rankByTerms = (products: readonly Product[], terms: readonly Term[]): readonly Product[] =>
  products
    .map((product) => ({ product, score: scoreTerms(product, terms) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ product }) => product)

/** One text to ask the published catalogue for. */
interface SearchStep {
  readonly q: string
  /** The query's words, when each result must be checked against them: `q` is our translation, or has "rent". */
  readonly terms?: readonly Term[]
}

export interface SearchPlan {
  /** Datasets that a known phrase names, before any others. */
  readonly codes: readonly string[]
  /** Asked in order; without any, the query names nothing. */
  readonly steps: readonly SearchStep[]
}

const MAX_TRANSLATIONS = 4

/**
 * A query in the words the published catalogue may have. The catalogue takes one text at a time and its titles are in
 * English, so each translation of the Romanian words is a step of its own. The words as typed come last: they find the
 * Romanian synonyms the catalogue keeps, but also unrelated English words, such as "medium" for „mediu".
 */
export function planSearch(query: string): SearchPlan {
  const text = normalize(query)
  const terms = toTerms(text)
  if (terms.length === 0) return { codes: [], steps: [] }

  const typed = text
    .split(/\s+/u)
    .map((word) => word.replace(/^[^a-z0-9]+|[^a-z0-9]+$/gu, ''))
    .filter((word) => word && !STOP_WORDS.has(word))
    .join(' ')
  // One word with a digit or an underscore is a dataset code, whole or in part.
  if (/^\S*[\d_]\S*$/u.test(typed)) return { codes: [], steps: [{ q: typed }] }

  const count = Math.min(MAX_TRANSLATIONS, Math.max(...terms.map(({ aliases }) => aliases.length)))
  const translations = Array.from({ length: count }, (_, index) => {
    const words = terms.flatMap(({ token, aliases }) =>
      (aliases[Math.min(index, aliases.length - 1)] ?? token).split(' ')
    )
    return [...new Set(words)].join(' ')
  })
  const tokens = terms.map(({ token }) => token)
  return {
    codes: Object.keys(PRODUCT_PHRASES).filter((code) => matchesPhrase(code, tokens)),
    steps: [
      ...[...new Set(translations)].filter((q) => q !== typed).map((q) => ({ q, terms })),
      { q: typed, terms: tokens.some(isWordStartOnly) ? terms : undefined },
    ],
  }
}

const isCovered = (product: Product, filters: CatalogFilters): boolean =>
  (!filters.romania || product.hasRomania === true) &&
  (!filters.union || product.hasUnion === true) &&
  (!filters.theme || product.themes.includes(filters.theme))

/** The gallery's search. An exact code comes first, then a known phrase. */
export function searchProducts(
  products: readonly Product[],
  query: string,
  filters: CatalogFilters
): readonly Product[] {
  const code = normalize(query)
  const terms = toTerms(code)
  const tokens = terms.map(({ token }) => token)
  // A query of punctuation or link words alone names nothing.
  if (code && terms.length === 0) return []
  const thisYear = new Date().getFullYear()
  const hits: { readonly product: Product; readonly score: number }[] = []

  for (const product of products) {
    if (!isCovered(product, filters)) continue
    const productCode = product.code.toLowerCase()
    let score = 0
    if (code && productCode === code) score += 1000
    else if (code && productCode.startsWith(code)) score += 40
    if (matchesPhrase(product.code, tokens)) {
      score += 100
    } else if (terms.length > 0) {
      const found = scoreTerms(product, terms)
      if (found === 0) continue
      score += found
    }
    // Between equal matches: Romanian coverage, recent data, then the shorter, more general title.
    if (product.hasRomania) score += 2
    if (product.hasUnion) score += 1
    if (product.endYear >= thisYear - 3) score += 2
    else if (product.endYear < thisYear - 8) score -= 4
    hits.push({ product, score: score - product.title.length / 100 })
  }

  return hits.sort((a, b) => b.score - a.score).map((hit) => hit.product)
}

/**
 * Drops a Romanian ending, or a plural "s", from a longer word: "șomajului" finds "șomaj".
 * A fixed number of letters would also join different words, such as "unemployed" and "unemployment".
 */
const withoutEnding = (token: string): string =>
  token.length > 5
    ? token.replace(/^(.{4,}?)(?:urilor|ului|urile|ilor|elor|ile|ele|uri|ul|ei|ii|ea|ia|a|e|i|u|s)$/, '$1')
    : token

/** The reviewed indicators for a query. They need no catalog, unless a topic is chosen. */
export function searchMetrics(
  metrics: readonly Metric[],
  query: string,
  theme: string,
  products: readonly Product[]
): readonly Metric[] {
  const tokens = toTokens(query)
  if (query.trim() && tokens.length === 0) return []
  return metrics.filter((metric) => {
    const code = metric.code.toLowerCase()
    if (theme) {
      const source = products.find((product) => product.code.toLowerCase() === code)
      if (!source?.themes.includes(theme)) return false
    }
    const names = METRIC_NAMES[metric.id] ?? []
    const words = toWords([metric.title, METRIC_TAGS[metric.id], ...names].join(' '))
    return tokens.every((token) => {
      if (token.length >= 3 && code.includes(token)) return true
      const stem = token.startsWith('cheltuial') ? 'cheltuieli' : withoutEnding(token)
      return hasWord(words, stem)
    })
  })
}

/** Only a complete name or unique source code can open a chart directly. */
export function findNamedMetric(metrics: readonly Metric[], query: string): Metric | undefined {
  const code = normalize(query)
  const sameCode = metrics.filter((metric) => metric.code.toLowerCase() === code)
  if (sameCode.length > 0) return sameCode.length === 1 ? sameCode[0] : undefined
  const name = toWords(query)
  return metrics.find((metric) =>
    [metric.title, ...(METRIC_NAMES[metric.id] ?? [])].some((known) => toWords(known) === name)
  )
}

const DATA_BROWSER = 'https://ec.europa.eu/eurostat/databrowser/'

const dataBrowserUrl = (code: string): string => `${DATA_BROWSER}view/${encodeURIComponent(code)}/default/table?lang=en`

/** The catalogue's own link when it is a page a reader can open; an API address or another host is not. */
export const officialUrl = (code: string, sourceUrl: string): string =>
  sourceUrl.startsWith(DATA_BROWSER) ? sourceUrl : dataBrowserUrl(code)
