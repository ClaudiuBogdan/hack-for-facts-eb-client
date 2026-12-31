import { keepLanguage } from '@/lib/keep-language'

/** A link's own search keys with the reader's language taken along; a link without keys takes `keepLanguage` itself. */
export const inReadersLanguage = <T extends object>(search: T) => ((previous: Readonly<Record<string, unknown>>): T => ({ ...search, ...keepLanguage(previous) })) as never
