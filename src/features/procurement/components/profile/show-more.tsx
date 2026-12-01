import type { ReactNode } from 'react'
import { Trans } from '@lingui/react/macro'

/**
 * A list's one „show more" control on the profile pages (the supplier's, the
 * institution's): the list opens with its first rows and the rest of what was
 * read is a tap away. One part, so whatever stands before the longer list
 * later (a sign-in gate) replaces it in one place. A list paged at the API
 * uses `Pager` instead (`buyer/buyer-awards-band.tsx`).
 */
export function ShowMoreButton({ expanded, onToggle, more }: { readonly expanded: boolean; readonly onToggle: () => void; readonly more: ReactNode }) {
  return (
    <button type="button" onClick={onToggle} aria-expanded={expanded} className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-foreground underline underline-offset-4 sm:min-h-0">
      {expanded ? <Trans>Arată mai puține</Trans> : more}
    </button>
  )
}
