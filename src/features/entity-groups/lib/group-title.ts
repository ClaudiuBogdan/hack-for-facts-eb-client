import { plural, t } from '@lingui/core/macro'

/** „Grup de 7 instituții publice", „Grup de 25 de instituții publice"; no count for none: the route head's words. */
export const automaticTitle = (count: number): string =>
  count === 0 ? t`Grup de instituții publice` : plural(count, { one: 'Grup de # instituție publică', few: 'Grup de # instituții publice', other: 'Grup de # de instituții publice' })
