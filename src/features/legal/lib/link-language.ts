import { keepLanguage } from '@/lib/keep-language'

/**
 * What a link to another text of the same act takes along: the language, and the day its changes are asked from (`?de=`),
 * which is the act's and not the text's.
 */
export const keepActView = (previous: Readonly<Record<string, unknown>>): { readonly lang?: string; readonly de?: string } => ({
  ...keepLanguage(previous),
  ...(typeof previous['de'] === 'string' && { de: previous['de'] }),
})

/** The address as it is, without the day: the act's page with nothing asked. */
export const leaveDay = (previous: Readonly<Record<string, unknown>>): Readonly<Record<string, unknown>> => ({ ...previous, de: undefined })

/** Such a link's own search keys with those taken along. */
export const inActView = <T extends object>(search: T) => ((previous: Readonly<Record<string, unknown>>): T => ({ ...search, ...keepActView(previous) })) as never

/** A link's own search keys with the reader's language taken along; a link without keys takes `keepLanguage` itself. */
export const inReadersLanguage = <T extends object>(search: T) => ((previous: Readonly<Record<string, unknown>>): T => ({ ...search, ...keepLanguage(previous) })) as never
