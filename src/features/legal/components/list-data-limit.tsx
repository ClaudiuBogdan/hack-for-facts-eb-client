import { useLingui } from '@lingui/react'
import { Trans } from '@lingui/react/macro'
import { cn } from '@/lib/utils'
import { LEGAL_CHANGES_KNOWN_UNTIL } from '../lib/act-data-limit'
import { formatLegalDate } from '../lib/legal-format'

/**
 * One sentence above a list that shows acts' statuses, instead of a mark on every row (owner, 22 December 2026): the
 * day after which repeals and amendments may be missing. Nothing once the data is current (`act-data-limit.ts`).
 */
export function ListDataLimit({ className }: { readonly className?: string }) {
  const { i18n } = useLingui()
  if (LEGAL_CHANGES_KNOWN_UNTIL === null) return null
  const changesLimit = formatLegalDate(LEGAL_CHANGES_KNOWN_UNTIL, i18n.locale)

  return (
    <p className={cn('text-sm leading-6 text-muted-foreground', className)}>
      <Trans>Modificările și unele abrogări publicate după {changesLimit} pot lipsi, deci starea unor acte poate fi veche.</Trans>
    </p>
  )
}
