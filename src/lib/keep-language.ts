/**
 * A link's search that takes the reader's language along and nothing else of the address: the language is in the address
 * (`lang=en`), so a link without it leads an English reader, and a crawler of the English page, to the Romanian one.
 */
export const keepLanguage = (previous: Readonly<Record<string, unknown>>): { readonly lang?: string } =>
  typeof previous['lang'] === 'string' ? { lang: previous['lang'] } : {}
