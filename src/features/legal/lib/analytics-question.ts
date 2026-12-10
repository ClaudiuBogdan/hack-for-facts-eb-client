import { t } from '@lingui/core/macro'
import type { LegalAnalyticsArgs, LegalAnalyticsLens, LegalAnalyticsOrder } from '@/schemas/legal-analytics'

/**
 * The analysis page's question, read from and written to the address with Romanian keys (the default view
 * carries none), and its mapping onto the API's arguments. Values are kept as the layer names them (type keys,
 * lineage names): the server validates them against the published layer, and an address the layer cannot answer
 * comes back as a 400 the page states.
 *
 * The page's tabs are the values of `vedere`; two came with the redesign (spec
 * docs/superpowers/specs/2026-12-08-legislation-analytics-redesign-design.md): `familie` (the issuers' tab at its
 * coarse level, read as `vedere: 'emitent'` with `familii`) and `acte` (the selection's acts). No key changes
 * meaning, so every address the page wrote before reads the same; `tema` and `domeniu`, which the layer does not
 * serve, read as the default tab. This module loads with every page (the section's head reads its keys): it imports
 * neither the value labels nor the headline's words (`analytics-sentence.ts`).
 */

export const LENSES = ['felul', 'emitent', 'tip', 'dinamica', 'legaturi', 'acte'] as const
export type Lens = (typeof LENSES)[number]
/** The lenses that are columns of the insights layer (rank, series, grid). */
export const DATA_LENSES = ['felul', 'emitent', 'tip', 'dinamica'] as const
export type DataLens = (typeof DATA_LENSES)[number]

export const FORMS = ['clasament', 'timp', 'grila'] as const
export type Form = (typeof FORMS)[number]
export const ORDERS = ['modificari', 'decizii', 'versiuni', 'citari', 'an'] as const
export type Order = (typeof ORDERS)[number]

export type Question = {
  readonly populatie: 'flux' | 'stoc'
  readonly vedere: Lens
  /** The issuers' tab by family (ten rows) rather than by issuer: in the address, `vedere=familie`. */
  readonly familii: boolean
  /** The Felul lens by kind rather than by group. */
  readonly fin: boolean
  readonly forma: Form
  readonly cu: DataLens
  readonly an: { readonly from: number; readonly to: number } | null
  readonly tip: readonly string[]
  readonly emitent: string | null
  readonly familie: string | null
  readonly felul: string | null
  readonly dinamica: number | null
  readonly ordine: Order
}

export const DEFAULT_QUESTION: Question = {
  populatie: 'flux',
  vedere: 'felul',
  familii: false,
  fin: false,
  forma: 'clasament',
  cu: 'tip',
  an: null,
  tip: [],
  emitent: null,
  familie: null,
  felul: null,
  dinamica: null,
  ordine: 'modificari',
}

const text = (v: unknown): string => (typeof v === 'number' ? String(v) : typeof v === 'string' ? v : '')
function oneOf<T extends string>(v: unknown, list: readonly T[], fallback: T): T {
  const s = text(v)
  return (list as readonly string[]).includes(s) ? (s as T) : fallback
}
const KEY = /^[a-z0-9_-]{1,64}$/u

/** The years the API answers (its own bounds): a period outside them is not a question it takes. */
export const YEAR_MIN = 1800
export const YEAR_MAX = 2100
const inYears = (year: number) => year >= YEAR_MIN && year <= YEAR_MAX

/** The value of `vedere` that names the issuers' tab at the families level. */
const FAMILIES_VIEW = 'familie'

/** Every key the address carries is read; an unreadable one falls back to its default. */
export function readQuestion(search: Record<string, unknown>): Question {
  const an = /^(\d{4})(?:-(\d{4}))?$/u.exec(text(search['an']))
  const from = an ? Number(an[1]) : null
  const to = an ? Number(an[2] ?? an[1]) : null
  const tip = [...new Set(text(search['tip']).split(',').filter((s) => KEY.test(s)))].sort().slice(0, 25)
  const emitent = text(search['emitent']).trim()
  const familie = text(search['familie'])
  const felul = text(search['felul'])
  const dinamica = text(search['dinamica'])
  const cu = oneOf(search['cu'], DATA_LENSES, 'tip')
  const families = text(search['vedere']) === FAMILIES_VIEW
  // The hub's old links to the acts (`?ordine=citari#acte`) carry an order and neither a tab nor a form: they open the
  // acts. An address with a chart form keeps its chart.
  const oldActsLink = text(search['vedere']) === '' && text(search['forma']) === '' && (ORDERS as readonly string[]).includes(text(search['ordine']))
  return {
    populatie: oneOf(search['populatie'], ['flux', 'stoc'] as const, 'flux'),
    vedere: families ? 'emitent' : oldActsLink ? 'acte' : oneOf(search['vedere'], LENSES, 'felul'),
    familii: families,
    fin: text(search['fin']) === '1',
    forma: oneOf(search['forma'], FORMS, 'clasament'),
    cu,
    an: from !== null && to !== null && from <= to && inYears(from) && inYears(to) ? { from, to } : null,
    tip,
    // Kept whatever its length: the layer names joint issuers at length, and the server checks the name.
    emitent: emitent !== '' ? emitent : null,
    familie: KEY.test(familie) ? familie : null,
    felul: KEY.test(felul) ? felul : null,
    dinamica: /^[0-3]$/u.test(dinamica) ? Number(dinamica) : null,
    ordine: oneOf(search['ordine'], ORDERS, 'modificari'),
  }
}

/** The address of a question: only what differs from the default. The families level is a value of `vedere`. */
export function searchOfQuestion(q: Question): Record<string, string | undefined> {
  return {
    populatie: q.populatie === 'flux' ? undefined : q.populatie,
    // the default tab is written when an order would otherwise read as an old link to the acts
    vedere: q.vedere === 'felul' ? (q.ordine !== 'modificari' && q.forma === 'clasament' ? 'felul' : undefined) : q.vedere === 'emitent' && q.familii ? FAMILIES_VIEW : q.vedere,
    fin: q.fin ? '1' : undefined,
    forma: q.forma === 'clasament' ? undefined : q.forma,
    cu: q.forma === 'grila' && q.cu !== 'tip' ? q.cu : undefined,
    an: q.an ? (q.an.from === q.an.to ? String(q.an.from) : `${String(q.an.from)}-${String(q.an.to)}`) : undefined,
    tip: q.tip.length ? q.tip.join(',') : undefined,
    emitent: q.emitent ?? undefined,
    familie: q.familie ?? undefined,
    felul: q.felul ?? undefined,
    dinamica: q.dinamica === null ? undefined : String(q.dinamica),
    ordine: q.ordine === 'modificari' ? undefined : q.ordine,
  }
}

/** A filter is chosen: a period, a type, an issuer or a family, a Felul class, a versions band, or the stock. */
export function isFiltered(q: Question): boolean {
  return filterCount(q) > 0
}

/** How many filters the question carries: one per headline phrase (`phrasesOf`), never the tab, level, form or order. */
export function filterCount(q: Question): number {
  return [q.tip.length > 0, q.felul !== null, q.an !== null, q.familie !== null, q.emitent !== null, q.dinamica !== null, q.populatie === 'stoc'].filter(Boolean)
    .length
}

/** The API's filter arguments of a question (absent = the API's default), in the server's canonical order. */
export function filterArgs(q: Question): LegalAnalyticsArgs {
  return {
    ...(q.populatie === 'stoc' && { population: 'stock' as const }),
    ...(q.an && { from: q.an.from, to: q.an.to }),
    ...(q.tip.length > 0 && { type: q.tip }),
    ...(q.emitent !== null && { issuer: q.emitent }),
    ...(q.familie !== null && { family: q.familie }),
    ...(q.felul !== null && { felul: q.felul }),
    ...(q.dinamica !== null && { versions: q.dinamica }),
  }
}

/** The same filter without the period: the years band draws every year and marks the chosen ones. */
export function filterArgsEveryYear(q: Question): LegalAnalyticsArgs {
  return filterArgs({ ...q, an: null })
}

export const isDataLens = (lens: Lens): lens is DataLens => (DATA_LENSES as readonly string[]).includes(lens)

/** The layer's lens of a data tab, at the level the reader chose. A tab that is not a column reads as Felul. */
export function lensOf(q: Question, tab: DataLens = isDataLens(q.vedere) ? q.vedere : 'felul'): LegalAnalyticsLens {
  if (tab === 'felul') return q.fin ? 'kind' : 'felul'
  if (tab === 'emitent') return q.familii ? 'family' : 'issuer'
  if (tab === 'tip') return 'type'
  return 'versions'
}

/** The other lens a cross sets against the tab's rows: the reader's, or the first other data lens. */
export function crossOf(q: Question): DataLens {
  const tab: DataLens = isDataLens(q.vedere) ? q.vedere : 'felul'
  const others = DATA_LENSES.filter((other) => other !== tab)
  return others.includes(q.cu) ? q.cu : (others[0] ?? 'tip')
}

/** The cross's own lens: the Felul axis by groups and the issuers by family, so the columns stay few. */
function crossLens(lens: DataLens): LegalAnalyticsLens {
  if (lens === 'felul') return 'felul'
  if (lens === 'emitent') return 'family'
  if (lens === 'tip') return 'type'
  return 'versions'
}

/**
 * The answer a question's chart reads, as the page and the route loader both ask it (one query, one cache
 * entry): a ranking's breakdown, a series, or a grid, at the level the reader chose (groups or kinds, families or
 * issuers). `null` on the tabs that name acts (links, acts), which have no aggregate chart.
 */
export function chartRead(q: Question): readonly ['breakdown' | 'series' | 'grid', LegalAnalyticsArgs] | null {
  if (!isDataLens(q.vedere)) return null
  const base = filterArgs(q)
  const lens = lensOf(q)
  if (q.forma === 'timp') return ['series', { ...base, lens }]
  if (q.forma === 'grila') return ['grid', { ...base, lens, by: crossLens(crossOf(q)) }]
  return ['breakdown', { ...base, lens, ...(lens === 'issuer' && { limit: 50 }) }]
}

/** The years band's read, under every answer: the selection's acts a year by the Felul axis, every year asked. */
export function yearsRead(q: Question): readonly ['series', LegalAnalyticsArgs] {
  return ['series', { ...filterArgsEveryYear(q), lens: 'felul' }]
}

export const API_ORDER: Readonly<Record<Order, LegalAnalyticsOrder>> = {
  modificari: 'amended',
  decizii: 'court',
  versiuni: 'versions',
  citari: 'cited',
  an: 'year',
}

// ─────────────────────────────────────────────────────────── drill-down ──

/**
 * A row's click: the row becomes a filter and, where the tab has a finer level, the tab opens on it (a group's
 * kinds, a family's issuers). The same row again drops the filter. A pick never widens the selection: a family
 * picked keeps an issuer already chosen. The tabs that name acts have no rows to pick.
 */
export function pick(q: Question, key: string): Question {
  if (q.vedere === 'felul') {
    if (q.felul === key) return { ...q, felul: null }
    // a group opens on its kinds; a kind, the uncertain and the unplaced are the last level
    const group = !q.fin && key !== 'uncertain' && key !== 'unplaced'
    return { ...q, felul: key, fin: group ? true : q.fin }
  }
  if (q.vedere === 'emitent') {
    if (q.familii) return q.familie === key ? { ...q, familie: null } : { ...q, familie: key, familii: false }
    // the row of acts without an issuer in the source is not an issuer to filter by
    if (key === '') return q
    return q.emitent === key ? { ...q, emitent: null } : { ...q, emitent: key }
  }
  if (q.vedere === 'tip') return { ...q, tip: q.tip.length === 1 && q.tip[0] === key ? [] : [key] }
  if (q.vedere === 'dinamica') return { ...q, dinamica: q.dinamica === Number(key) ? null : Number(key) }
  return q
}

/** The row the tab marks as chosen. */
export function pickedKey(q: Question): string | null {
  if (q.vedere === 'felul') return q.felul
  if (q.vedere === 'emitent') return q.familii ? q.familie : q.emitent
  if (q.vedere === 'tip') return q.tip.length === 1 ? (q.tip[0] ?? null) : null
  if (q.vedere === 'dinamica') return q.dinamica === null ? null : String(q.dinamica)
  return null
}

// ─────────────────────────────────────────────────────── ready questions ──

export type ReadyQuestion = { readonly group: string; readonly text: string; readonly to: Question }

const ask = (patch: Partial<Question>): Question => ({ ...DEFAULT_QUESTION, ...patch })

/** Questions a reader asks first. Each is the page's own question, asked afresh: it only sets the address. */
export function readyQuestions(): readonly ReadyQuestion[] {
  const howMany = t`Cât`
  const who = t`Cine`
  const changes = t`Ce se schimbă`
  return [
    { group: howMany, text: t`Câte acte se publică pe an?`, to: ask({ forma: 'timp' }) },
    { group: howMany, text: t`Câte legi se adoptă pe an?`, to: ask({ tip: ['lege'], forma: 'timp' }) },
    { group: howMany, text: t`Câte ordonanțe de urgență se dau pe an?`, to: ask({ tip: ['ordonanta-urgenta'], forma: 'timp' }) },
    { group: who, text: t`Cine emite cele mai multe acte?`, to: ask({ vedere: 'emitent', familii: true }) },
    { group: who, text: t`Ce fel de acte dau ministerele?`, to: ask({ familie: 'ministere' }) },
    { group: who, text: t`Care ministere dau cele mai multe ordine?`, to: ask({ tip: ['ordin'], familie: 'ministere', vedere: 'emitent' }) },
    { group: changes, text: t`Care acte sunt modificate cel mai des?`, to: ask({ vedere: 'acte', ordine: 'modificari' }) },
    { group: changes, text: t`Care legi sunt cele mai citate?`, to: ask({ tip: ['lege'], vedere: 'acte', ordine: 'citari' }) },
    { group: changes, text: t`Ce acte apar cel mai des în deciziile instanțelor?`, to: ask({ vedere: 'acte', ordine: 'decizii' }) },
    { group: changes, text: t`Cine modifică ce?`, to: ask({ vedere: 'legaturi' }) },
  ]
}
