/**
 * A company's name as a heading shows it. Its own module, without the profile
 * model's imports, so a route's head can name a company without bringing the
 * private-company schemas into the start-up graph (docs/route-contracts.md).
 */

/** The registry's cedilla letters as the comma-below ones Romanian is written in („Bucureşti" → „București"). */
export function commaBelow(text: string): string {
  return text.replace(/ş/gu, 'ș').replace(/Ş/gu, 'Ș').replace(/ţ/gu, 'ț').replace(/Ţ/gu, 'Ț')
}

/** Romanian function words, lower case inside a name („Compania Națională de Căi Ferate"). */
const FUNCTION_WORDS = new Set(['de', 'din', 'si', 'și', 'a', 'al', 'ale', 'la', 'pe', 'pentru', 'cu', 'in', 'în', 'cel', 'lui', 'sub'])
/** Words of three letters or fewer that are hardly ever a short form: „Compania de Apa", „Cai Ferate", „Vișeu de Jos". */
const SHORT_WORDS = new Set(['apa', 'apă', 'ape', 'cai', 'căi', 'bai', 'băi', 'gaz', 'sat', 'nou', 'noi', 'jos', 'sus'])
/** The words a name may begin with; any other short one that stands first may be somebody's initials. */
const OPENING_WORDS = new Set([...FUNCTION_WORDS, 'apa', 'apă'])
const LEGAL_FORMS = new Set(['sa', 'srl', 'ra', 'snc', 'scs', 'sca', 'pfa'])
const lettersOf = (word: string) => word.replace(/[^\p{L}]/gu, '').toLocaleLowerCase('ro-RO')

/**
 * The registry writes names in capitals; a heading in capitals shouts. Words
 * become capitalised, with three generic exceptions that hold for any name:
 * a word of three letters or fewer stays in capitals (legal forms, initials
 * and acronyms: SA, SRL, ABC), a word with a digit, a dot or an ampersand
 * stays as written (S.R.L., 2016), and a function word goes lower case. A few
 * short words are written as words (`SHORT_WORDS`); one that stands first only
 * where a name follows it: „La Sala Parc", „Apa Prod SA", but „APA SRL". The
 * exact legal name stays in the registry facts.
 */
export function displayCompanyName(legalName: string): string {
  return commaBelow(legalName)
    .split(/(\s+|-)/u)
    .map((word, index, words) => {
      if (word === '' || /^\s+$|^-$/u.test(word)) return word
      const lower = word.toLocaleLowerCase('ro-RO')
      if (index > 0 && FUNCTION_WORDS.has(lower)) return lower
      if (/[\d.&]/u.test(word)) return word
      const letters = lettersOf(word)
      const next = words[index + 2]
      const isWord = index > 0 ? SHORT_WORDS.has(letters) : OPENING_WORDS.has(letters) && next !== undefined && !LEGAL_FORMS.has(lettersOf(next))
      if (letters.length <= 3 && !isWord) return word
      return lower.replace(/\p{L}/u, (first) => first.toLocaleUpperCase('ro-RO'))
    })
    .join('')
}
