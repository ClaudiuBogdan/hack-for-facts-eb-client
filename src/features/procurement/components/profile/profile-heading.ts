import type { nameLength } from '@/features/private-companies/lib/company-profile-text'

/** The whole name, large (owner's entity header decision), one step smaller for a long one. */
export const HEADING: Record<ReturnType<typeof nameLength>, string> = {
  short: 'text-4xl sm:text-6xl lg:text-7xl',
  medium: 'text-3xl sm:text-5xl lg:text-6xl',
  long: 'text-2xl sm:text-4xl lg:text-5xl',
}
