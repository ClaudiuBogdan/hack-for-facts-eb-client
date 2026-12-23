import { formatEntityDisplayName } from '@/features/entities/lib/entity-display-name'

/**
 * Served names as a reader writes them (owner, 1 December 2026): the API spells candidates, lists and places in
 * capitals („CĂLIN GEORGESCU", „MUNICIPIUL CLUJ-NAPOCA"); the pages write „Călin Georgescu", „Municipiul
 * Cluj-Napoca", as the place page does. Display only, diacritics as served. Names are Romanian in both interfaces.
 * A name with any lower-case letter is already written for readers (the INS outlines' „Poienile de sub Munte") and
 * is left as it is.
 */
const TAG = 'ro-RO'
const isAllCapitals = (value: string): boolean => value === value.toLocaleUpperCase(TAG)

/** Reader casing, plus what the shared formatter leaves: initials joined by dots, „sub" inside a name. */
const readerCase = (value: string): string =>
  formatEntityDisplayName(value, 'ro')
    // „I.c.brătianu" → „I.C.Brătianu": each initial, then the word after them.
    .replace(/(^|[\s-])((?:\p{L}\.)+)(\p{L}*)/gu, (_, lead: string, initials: string, rest: string) => `${lead}${initials.toLocaleUpperCase(TAG)}${rest.charAt(0).toLocaleUpperCase(TAG)}${rest.slice(1)}`)
    // „Poienile de Sub Munte" → „Poienile de sub Munte".
    .replace(/(?<=\s)Sub(?=\s)/gu, 'sub')

export const placeName = (name: string): string => (isAllCapitals(name) ? readerCase(name) : name)

/** The party acronyms a ballot name keeps in capitals, also joined by a hyphen or a plus („PNL-PD", „PSD+PNL"). */
export const PARTY_ACRONYMS: ReadonlySet<string> = new Set([
  'psd', 'pnl', 'pd', 'pdl', 'udmr', 'rmdsz', 'usl', 'unpr', 'pc', 'prm', 'pntcd', 'pnțcd', 'cd', 'pur', 'ppdd', 'alde', 'pmp', 'usr', 'aur', 'per', 'psm',
  'pdsr', 'cdr', 'fsn', 'fdsn', 'punr', 'pdar', 'apr', 'usd', 'acl', 'acd', 'ard', 'pro', 'ari',
])

/**
 * Written in capitals in a list's name („Alianța USR PLUS", „PSD-PUSL"), and only written so: the acronyms above also
 * decide which local lists count as one party in the mayoralties, so a word added there would change those counts.
 */
const DISPLAY_CAPITALS: ReadonlySet<string> = new Set(['plus', 'pusl', 'sens'])
const isCapitals = (word: string) => PARTY_ACRONYMS.has(word) || DISPLAY_CAPITALS.has(word)

/**
 * A candidate's or a list's ballot name, with the party acronyms in capitals: the known ones, and any word a plus
 * joins („USR + ARI", a local alliance's parties). Never used for places („Aur").
 */
export const ballotName = (label: string): string =>
  isAllCapitals(label)
    ? readerCase(label)
        .replace(/\p{L}+/gu, (word) => (isCapitals(word.toLocaleLowerCase(TAG)) ? word.toLocaleUpperCase(TAG) : word))
        .replace(/\p{L}+(?=\s*\+)|(?<=\+\s*)\p{L}+/gu, (word) => word.toLocaleUpperCase(TAG))
    : label
