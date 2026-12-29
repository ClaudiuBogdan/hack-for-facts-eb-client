import { t } from '@lingui/core/macro'
import { normalizeRomanianDiacritics } from './territory'

/**
 * How the comparison names what it compares: a territory's identity, its
 * level, and its name as the page prints it.
 */

/** A territory's identity as the legend and charts see it. */
export interface ComparisonSeriesDescriptor {
  readonly code: string
  readonly label: string
  readonly color: string
  /** Deterministic from the URL token shape — present even for empty rows. */
  readonly level: 'NATIONAL' | 'NUTS3' | 'LAU'
}

/**
 * Level badges (and the absolute-values note) appear ONLY when the compared
 * levels actually mix — a same-level set would wear N identical tags
 * (user ruling C2).
 */
export function hasMixedComparisonLevels(
  series: readonly ComparisonSeriesDescriptor[],
): boolean {
  return new Set(series.map((entry) => entry.level)).size > 1
}

/** Short level tag shown beside mixed-level series (identity, not colour). */
export function comparisonLevelLabel(
  level: ComparisonSeriesDescriptor['level'],
): string {
  switch (level) {
    case 'NATIONAL':
      return t`țară`
    case 'NUTS3':
      return t`județ`
    case 'LAU':
      return t`localitate`
  }
}

/** Words a Romanian place name keeps in lower case after its first word („Baia de Arieș", „Valea lui Mihai", „Ștefan cel Mare"). */
const LOWER_CASE_WORDS = new Set(['de', 'din', 'pe', 'la', 'sub', 'lui', 'cu', 'cel'])

/** Initials keep their capitals, and the name after them its space, which INS leaves out: „C.A.ROSETTI" is „C.A. Rosetti". */
function sentenceCase(text: string): string {
  return text
    .replace(/\.(?=\p{L}{2})/gu, '. ')
    .toLocaleLowerCase('ro')
    .split(' ')
    .map((word, index) =>
      index > 0 && LOWER_CASE_WORDS.has(word)
        ? word
        : word
            .split('-')
            .map((part) => part.replace(/(?:^|\.)\p{L}/gu, (start) => start.toLocaleUpperCase('ro')))
            .join('-'),
    )
    .join(' ')
}

/**
 * A territory's name as the comparison prints it: the place itself, in
 * sentence case where INS sends capitals, with the legal form it leads with
 * („MUNICIPIUL CLUJ-NAPOCA") set apart as its kind („municipiu"), so a
 * commune and a town of one name stay two rows.
 */
export function comparisonPlaceName(raw: string): { readonly name: string; readonly kind: string | null } {
  // INS sends the cedilla letters of the old keyboard („Iaşi"); the page
  // spells the place as Romanian does („Iași").
  const trimmed = normalizeRomanianDiacritics(raw.trim().replace(/\s+/g, ' '))
  const shouting = trimmed === trimmed.toLocaleUpperCase('ro')
  const match = /^(MUNICIPIUL|ORAȘUL|ORASUL|ORAȘ|ORAS|COMUNA|JUDEȚUL|JUDETUL)\s+(.+)$/i.exec(trimmed)
  const body = match?.[2] ?? trimmed
  const name = shouting ? sentenceCase(body) : body
  switch (match?.[1]?.toUpperCase()) {
    case 'MUNICIPIUL':
      return { name, kind: t`municipiu` }
    case 'ORAȘUL':
    case 'ORASUL':
    case 'ORAȘ':
    case 'ORAS':
      return { name, kind: t`oraș` }
    case 'COMUNA':
      return { name, kind: t`comună` }
    case 'JUDEȚUL':
    case 'JUDETUL':
      return { name, kind: t`județ` }
    default:
      return { name, kind: null }
  }
}

const fold = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** The place's name in a title, with its county where the name does not already say it: many places share a name. */
export function placeNameInTitle(rawName: string, countyName: string | null | undefined): string {
  const { name } = comparisonPlaceName(rawName)
  // The county's whole name („Cluj-Napoca”, not „Albac” in Alba).
  const words = (value: string) => ` ${fold(value).replace(/[-()]/gu, ' ')} `
  return !countyName || words(name).includes(words(countyName)) ? name : `${name} (${countyName})`
}
