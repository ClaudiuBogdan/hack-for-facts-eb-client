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
  ['somer', ['unemployed', 'unemployment']],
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
  ['tax', ['tax']],
  ['impozit', ['tax']],
  ['educat', ['education']],
  ['invatam', ['education']],
  ['scoal', ['school', 'education']],
  ['elev', ['pupils']],
  ['student', ['students']],
  ['sanat', ['health']],
  ['spital', ['hospital']],
  ['medic', ['physicians', 'medical', 'doctors']],
  ['protect', ['protection']],
  ['pensi', ['pension']],
  ['aparar', ['defence']],
  ['munc', ['labour', 'employment', 'work']],
  ['ocupar', ['employment']],
  ['angajat', ['employees', 'employment']],
  ['salar', ['earnings', 'wages']],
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
  ['apa', ['water']],
  ['natal', ['births', 'fertility']],
  ['naster', ['births']],
  ['deces', ['deaths']],
  ['mortal', ['mortality', 'deaths']],
  ['migrat', ['migration', 'immigration']],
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

/** Words a reader may use for the reviewed indicators beyond the title. */
const METRIC_TAGS: Readonly<Record<MetricId, string>> = {
  B9: 'deficit bugetar excedent sold buget balance surplus',
  GD: 'datorie publica guvernamentala debt',
  TE: 'cheltuieli bugetare publice buget stat expenditure',
  TR: 'venituri bugetare publice buget stat taxe impozite revenue',
  GF09: 'cheltuieli educatie invatamant scoala education cofog',
  GF07: 'cheltuieli sanatate spitale health cofog',
  GF10: 'cheltuieli protectie sociala pensii ajutoare social protection cofog',
  GF02: 'cheltuieli aparare armata militar defence cofog',
  AROPE: 'saracie excluziune sociala risc arope poverty',
  UNE: 'somaj someri munca unemployment',
  PPS: 'pib pe cap de locuitor putere de cumparare pps gdp per capita',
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

function scoreTerm(product: Product, term: string): number {
  if (product.titleText.includes(` ${term}`)) return 10
  if (term.length >= 3 && product.code.toLowerCase().includes(term)) return 6
  if (term.length >= 4 && product.titleText.includes(term)) return 5
  if (product.topicText.includes(` ${term}`)) return 3
  return 0
}

const isCovered = (product: Product, filters: CatalogFilters): boolean =>
  (!filters.romania || (product.geoMask & ROMANIA_BIT) !== 0) &&
  (!filters.union || (product.geoMask & UNION_BIT) !== 0) &&
  (!filters.theme || product.themes.includes(filters.theme))

export const hasRomania = (product: Product): boolean => (product.geoMask & ROMANIA_BIT) !== 0
export const hasUnion = (product: Product): boolean => (product.geoMask & UNION_BIT) !== 0

/** Every word must be found, as typed or through its English terms. An exact code comes first. */
export function searchProducts(
  products: readonly Product[],
  query: string,
  filters: CatalogFilters
): readonly Product[] {
  const code = normalize(query)
  const terms = toTokens(query).map((token) => [token, ...aliasTerms(token)])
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
    let found = true
    for (const alternatives of terms) {
      const best = Math.max(...alternatives.map((term) => scoreTerm(product, term)))
      if (best === 0) {
        found = false
        break
      }
      score += best
    }
    if (!found) continue
    // Between equal matches: Romanian coverage, recent data, then the shorter, more general title.
    if (hasRomania(product)) score += 2
    if (hasUnion(product)) score += 1
    if (product.endYear >= thisYear - 3) score += 2
    else if (product.endYear < thisYear - 8) score -= 4
    hits.push({ product, score: score - product.title.length / 100 })
  }

  return hits.sort((a, b) => b.score - a.score).map((hit) => hit.product)
}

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
    const words = toWords(`${metric.title} ${METRIC_TAGS[metric.id]}`).trim().split(' ')
    return tokens.every(
      (token) =>
        (token.length >= 3 && code.includes(token)) ||
        // Five shared letters cover Romanian endings: "șomajului" finds "șomaj".
        words.some((word) => word.startsWith(token.length > 5 ? token.slice(0, 5) : token))
    )
  })
}

export const dataBrowserUrl = (code: string): string =>
  `https://ec.europa.eu/eurostat/databrowser/view/${encodeURIComponent(code)}/default/table?lang=en`
