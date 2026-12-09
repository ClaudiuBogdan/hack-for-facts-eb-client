import { t } from '@lingui/core/macro'
import { familyLabel, groupLabel, kindLabel, typeLabel } from './analytics-labels'
import { crossOf, isDataLens, type DataLens, type Lens, type Question } from './analytics-question'

/**
 * The analysis page's headline: the selection in a few words, each filter a phrase („Legile din 2015–2024, de la
 * Parlament, pe emitenți"). Every word is asked of the catalogue when the headline is built, never kept at module
 * level, so it follows the reader's language. The value labels are the layer's (`analytics-labels.ts`).
 */

/** A type as the headline's subject: „Legile", „Ordonanțele de urgență". A type without a name here says its key. */
function typeSubject(key: string): string {
  switch (key) {
    case 'lege':
      return t`Legile`
    case 'ordonanta-urgenta':
      return t`Ordonanțele de urgență`
    case 'ordonanta':
      return t`Ordonanțele`
    case 'hotarare':
      return t`Hotărârile`
    case 'ordin':
      return t`Ordinele`
    case 'decizie':
      return t`Deciziile`
    case 'decret':
      return t`Decretele`
    case 'decret-lege':
      return t`Decretele-lege`
    case 'rectificare':
      return t`Rectificările`
    case 'circulara':
      return t`Circularele`
    case 'norma':
      return t`Normele`
    case 'regulament':
      return t`Regulamentele`
    case 'instructiuni':
      return t`Instrucțiunile`
    case 'protocol':
      return t`Protocoalele`
    case 'sentinta':
      return t`Sentințele`
    case 'metodologie':
      return t`Metodologiile`
    case 'procedura':
      return t`Procedurile`
    case 'cod':
      return t`Codurile`
    case 'unknown':
      return t`Actele cu tip nerecunoscut`
    default: {
      const type = typeLabel(key) ?? key
      return t`Actele de tip ${type}`
    }
  }
}

/** „A, B și C". */
function listOf(parts: readonly string[]): string {
  if (parts.length <= 1) return parts[0] ?? ''
  const first = parts.slice(0, -1).join(', ')
  const last = parts[parts.length - 1] ?? ''
  return t`${first} și ${last}`
}

export type PhraseField = 'tip' | 'populatie' | 'felul' | 'an' | 'familie' | 'emitent' | 'dinamica'

export type Phrase = {
  readonly field: PhraseField
  /** What stands before the phrase in the sentence: nothing, a space or a comma. */
  readonly before: string
  readonly text: string
}

function felulPhrase(felul: string): string {
  if (felul === 'rule-making') return t`care stabilesc reguli`
  if (felul === 'uncertain') return t`cu încadrare nesigură`
  // the headline's phrase, not the row label of the same words: its own message, so a language can say it as a phrase
  if (felul === 'unplaced') return t({ message: 'neîncadrate', context: 'headline' })
  const name = groupLabel(felul) ?? kindLabel(felul) ?? felul
  return t`de felul „${name}”`
}

/** A versions band as a whole phrase: „fără versiuni listate", „cu 10 sau mai multe versiuni listate". */
function versionsPhrase(band: number): string {
  switch (band) {
    case 0:
      return t`fără versiuni listate`
    case 1:
      return t`cu 1–2 versiuni listate`
    case 2:
      return t`cu 3–9 versiuni listate`
    case 3:
      return t`cu 10 sau mai multe versiuni listate`
    default:
      // the address reads bands 0–3 only
      return String(band)
  }
}

function periodPhrase(an: { readonly from: number; readonly to: number }): string {
  const from = String(an.from)
  const to = String(an.to)
  return an.from === an.to ? t`din ${from}` : t`din ${from}–${to}`
}

/** The headline's phrases, one per filter, in the order they are read. The first is the subject when a type is chosen. */
export function phrasesOf(q: Question): readonly Phrase[] {
  const out: Phrase[] = []
  if (q.tip.length > 0) {
    const names = q.tip.map((key, j) => {
      const name = typeSubject(key)
      return j === 0 ? name : name.charAt(0).toLowerCase() + name.slice(1)
    })
    out.push({ field: 'tip', before: '', text: listOf(names) })
  }
  if (q.felul !== null) out.push({ field: 'felul', before: ' ', text: felulPhrase(q.felul) })
  if (q.an) out.push({ field: 'an', before: ' ', text: periodPhrase(q.an) })
  if (q.familie !== null) {
    const family = familyLabel(q.familie) ?? q.familie
    // „fără emitent" is a row label too: the headline's phrase has its own message
    out.push({ field: 'familie', before: ', ', text: q.familie === 'fara_emitent' ? t({ message: 'fără emitent', context: 'headline' }) : t`de la ${family}` })
  }
  if (q.emitent !== null) {
    const issuer = q.emitent
    out.push({ field: 'emitent', before: ', ', text: t`de la ${issuer}` })
  }
  if (q.dinamica !== null) out.push({ field: 'dinamica', before: ', ', text: versionsPhrase(q.dinamica) })
  if (q.populatie === 'stoc') out.push({ field: 'populatie', before: ', ', text: t`din legislația așa cum este` })
  // the first phrase after the subject follows it directly: „Actele de la Guvern", not „Actele, de la Guvern"
  const firstAfterSubject = q.tip.length > 0 ? 1 : 0
  return out.map((phrase, j) => (j === firstAfterSubject && phrase.before === ', ' ? { ...phrase, before: ' ' } : phrase))
}

/** The question without one of its filters: a phrase's ✕. */
export function withoutPhrase(q: Question, field: PhraseField): Question {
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

/** The subject when no type is chosen (a chosen type is the subject itself: then nothing). */
export function subjectOf(q: Question): string {
  if (q.tip.length > 0) return ''
  // „publicate" is the whole flow's name; a filter's phrase follows „Actele" directly
  return phrasesOf(q).length === 0 ? t`Actele publicate` : t`Actele`
}

/** How a tab ranks its rows, in the headline's last words. */
function rowWords(lens: Lens, q: Question): string {
  switch (lens) {
    case 'felul':
      return t`după ce fac`
    case 'emitent':
      return q.familii ? t`pe familii de emitenți` : t`pe emitenți`
    case 'tip':
      return t`pe tipuri`
    case 'dinamica':
      return t`după versiuni`
    case 'legaturi':
      return t`cum se leagă`
    case 'acte':
      // the acts tab names its order: „Legile, cele mai citate"
      return orderWords(q)
  }
}

function orderWords(q: Question): string {
  switch (q.ordine) {
    case 'modificari':
      return t`cele mai modificate`
    case 'decizii':
      return t`cele mai numite în decizii`
    case 'versiuni':
      return t`cu cele mai multe versiuni`
    case 'citari':
      return t`cele mai citate`
    case 'an':
      return t`cele mai noi`
  }
}

/** The second lens of a cross, as the headline names it. */
function crossWords(lens: DataLens): string {
  switch (lens) {
    case 'felul':
      return t`ce fac`
    case 'emitent':
      // a cross by the issuers sets their families against the rows (`crossLens`)
      return t`familii de emitenți`
    case 'tip':
      return t`tipuri`
    case 'dinamica':
      return t`versiuni`
  }
}

/** How the tab reads the selection: the headline's last words, with the punctuation before them. */
export function axisWords(q: Question): string {
  // in time the answer is the years; crossed, the tab's rows and the second lens
  if (isDataLens(q.vedere) && q.forma === 'timp') return `, ${t`pe ani`}`
  if (isDataLens(q.vedere) && q.forma === 'grila') {
    const rows = rowWords(q.vedere, q)
    const cross = crossWords(crossOf(q))
    return `, ${t`${rows} și ${cross}`}`
  }
  return `${q.vedere === 'legaturi' ? ':' : ','} ${rowWords(q.vedere, q)}`
}

/** The whole headline in plain words: the page's title, the pinned bar's text, the headline's size. */
export function sentenceOf(q: Question): string {
  return `${subjectOf(q)}${phrasesOf(q)
    .map((phrase) => `${phrase.before}${phrase.text}`)
    .join('')}${axisWords(q)}`
}
