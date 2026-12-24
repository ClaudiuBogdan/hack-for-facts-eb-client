import type { QueryClient } from '@tanstack/react-query'
import type { ClassificationEntry, ClassificationHierarchy, ClassificationType } from '@/types/classification-explorer'

/**
 * What the server's render of a classification page read, kept in the query cache for the browser: the first render
 * there draws the same page, before the lists have loaded. Eager: the route files import it.
 */

/** One code's page: its place among the codes. The page's text travels under `classificationDescriptionKey`. */
export type ServedClassificationCode = ClassificationHierarchy

/** A list page: the chapters. */
export type ServedClassificationChapters = readonly ClassificationEntry[]

export const servedClassificationCodeKey = (type: ClassificationType, code: string) => ['classification-served', type, code] as const
export const servedClassificationChaptersKey = (type: ClassificationType) => ['classification-served', type] as const
export const classificationDescriptionKey = (locale: 'en' | 'ro', type: ClassificationType, code: string) => ['classification-description', locale, type, code] as const

export function keepServedClassificationCode({
  queryClient,
  type,
  locale,
  page: { hierarchy, description },
}: {
  readonly queryClient: QueryClient
  readonly type: ClassificationType
  readonly locale: 'en' | 'ro'
  readonly page: { readonly hierarchy: ServedClassificationCode; readonly description: string | null | undefined }
}): void {
  const { code } = hierarchy.node
  queryClient.setQueryData(servedClassificationCodeKey(type, code), hierarchy)
  // The text under the key its own hook reads: null says that there is none, `undefined` that it was not read.
  if (description !== undefined) queryClient.setQueryData(classificationDescriptionKey(locale, type, code), description)
}
