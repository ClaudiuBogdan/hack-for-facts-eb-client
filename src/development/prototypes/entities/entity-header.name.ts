import { formatEntityDisplayName } from '@/features/entities/lib/entity-display-name'
import type { ChallengeLocale } from '@/features/challenges/types'

// The lists of `authorityName` (national-budget/home/lib/home-format.ts). Promoting this to a shared helper is a
// shared-file change: a note to root first (docs/design/entities/features/entity-header.md).
const SMALL_WORDS = new Set(['si', 'și', 'de', 'a', 'al', 'ale', 'pentru', 'din', 'cu', 'la', 'in', 'în', 'privind', 'pe'])
const ACRONYMS = new Set(['sri', 'sie', 'sts', 'spp', 'anaf', 'anpc', 'cnsas', 'anrp', 'aaas', 'ancom', 'rnp'])

/**
 * The entity's name for the heading: the page's word case (`formatEntityDisplayName`), with Romanian small words
 * lower case after the first word and acronyms in capitals. The names are Romanian whatever the interface language,
 * so the rule is the same in English. Diacritics are never added.
 */
export function entityHeadingName(name: string, locale: ChallengeLocale | undefined): string {
  return formatEntityDisplayName(name, locale)
    .split(/(\s+|-)/u)
    .map((word, index) => {
      const lower = word.toLocaleLowerCase('ro-RO')
      if (ACRONYMS.has(lower)) return word.toLocaleUpperCase('ro-RO')
      if (index > 0 && SMALL_WORDS.has(lower)) return lower
      return word
    })
    .join('')
}
