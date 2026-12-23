import { useLingui } from '@lingui/react'
import { Trans } from '@lingui/react/macro'
import { Link } from '@tanstack/react-router'
import { reviewedRepealOf } from '../lib/act-reviewed-repeals'
import { formatLegalDate } from '../lib/legal-format'
import { ACT_LINK } from './reader/act-page-grid'

/**
 * Which law repealed the act, right under its status, for the few repeals reviewed by hand (`act-reviewed-repeals.ts`):
 * the law, linked to its page here, when it takes effect as the law itself says it, and the earlier cases the repealed
 * act still governs. Nothing for any other act.
 */
export function ActReviewedRepeal({ actId }: { readonly actId: string }) {
  const { i18n } = useLingui()
  const repeal = reviewedRepealOf(actId)
  if (repeal === null) return null
  const { citation } = repeal.repealedBy
  const publishedOn = formatLegalDate(repeal.publishedOn, i18n.locale)

  return (
    <div role="note" className="basis-full border-l-2 border-status-blocked-fg py-0.5 pl-4 text-sm leading-6">
      <p className="font-medium text-foreground">
        <Trans>
          Abrogată prin{' '}
          <Link to="/legislation/acts/$actId" params={{ actId: repeal.repealedBy.actId }} className={ACT_LINK}>
            {citation}
          </Link>
          , în vigoare la 15 zile de la publicarea din {publishedOn}.
        </Trans>
      </p>
      <p className="text-muted-foreground">{i18n._(repeal.stillGoverns)}</p>
    </div>
  )
}
