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

export interface Product {
  readonly code: string
  readonly title: string
  readonly updated: string
  readonly period: string
  readonly endYear: number
  /** The narrowest topic of the first placement, in Eurostat's own words. */
  readonly topic: string
  readonly themes: readonly string[]
  readonly geoMask: number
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
  // Age groups and thousands of people are available in the table, beyond the chart's rate.
  une_rt_a: ['somer', 'numar somer', 'tiner somer'],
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

const normalize = (text: string): string => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').trim()

/** Plain words between single spaces, with a leading one so that " term" finds a word start. */
const toWords = (text: string): string =>
  ` ${normalize(text)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()}`

const toTokens = (query: string): readonly string[] =>
  normalize(query)
    .split(/[^a-z0-9_]+/)
    .filter((token) => /[a-z0-9]/.test(token) && !STOP_WORDS.has(token))

function toProduct(row: CatalogRow, paths: readonly string[]): Product {
  const [code, title, , updated, , start, end, , pathIndices, geoMask] = row
  const placements = pathIndices.map((index) => paths[index] ?? '')
  return {
    code,
    title,
    updated,
    period: start === end ? start : [start, end].filter(Boolean).join('–'),
    endYear: Number(end.slice(0, 4)) || 0,
    topic: (placements[0] ?? '').split(' › ').pop() ?? '',
    themes: [...new Set(placements.map((path) => path.split(' › ')[0]).filter(Boolean))],
    geoMask,
    titleText: toWords(title),
    topicText: toWords(placements.join(' ')),
  }
}

// Keep the index out of the initial page and avoid inferring 7,752 JSON rows in TypeScript.
// Vite serves this as a module. A bare JSON URL goes through the app router in development.
export async function loadCatalog({ signal }: { readonly signal: AbortSignal }): Promise<CatalogIndex> {
  const { default: raw } = await import('../fixtures/catalog.json?raw')
  signal.throwIfAborted()
  const [rows, paths] = JSON.parse(raw) as CatalogFixture
  const products = rows.map((row) => toProduct(row, paths))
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

function matchesPhrase(product: Product, tokens: readonly string[]): boolean {
  const phrases = PRODUCT_PHRASES[product.code.toLowerCase()] ?? []
  return phrases.some((phrase) => {
    const stems = phrase.split(' ')
    return (
      stems.length === tokens.length && stems.every((stem) => tokens.some((token) => token.startsWith(stem)))
    )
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
    // "Impozit pe venit" is a tax on income; "venit" alone may also be revenue.
    .replace(/\bpe venit[a-z]*/g, 'income')
    // "Speranța de viață la naștere" is about an age, not the number of births.
    .replace(/\bla nastere\b/g, 'birth')

const hasWord = (text: string, term: string): boolean =>
  WHOLE_WORDS.has(term) ? `${text} `.includes(` ${term} `) : text.includes(` ${term}`)

/** Only typed text may match inside a word, except "rent": it must not find "current" or "ilc_caparents". */
function scoreTerm(product: Product, term: string, isAlias = false): number {
  if (hasWord(product.titleText, term)) return 10
  if (isAlias && MEASURE_TERMS.has(term)) return 0
  const wordStartOnly = isAlias || term.startsWith('rent')
  const code = `_${product.code.toLowerCase()}`
  if (term.length >= 3 && code.includes(wordStartOnly ? `_${term}` : term)) return 6
  if (!wordStartOnly && term.length >= 4 && product.titleText.includes(term)) return 5
  if (hasWord(product.topicText, term)) return 3
  return 0
}

const isCovered = (product: Product, filters: CatalogFilters): boolean =>
  (!filters.romania || (product.geoMask & ROMANIA_BIT) !== 0) &&
  (!filters.union || (product.geoMask & UNION_BIT) !== 0) &&
  (!filters.theme || product.themes.includes(filters.theme))

export const hasRomania = (product: Product): boolean => (product.geoMask & ROMANIA_BIT) !== 0
export const hasUnion = (product: Product): boolean => (product.geoMask & UNION_BIT) !== 0

/** Every word must be found, as typed or through its English terms. An exact code comes first, then a known phrase. */
export function searchProducts(
  products: readonly Product[],
  query: string,
  filters: CatalogFilters
): readonly Product[] {
  const code = normalize(query)
  const tokens = toTokens(toEnglishContext(code))
  const terms = tokens.map((token) => ({ token, aliases: aliasTerms(token) }))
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
    if (matchesPhrase(product, tokens)) {
      score += 100
    } else {
      let found = true
      for (const { token, aliases } of terms) {
        let best = scoreTerm(product, token)
        for (const term of aliases) {
          best = Math.max(best, scoreTerm(product, term, true))
        }
        if (!best) {
          found = false
          break
        }
        score += best
      }
      if (!found) continue
    }
    // Between equal matches: Romanian coverage, recent data, then the shorter, more general title.
    if (hasRomania(product)) score += 2
    if (hasUnion(product)) score += 1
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

export const dataBrowserUrl = (code: string): string =>
  `https://ec.europa.eu/eurostat/databrowser/view/${encodeURIComponent(code)}/default/table?lang=en`
