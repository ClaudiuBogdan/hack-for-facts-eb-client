import { formatEntityDisplayName } from '@/features/entities/lib/entity-display-name'
import type { ChallengeLocale } from '@/features/challenges/types'

/** The entity's name for the heading: the page's shared formatter, which now writes small words and acronyms as a reader does. */
export function entityHeadingName(name: string, locale: ChallengeLocale | undefined): string {
  return formatEntityDisplayName(name, locale)
}
