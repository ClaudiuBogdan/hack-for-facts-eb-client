/**
 * Client mirror of the server's conservative citation grammar
 * (`hack-for-facts-eb-server/src/modules/legal/core/citation.ts`): a
 * `<type-word> … <number>/<year>` shape such as "Legea 53/2003", "legea nr.
 * 53/2003", "OUG 57 / 2019", "hg 1/2016".
 *
 * The server's parser decides which act a query resolves to. This copy decides whether the page takes a query for one
 * citation; what the finder then waits for, draws first and may say of a number we do not hold rests on it
 * (`finderResolverAnswer`, `numberNotHeld`), and so do the empty-state message and the mock lane's act. Where the two
 * grammars drift apart, these can be wrong.
 */

/** Common Romanian act-type words/abbreviations — the server's alias table. */
const TYPE_ALIASES: Record<string, string> = {
  lege: 'lege',
  legea: 'lege',
  l: 'lege',
  oug: 'oug',
  og: 'og',
  ordonanta: 'og',
  hotarare: 'hotarare',
  hotararea: 'hotarare',
  hg: 'hotarare',
  h: 'hotarare',
  ordin: 'ordin',
  ordinul: 'ordin',
  o: 'ordin',
  decizie: 'decizie',
  decizia: 'decizie',
  decret: 'decret',
  decretul: 'decret',
  decretlege: 'decret-lege',
}

/** Kinds that people write out in full, each as its one type word: read by its first word, „Ordonanța de urgență nr. 4/2026" was OG 4/2026. */
const WRITTEN_OUT: readonly (readonly [RegExp, string])[] = [
  [/^ordonanta de urgenta(?: a guvernului(?: romaniei)?)?(?= )/u, 'oug'],
  [/^ordonanta guvernului(?: romaniei)?(?= )/u, 'og'],
  [/^hotararea? (?:de guvern|guvernului(?: romaniei)?)(?= )/u, 'hg'],
  [/^decret(?:ul)?[ -]lege(?= )/u, 'decretlege'],
]

const fold = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/[̀-ͯ]/gu, '')
    .toLowerCase()

const DIN_YEAR = /(\d) din (?:\d{1,2} (?:ianuarie|februarie|martie|aprilie|mai|iunie|iulie|august|septembrie|octombrie|noiembrie|decembrie) )?(\d{4})\b/u

/**
 * „nr. 3.993/2020": the Gazette's dot in a number, which no stored number has. Not the end of a longer number: the
 * server says it with a look-behind, which Safari before 16.4 cannot read; here what stands before is taken along.
 */
const THOUSANDS = /(^|[^\d.]|(?:^|\D)\.)(\d{1,2})\.(\d{3})(?= ?\/)/u

/** „227 din 2015" and „227 din 8 septembrie 2015" written „227/2015", as the server does: the date's year is the act's. */
const yearAfterSlash = (text: string): string => text.replace(DIN_YEAR, '$1/$2')

export type LegalCitationShape = {
  readonly actType: string
  readonly actNumber: string
  readonly actYear: number
}

/**
 * Parse a numbered-citation shape, or null when the text is not one (a name
 * like "codul muncii" or a phrase like "concediu de odihnă" both fall to
 * null — the server routes those to alias/lexical retrieval).
 */
export function parseLegalCitationShape(
  raw: string,
): LegalCitationShape | null {
  const text = normalizeCitation(raw)
  // Not the end of a longer number: „1234567/2020" is no 34567/2020, nor „1. 234/2020" a 234/2020. Before the number
  // stands the type word, or what is no digit and up to three dots or spaces, or four of these (`THOUSANDS`).
  const match = /^([a-z]+)\b(?:[. ]{0,3}|.*?(?:[^\d. ][. ]{0,3}|[. ]{4}))(\d{1,5})\s*\/\s*(\d{4})\b/u.exec(text)
  if (match === null) return null
  const [, typeWord, num, year] = match
  const actType = TYPE_ALIASES[typeWord ?? '']
  if (actType === undefined || num === undefined || year === undefined)
    return null
  const actYear = Number(year)
  if (actYear < 1850 || actYear > 2100) return null
  return { actType, actNumber: num, actYear }
}

/**
 * The server's spelling of a query before either grammar reads it (`normalize` in the server's
 * `core/citation.ts`): folded, a dotted type abbreviation („O.U.G.", „H.G.") joined into its word, „nr." dropped, the year after „din" written
 * after a slash, the dot of a thousand dropped, a kind written out in full as its one word.
 */
function normalizeCitation(raw: string): string {
  const text = fold(raw).trim()
  const dotted = /^(?:[a-z] ?\. ?)+/u.exec(text)?.[0]
  const joined = dotted?.replace(/[ .]/gu, '')
  const head = dotted !== undefined && joined !== undefined && TYPE_ALIASES[joined] !== undefined ? `${joined} ${text.slice(dotted.length)}` : text
  const spaced = yearAfterSlash(head.replace(/\bnr *\.?/gu, ' ').replace(/\s+/gu, ' ').trim()).replace(THOUSANDS, '$1$2$3')
  return WRITTEN_OUT.reduce((words, [kind, word]) => words.replace(kind, word), spaced)
}

/**
 * The query IS one citation: a type word, an optional „nr.", the number and the year, and nothing else. A port of
 * the server's `parseExactCitation` (`hack-for-facts-eb-server/src/modules/legal/core/citation.ts`), the grammar
 * the server answers a citation with. „Legea de modificare a Legii 53/2003", a second citation or an issuer beside the
 * Government („ordinul ministrului finanțelor nr. 1/2020") are not one citation: the finder's numbered card is drawn only for a query this reads (review astra-client-12).
 */
export function parseExactCitation(raw: string): LegalCitationShape | null {
  // The English „Law 143/2012" is the same key, and only as the whole query.
  const text = normalizeCitation(raw).replace(/ ?[,;.:?!]+$/u, '').replace(/^law (?:no\.? )?(?=\d)/u, 'legea ')
  const match = /^([a-z]+) ?(\d{1,5}) ?\/ ?(\d{4})$/u.exec(text)
  if (match === null) return null
  const [, typeWord, num, year] = match
  const actType = TYPE_ALIASES[typeWord ?? '']
  if (actType === undefined || num === undefined || year === undefined) return null
  const actYear = Number(year)
  if (actYear < 1850 || actYear > 2100) return null
  return { actType, actNumber: num, actYear }
}

/**
 * Whether a resolver's act label („Legea nr. 53/2003", „OUG nr. 57/2019", „Hotărârea nr. 1/2016") carries the
 * citation's number and year, each read whole („123456/2020" is not „23456/2020"): the finder's „Actul cu acest
 * număr" card and its „same number" sentence are drawn only then. The type word is not compared: the resolver writes
 * „OUG" or „Hotărârea" where the reader may have typed „ordonanța" or „HG".
 */
export function labelCarriesCitation(label: string, citation: LegalCitationShape): boolean {
  const match = /(?:^|\D)(\d{1,5})\s*\/\s*(\d{4})(?!\d)/u.exec(label)
  return match !== null && Number(match[1]) === Number(citation.actNumber) && Number(match[2]) === citation.actYear
}

/**
 * The resolver's part of the finder's answer, one rule for the page and its WebMCP reader: its acts count only for a
 * current answer that no filter narrows (`named`); one act is `only`; it is the numbered answer (`lead`) only for a
 * query that IS one citation and only when its label carries that number and year.
 */
export function finderResolverAnswer<Hit extends { readonly label: string }>(input: {
  readonly q: string
  readonly hits: readonly Hit[]
  readonly narrowed: boolean
  readonly stale: boolean
}): { readonly named: readonly Hit[]; readonly only: Hit | null; readonly lead: Hit | null } {
  const named = !input.stale && !input.narrowed ? input.hits : []
  const only = named.length === 1 ? (named[0] ?? null) : null
  const citation = parseExactCitation(input.q)
  const lead = only !== null && citation !== null && labelCarriesCitation(only.label, citation) ? only : null
  return { named, only, lead }
}

/**
 * The query is one citation and no act here carries it (owner, 23 December 2026): the resolver answered, with nothing,
 * and no act the search found is of that type, number and year. Said as missing from our data, never as a law that does
 * not exist: 1 in 13 law numbers since 1990 has no act here (LEG-7TA6). Not said under a filter, which the resolver does
 * not know, nor while either answer is missing or belongs to another question.
 */
export function numberNotHeld(input: {
  readonly q: string
  /** The resolver's acts, or null while it has not answered this question (or failed). */
  readonly hits: readonly unknown[] | null
  readonly acts: readonly { readonly act: { readonly actType: string; readonly actNumber?: string | null; readonly actYear?: number | null; readonly displayCitation: string } }[]
  readonly unhydratedHits: number
  readonly narrowed: boolean
  readonly stale: boolean
}): boolean {
  const citation = parseExactCitation(input.q)
  if (citation === null || input.narrowed || input.stale || input.hits === null || input.hits.length > 0 || input.unhydratedHits > 0) return false
  // By its own number and year too: a law can be shown by its name alone („CODUL FISCAL din 22 decembrie 2003").
  const isAsked = (act: (typeof input.acts)[number]['act']) =>
    (/^\d+$/u.test(act.actNumber ?? '') && Number(act.actNumber) === Number(citation.actNumber) && act.actYear === citation.actYear) || labelCarriesCitation(act.displayCitation, citation)
  return !input.acts.some(({ act }) => act.actType === citation.actType && isAsked(act))
}
