import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { cn } from '@/lib/utils'
import type { ParliamentBillLawMilestone } from '@/schemas/parliament'
import { parliamentSiteKeys } from '../lib/parliament-list-address'

type Props = {
  readonly law: ParliamentBillLawMilestone
  /** For the link only; its colour is the text's around it. */
  readonly className?: string
}

/**
 * The law a bill became, as a link to the law's page on this site. A law found only in the Official Gazette has no
 * page here (the laws of 2026 among them, 22 December 2026), so its name stays plain text.
 */
export function BillLawName({ law, className }: Props) {
  const { lawNumber, actId } = law
  const lawYear = law.lawYear ?? ''
  const name = law.actTitle ?? t`Legea nr. ${lawNumber}/${lawYear}`
  if (!actId) return name
  return (
    <Link to="/legislation/acts/$actId" params={{ actId }} search={parliamentSiteKeys as never} className={cn('underline underline-offset-4 hover:no-underline', className)}>
      {name}
    </Link>
  )
}
