/**
 * An entity's or a county's name as the page shows it: the source spells
 * names in capitals ("MUNICIPIUL BUCURESTI"), the page in word case
 * ("Municipiul Bucuresti"). Shared by the page's `<h1>` and its `<head>`, so
 * the title, the description and the heading cannot spell the name two ways.
 * Diacritics are kept as the source has them, never added.
 */
export function formatEntityDisplayName(value: string, locale: 'ro' | 'en' | undefined): string {
  const tag = locale === 'en' ? 'en-US' : 'ro-RO'
  return value
    .trim()
    .toLocaleLowerCase(tag)
    .replace(/(^|[\s-])(\p{L})/gu, (_match, prefix: string, character: string) => `${prefix}${character.toLocaleUpperCase(tag)}`)
}
