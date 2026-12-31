import { useLingui } from '@lingui/react'
import { Trans } from '@lingui/react/macro'
import { Link } from '@tanstack/react-router'
import { cn } from '@/lib/utils'
import type { LegalActRejectedBy, LegalActRepeal, LegalActStatus } from '@/schemas/legal'
import { repealSaid } from '../lib/act-repeal'
import { reviewedRepealOf } from '../lib/act-reviewed-repeals'
import { formatLegalDate } from '../lib/legal-format'
import { ACT_LINK } from './reader/act-page-grid'
import { keepLanguage } from '@/lib/keep-language'

type Props = {
  readonly repeal: LegalActRepeal | null | undefined
  readonly status: LegalActStatus | null
  readonly className?: string
  readonly linkClassName?: string
}

/**
 * Since when the act is repealed and by which law, or from when it will be (owner, 23 December 2026): beside the status
 * in the search's numbered card and at the head of the act's page. Only for a repeal a text states; nothing otherwise.
 */
export function ActRepealLine({ repeal, status, className, linkClassName = ACT_LINK }: Props) {
  const { i18n } = useLingui()
  const said = repealSaid(repeal, status)
  if (!repeal || said === null) return null
  const from = formatLegalDate(repeal.from, i18n.locale)
  const law = repeal.by
  if (law === null) return <p className={className}>{said === 'happened' ? <Trans>Din {from}.</Trans> : <Trans>Se abrogă din {from}.</Trans>}</p>

  const { name } = law
  // A number stays whole at the end of a line; a long title may break.
  const link = { to: '/legislation/acts/$actId', params: { actId: law.actId }, search: keepLanguage as never, className: cn(linkClassName, /\d\/\d{4}$/u.test(name) && 'whitespace-nowrap') } as const
  return (
    <p className={className}>
      {said === 'happened' ? (
        <Trans>
          Din {from}, prin <Link {...link}>{name}</Link>.
        </Trans>
      ) : (
        <Trans>
          Se abrogă din {from}, prin <Link {...link}>{name}</Link>.
        </Trans>
      )}
    </p>
  )
}

/** That Parliament rejected the ordinance, and by which law (owner, 20 November 2026): the words of a repeal never. */
export function ActRejectedLine({ law, className, linkClassName = ACT_LINK }: { readonly law: LegalActRejectedBy } & Pick<Props, 'className' | 'linkClassName'>) {
  const { actId, name } = law
  return (
    <p className={className}>
      <Trans>
        Respinsă prin{' '}
        <Link to="/legislation/acts/$actId" params={{ actId }} search={keepLanguage as never} className={cn(linkClassName, 'whitespace-nowrap')}>
          {name}
        </Link>
        .
      </Trans>
    </p>
  )
}

/** The line at the head of the act's page, with the earlier cases a repealed act still governs where we have read them. */
export function ActRepealNote({ actId, repeal, status }: Pick<Props, 'repeal' | 'status'> & { readonly actId: string }) {
  const { i18n } = useLingui()
  const said = repealSaid(repeal, status)
  if (said === null) return null
  const reviewed = said === 'happened' ? reviewedRepealOf(actId) : null

  return (
    <div role="note" className={cn('basis-full border-l-2 py-0.5 pl-4 text-sm leading-6', said === 'happened' ? 'border-status-blocked-fg' : 'border-muted-foreground/40')}>
      <ActRepealLine repeal={repeal} status={status} className="font-medium text-foreground" />
      {reviewed !== null ? <p className="text-muted-foreground">{i18n._(reviewed.stillGoverns)}</p> : null}
    </div>
  )
}
