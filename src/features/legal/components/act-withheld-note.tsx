import { Trans } from '@lingui/react/macro'
import type { LegalActDetail } from '@/schemas/legal'
import { SEVERAL_ACTS } from '../lib/act-withheld'

/** Why the page has no summary, where the summary would stand (owner, 23 December 2026); nothing for a reason it does not know. */
export function ActWithheldNote({ act }: { readonly act: Pick<LegalActDetail, 'withheldReason'> }) {
  if (act.withheldReason !== SEVERAL_ACTS) return null
  return (
    <p role="note" className="border-l-2 border-status-partial-fg py-0.5 pl-4 text-sm font-medium leading-6 text-foreground">
      <Trans>Sub acest număr sunt mai multe acte diferite. Le separăm; până atunci nu afișăm un rezumat.</Trans>
    </p>
  )
}
