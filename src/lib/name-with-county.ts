/** Case, diacritics and punctuation set aside, every word whole: „Cluj-Napoca" is „ cluj napoca ". */
const words = (text: string) =>
  ` ${text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()} `

/**
 * A name for a title, both as the page writes them: „Comuna Izvoarele (Giurgiu)", and „Municipiul Cluj-Napoca" as it is.
 * By whole words: „Cluj" is in „Cluj-Napoca", „Alba" is not in „Albac". Many places share a name.
 */
export function nameWithCounty(name: string, countyName: string | null | undefined): string {
  const county = countyName?.trim()
  return county && !words(name).includes(words(county)) ? `${name} (${county})` : name
}

/** The county an institution's title names: none for Bucharest, the seat of the national ones. A namesake elsewhere has its county, so they are still told apart. */
export function countyOutsideBucharest(countyName: string | null | undefined): string | null {
  return countyName && !words(countyName).includes(' bucuresti ') ? countyName : null
}
