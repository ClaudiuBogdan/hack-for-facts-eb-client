import { FAMILY_LABEL, GROUP_LABEL, KIND_LABEL, TYPE_LABEL, VERSIONS_LABEL } from '@/features/legal/lib/analytics-labels'
import {
  DEFAULT_QUESTION,
  filterArgs,
  readQuestion,
  searchOfQuestion,
  type DataLens,
  type Question,
} from '@/features/legal/lib/analytics-question'
import type { LegalAnalyticsArgs, LegalAnalyticsLens } from '@/schemas/legal-analytics'

/**
 * The redesigned analysis page's question (spec docs/superpowers/specs/2026-12-08-legislation-analytics-redesign-design.md):
 * the production page's own question and address keys, with two more values of `vedere`: `familie` (the issuers'
 * tab at its coarse level) and `acte` (the acts of the selection, as a tab). No key changes meaning, so every
 * address the production page wrote reads the same here; `tema` and `domeniu`, which the layer does not serve,
 * read as the default tab.
 */

export const TABS = ['felul', 'emitent', 'tip', 'dinamica', 'legaturi', 'acte'] as const
export type Tab = (typeof TABS)[number]
/** The tabs that are columns of the layer: ranked, drawn in time, crossed. */
export const DATA_TABS = ['felul', 'emitent', 'tip', 'dinamica'] as const
export type DataTab = (typeof DATA_TABS)[number]
export const isDataTab = (tab: Tab): tab is DataTab => (DATA_TABS as readonly string[]).includes(tab)

export type Question2 = Omit<Question, 'vedere'> & {
  readonly vedere: Tab
  /** The issuers' tab by family (ten rows) rather than by issuer. */
  readonly familii: boolean
}

export const DEFAULT_QUESTION2: Question2 = { ...DEFAULT_QUESTION, vedere: 'felul', familii: false }

export function readQuestion2(search: Record<string, unknown>): Question2 {
  const base = readQuestion(search)
  const raw = typeof search['vedere'] === 'string' ? search['vedere'] : ''
  const vedere: Tab = raw === 'familie' ? 'emitent' : (TABS as readonly string[]).includes(raw) ? (raw as Tab) : 'felul'
  return { ...base, vedere, familii: raw === 'familie' }
}

/** The address of a question: only what differs from the default. */
export function searchOfQuestion2(q: Question2): Record<string, string | undefined> {
  const base = searchOfQuestion({ ...q, vedere: 'felul' })
  const vedere = q.vedere === 'felul' ? undefined : q.vedere === 'emitent' && q.familii ? 'familie' : q.vedere
  // the cross's second lens is kept only by a cross
  return { ...base, vedere }
}

/** The API's filter arguments (absent = its default). */
export const filterArgs2 = (q: Question2): LegalAnalyticsArgs => filterArgs({ ...q, vedere: 'felul' })

/** The same filter without the period: the years band draws every year and marks the chosen ones. */
export function filterArgsEveryYear(q: Question2): LegalAnalyticsArgs {
  return filterArgs({ ...q, an: null, vedere: 'felul' })
}

/** The layer's lens of a data tab, at the level the reader chose. */
export function lensOf(q: Question2, tab: DataTab = isDataTab(q.vedere) ? q.vedere : 'felul'): LegalAnalyticsLens {
  if (tab === 'felul') return q.fin ? 'kind' : 'felul'
  if (tab === 'emitent') return q.familii ? 'family' : 'issuer'
  if (tab === 'tip') return 'type'
  return 'versions'
}

/** The lens a cross sets against the tab's: the reader's, or the first other one. */
export function crossOf(q: Question2): DataTab {
  const tab: DataTab = isDataTab(q.vedere) ? q.vedere : 'felul'
  const others = DATA_TABS.filter((other) => other !== tab)
  return others.includes(q.cu as DataTab) ? (q.cu as DataTab) : (others[0] ?? 'tip')
}

/** The cross's own lens: the Felul axis by groups and the issuers by family, so the columns stay few. */
function crossLens(tab: DataLens): LegalAnalyticsLens {
  if (tab === 'felul') return 'felul'
  if (tab === 'emitent') return 'family'
  if (tab === 'tip') return 'type'
  return 'versions'
}

/** The aggregate read of a data tab in the form the reader chose; `null` on the tabs that name acts. */
export function chartRead2(q: Question2): readonly ['breakdown' | 'series' | 'grid', LegalAnalyticsArgs] | null {
  if (!isDataTab(q.vedere)) return null
  const base = filterArgs2(q)
  const lens = lensOf(q)
  if (q.forma === 'timp') return ['series', { ...base, lens }]
  if (q.forma === 'grila') return ['grid', { ...base, lens, by: crossLens(crossOf(q)) }]
  return ['breakdown', { ...base, lens, ...(lens === 'issuer' && { limit: 50 }) }]
}

// ─────────────────────────────────────────────────────────── drill-down ──

/**
 * A row's click: the row becomes a filter and, where the tab has a finer level, the tab opens on it (a group's
 * kinds, a family's issuers). The same row again drops the filter.
 */
export function pick(q: Question2, key: string): Question2 {
  if (q.vedere === 'felul') {
    if (q.felul === key) return { ...q, felul: null }
    // a group opens on its kinds; a kind, the uncertain and the unplaced are the last level
    const group = !q.fin && key !== 'uncertain' && key !== 'unplaced'
    return { ...q, felul: key, fin: group ? true : q.fin }
  }
  if (q.vedere === 'emitent') {
    if (q.familii) return q.familie === key ? { ...q, familie: null } : { ...q, familie: key, emitent: null, familii: false }
    if (key === '') return q
    return q.emitent === key ? { ...q, emitent: null } : { ...q, emitent: key }
  }
  if (q.vedere === 'tip') return { ...q, tip: q.tip.length === 1 && q.tip[0] === key ? [] : [key] }
  if (q.vedere === 'dinamica') return { ...q, dinamica: q.dinamica === Number(key) ? null : Number(key) }
  return q
}

/** The row the tab marks as chosen. */
export function pickedKey(q: Question2): string | null {
  if (q.vedere === 'felul') return q.felul
  if (q.vedere === 'emitent') return q.familii ? q.familie : q.emitent
  if (q.vedere === 'tip') return q.tip.length === 1 ? (q.tip[0] ?? null) : null
  if (q.vedere === 'dinamica') return q.dinamica === null ? null : String(q.dinamica)
  return null
}

// ──────────────────────────────────────────────────────────── the words ──

/** A type as the headline's subject: „Legile", „Ordonanțele de urgență". A type without a name here says its key. */
const TYPE_SUBJECT: Readonly<Record<string, string>> = {
  lege: 'Legile',
  'ordonanta-urgenta': 'Ordonanțele de urgență',
  ordonanta: 'Ordonanțele',
  hotarare: 'Hotărârile',
  ordin: 'Ordinele',
  decizie: 'Deciziile',
  decret: 'Decretele',
  'decret-lege': 'Decretele-lege',
  rectificare: 'Rectificările',
  circulara: 'Circularele',
  norma: 'Normele',
  regulament: 'Regulamentele',
  instructiuni: 'Instrucțiunile',
  protocol: 'Protocoalele',
  sentinta: 'Sentințele',
  metodologie: 'Metodologiile',
  procedura: 'Procedurile',
  cod: 'Codurile',
  unknown: 'Actele cu tip nerecunoscut',
}

const listOf = (parts: readonly string[]): string =>
  parts.length <= 1 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} și ${parts[parts.length - 1] ?? ''}`

export type PhraseField = 'tip' | 'populatie' | 'felul' | 'an' | 'familie' | 'emitent' | 'dinamica'

export type Phrase = {
  readonly field: PhraseField
  /** What stands before the phrase in the sentence: a space or a comma. */
  readonly before: string
  readonly text: string
}

/** The headline's phrases, one per filter, in the order they are read. The first is the subject when a type is chosen. */
export function phrasesOf(q: Question2): readonly Phrase[] {
  const out: Phrase[] = []
  if (q.tip.length > 0) {
    const first = q.tip.map((key, j) => {
      const name = TYPE_SUBJECT[key] ?? `Actele de tip ${TYPE_LABEL[key] ?? key}`
      return j === 0 ? name : name.charAt(0).toLowerCase() + name.slice(1)
    })
    out.push({ field: 'tip', before: '', text: listOf(first) })
  }
  if (q.felul !== null) {
    const text =
      q.felul === 'rule-making'
        ? 'care stabilesc reguli'
        : q.felul === 'uncertain'
          ? 'cu încadrare nesigură'
          : q.felul === 'unplaced'
            ? 'neîncadrate'
            : `de felul „${GROUP_LABEL[q.felul] ?? KIND_LABEL[q.felul] ?? q.felul}”`
    out.push({ field: 'felul', before: ' ', text })
  }
  if (q.an) out.push({ field: 'an', before: ' ', text: q.an.from === q.an.to ? `din ${String(q.an.from)}` : `din ${String(q.an.from)}–${String(q.an.to)}` })
  if (q.familie !== null) out.push({ field: 'familie', before: ', ', text: q.familie === 'fara_emitent' ? 'fără emitent' : `de la ${FAMILY_LABEL[q.familie] ?? q.familie}` })
  if (q.emitent !== null) out.push({ field: 'emitent', before: ', ', text: `de la ${q.emitent}` })
  if (q.dinamica !== null) out.push({ field: 'dinamica', before: ', ', text: `cu ${VERSIONS_LABEL[q.dinamica] ?? ''}` })
  if (q.populatie === 'stoc') out.push({ field: 'populatie', before: ', ', text: 'din legislația așa cum este' })
  // the first phrase after the subject follows it directly: „Actele de la Guvern", not „Actele, de la Guvern"
  const firstAfterSubject = q.tip.length > 0 ? 1 : 0
  return out.map((phrase, j) => (j === firstAfterSubject && phrase.before === ', ' ? { ...phrase, before: ' ' } : phrase))
}

/** The question without one of its filters. */
export function withoutPhrase(q: Question2, field: PhraseField): Question2 {
  switch (field) {
    case 'tip':
      return { ...q, tip: [] }
    case 'populatie':
      return { ...q, populatie: 'flux' }
    case 'felul':
      return { ...q, felul: null }
    case 'an':
      return { ...q, an: null }
    case 'familie':
      return { ...q, familie: null }
    case 'emitent':
      return { ...q, emitent: null }
    case 'dinamica':
      return { ...q, dinamica: null }
  }
}

/** The subject when no type is chosen. */
export function subjectOf(q: Question2): string {
  if (q.tip.length > 0) return ''
  // „publicate" is the whole flow's name; a filter's phrase follows „Actele" directly
  return phrasesOf(q).length === 0 ? 'Actele publicate' : 'Actele'
}

/** How the tab reads the selection: the headline's last words. */
export function axisWords(q: Question2): string {
  // in time the answer is the years; crossed, the tab's rows and the second lens
  if (isDataTab(q.vedere) && q.forma === 'timp') return ', pe ani'
  if (isDataTab(q.vedere) && q.forma === 'grila') return `${rowWords(q.vedere)} și ${CROSS_WORDS[crossOf(q)]}`
  return rowWords(q.vedere, q)
}

const CROSS_WORDS: Readonly<Record<DataTab, string>> = { felul: 'ce fac', emitent: 'emitenți', tip: 'tipuri', dinamica: 'versiuni' }

function rowWords(tab: Tab, q?: Question2): string {
  if (tab === 'felul') return ', după ce fac'
  if (tab === 'emitent') return ', pe emitenți'
  if (tab === 'tip') return ', pe tipuri'
  if (tab === 'dinamica') return ', după versiuni'
  if (tab === 'legaturi') return ': cum se leagă'
  // the acts tab names its order: „Legile, cele mai citate"
  if (q?.ordine === 'modificari') return ', cele mai modificate'
  if (q?.ordine === 'decizii') return ', cele mai numite în decizii'
  if (q?.ordine === 'versiuni') return ', cu cele mai multe versiuni'
  if (q?.ordine === 'citari') return ', cele mai citate'
  return ', cele mai noi'
}

/** The whole headline in plain words: the page's title, the pinned bar's text, the headline's size. */
export function sentenceOf(q: Question2): string {
  return `${subjectOf(q)}${phrasesOf(q)
    .map((phrase) => `${phrase.before}${phrase.text}`)
    .join('')}${axisWords(q)}`
}

export function filterCount(q: Question2): number {
  return phrasesOf(q).length
}

// ─────────────────────────────────────────────────────── ready questions ──

export type ReadyQuestion = { readonly group: string; readonly text: string; readonly to: Question2 }

const ask = (patch: Partial<Question2>): Question2 => ({ ...DEFAULT_QUESTION2, ...patch })

/** Questions a reader asks first. Each is the page's own question, asked afresh: it only sets the address. */
export const READY_QUESTIONS: readonly ReadyQuestion[] = [
  { group: 'Cât', text: 'Câte acte se publică pe an?', to: ask({ forma: 'timp' }) },
  { group: 'Cât', text: 'Câte legi se adoptă pe an?', to: ask({ tip: ['lege'], forma: 'timp' }) },
  { group: 'Cât', text: 'Câte ordonanțe de urgență se dau pe an?', to: ask({ tip: ['ordonanta-urgenta'], forma: 'timp' }) },
  { group: 'Cine', text: 'Cine emite cele mai multe acte?', to: ask({ vedere: 'emitent', familii: true }) },
  { group: 'Cine', text: 'Ce fel de acte dau ministerele?', to: ask({ familie: 'ministere' }) },
  { group: 'Cine', text: 'Care ministere dau cele mai multe ordine?', to: ask({ tip: ['ordin'], familie: 'ministere', vedere: 'emitent' }) },
  { group: 'Ce se schimbă', text: 'Care acte sunt modificate cel mai des?', to: ask({ vedere: 'acte', ordine: 'modificari' }) },
  { group: 'Ce se schimbă', text: 'Care legi sunt cele mai citate?', to: ask({ tip: ['lege'], vedere: 'acte', ordine: 'citari' }) },
  { group: 'Ce se schimbă', text: 'Ce acte apar cel mai des în deciziile instanțelor?', to: ask({ vedere: 'acte', ordine: 'decizii' }) },
  { group: 'Ce se schimbă', text: 'Cine modifică ce?', to: ask({ vedere: 'legaturi' }) },
]

// ─────────────────────────────────────────────────────────── the years ──

/** The first year the band draws unless the reader asks for every year: few acts are older. */
export const BAND_FIRST_YEAR = 1990

export type YearBar = { readonly year: number; readonly acts: number }

/** One bar a calendar year from `from` to `to`, a year the layer left out as zero. */
export function yearBars(years: readonly { readonly year: number; readonly acts: readonly number[] }[], from: number, to: number): YearBar[] {
  const byYear = new Map(years.map((row) => [row.year, row.acts.reduce((sum, n) => sum + n, 0)]))
  const out: YearBar[] = []
  for (let year = from; year <= to; year += 1) out.push({ year, acts: byYear.get(year) ?? 0 })
  return out
}

/** The acts of the years served outside `from`–`to`: counted in words, never dropped in silence. */
export function actsOutside(years: readonly { readonly year: number; readonly acts: readonly number[] }[], from: number, to: number): number {
  return years.filter((row) => row.year < from || row.year > to).reduce((sum, row) => sum + row.acts.reduce((a, b) => a + b, 0), 0)
}

/** The year with the most acts among the bars; the later one of two equal years. */
export function fullestYear(bars: readonly YearBar[]): YearBar | null {
  let best: YearBar | null = null
  for (const bar of bars) if (bar.acts > 0 && (best === null || bar.acts >= best.acts)) best = bar
  return best
}

/** The period menu's ready periods, from the layer's last year. */
export function periodPresets(lastYear: number): readonly { readonly label: string; readonly an: Question2['an'] }[] {
  return [
    { label: 'Toți anii', an: null },
    { label: 'Ultimii 5 ani', an: { from: lastYear - 4, to: lastYear } },
    { label: 'Ultimii 10 ani', an: { from: lastYear - 9, to: lastYear } },
    { label: `Din ${String(BAND_FIRST_YEAR)}`, an: { from: BAND_FIRST_YEAR, to: lastYear } },
  ]
}

/** The period in the menu's trigger. */
export function periodText(an: Question2['an']): string {
  if (an === null) return 'toți anii'
  return an.from === an.to ? String(an.from) : `${String(an.from)}–${String(an.to)}`
}

// ──────────────────────────────────────────────────────────────── CSV ──

/** A cell, guarded against spreadsheet formulas. */
function cell(value: string | number): string {
  if (typeof value === 'number') return String(value)
  const safe = /^[=+\-@\t\r]/u.test(value) ? `'${value}` : value
  return /[",\n\r]/u.test(safe) ? `"${safe.replace(/"/gu, '""')}"` : safe
}

/** The aggregate table as a file: the layer's own counts, the share left to the reader. */
export function csvOf(header: readonly string[], rows: readonly (readonly (string | number)[])[]): string {
  return [header.map(cell).join(','), ...rows.map((row) => row.map(cell).join(','))].join('\r\n')
}
