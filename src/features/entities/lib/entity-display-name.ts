// Romanian small words stay lower case after a name's first word ("Directia Generala de Asistenta Sociala si …"), as
// `authorityName` writes them (national-budget/home/lib/home-format.ts). The names are Romanian in both interfaces.
// "şi" with a cedilla is the older spelling of "și"; "lui", "cel", "cea" as in "Valea lui Mihai", "Stefan cel Mare".
const SMALL_WORDS = new Set(['si', 'și', 'şi', 'de', 'a', 'al', 'ale', 'pentru', 'din', 'cu', 'la', 'in', 'în', 'privind', 'pe', 'lui', 'cel', 'cea'])

// Acronyms and legal forms keep their capitals: the institutions `authorityName` knows, and the companies' and
// public enterprises' legal forms (SA, SRL, RA, SC, …).
const ACRONYMS = new Set([
  'sri', 'sie', 'sts', 'spp', 'anaf', 'anpc', 'cnsas', 'anrp', 'aaas', 'ancom', 'rnp',
  'sa', 'srl', 'ra', 'sc', 'snc', 'scs', 'cn', 'sn', 'cfr', 'uat',
])

// "S.A.", "R.A.": letters with dots. Roman numerals from II to XX, listed: a pattern would also catch Romanian words
// ("ci"), and "vii" (vineyards) is left out for the same reason; a lone "I" stays a word.
const DOTTED_ACRONYM = /^(?:\p{L}\.)+\p{L}?\.?$/u
const ROMAN_NUMERALS = new Set(['ii', 'iii', 'iv', 'vi', 'viii', 'ix', 'xi', 'xii', 'xiii', 'xiv', 'xv', 'xvi', 'xvii', 'xviii', 'xix', 'xx'])

// A word: what comes before its first letter or digit (an opening quote or bracket), its core, then what trails it.
const WORD_PARTS = /^([^\p{L}\p{N}]*)([\p{L}\p{N}.]*)(.*)$/su

function writeWord(part: string, isFirstWord: boolean, tag: string): string {
  const match = WORD_PARTS.exec(part)
  if (!match) return part
  const [, lead, core, trail] = match
  if (core === '') return part
  if (ACRONYMS.has(core) || ROMAN_NUMERALS.has(core) || (core.includes('.') && DOTTED_ACRONYM.test(core))) {
    return `${lead}${core.toLocaleUpperCase(tag)}${trail}`
  }
  if (!isFirstWord && SMALL_WORDS.has(core)) return part
  return `${lead}${core.charAt(0).toLocaleUpperCase(tag)}${core.slice(1)}${trail}`
}

/**
 * An entity's or a county's name as the page shows it: the source spells names in capitals ("DIRECTIA GENERALA DE
 * ASISTENTA SOCIALA SI …"), the page as a reader writes them ("Directia Generala de Asistenta Sociala si …"):
 * each word capitalised, also after an opening quote or bracket, small words lower case after the first word,
 * acronyms and legal forms in capitals. Shared by the page's `<h1>`, its `<head>`, the markdown and the WebMCP
 * tools, so they cannot spell the name two ways. Diacritics are kept as the source has them, never added.
 */
export function formatEntityDisplayName(value: string, locale: 'ro' | 'en' | undefined): string {
  const tag = locale === 'en' ? 'en-US' : 'ro-RO'
  let seenWord = false
  return value
    // One code point per letter: a decomposed "S + comma below" would otherwise split the word at the mark.
    .normalize('NFC')
    .trim()
    .toLocaleLowerCase(tag)
    .split(/(\s+|-)/u)
    .map((part) => {
      if (part === '' || /^\s+$|^-$/u.test(part)) return part
      const written = writeWord(part, !seenWord, tag)
      if (/[\p{L}\p{N}]/u.test(part)) seenWord = true
      return written
    })
    .join('')
}
