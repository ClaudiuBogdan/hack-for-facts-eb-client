import type { ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { Link } from '@tanstack/react-router'
import { cn } from '@/lib/utils'
import { withParliamentSiteKeys } from '../lib/parliament-list-address'
import {
  memberDetailCareerCardBodyClassName,
  memberDetailCareerCardClassName,
  memberDetailCareerCardFooterClassName,
  memberDetailCardLabelClassName,
} from '../lib/member-detail-theme'
import { PARLIAMENT_CAMERA_GREEN, PARLIAMENT_SENAT_RED } from '../lib/hub-theme'
import { ParliamentCardChevron } from './parliament-card-chevron'

type CareerCardLinkProps = {
  readonly label: string
  readonly title: string
  readonly subtitle?: string
  readonly footerLeft: string
  readonly footerRight: ReactNode
  readonly leading?: ReactNode
  readonly className?: string
} & (
  | {
      readonly to: '/parlament' | '/parlament/grupuri'
      readonly search?: Record<string, string | undefined>
      readonly params?: never
    }
  | {
      readonly to: '/parlament/grupuri/$groupId'
      readonly params: { readonly groupId: string }
      readonly search?: Record<string, string | undefined>
    }
  | {
      readonly to?: never
      readonly search?: never
      readonly params?: never
    }
)

/** UK Parliament career card — label above, gray left accent, footer row */
export function MemberProfileCareerCard(props: CareerCardLinkProps) {
  const { label, title, subtitle, footerLeft, footerRight, leading, className, to } = props

  const body = (
    <>
      <div className={memberDetailCareerCardBodyClassName}>
        <div className="flex min-w-0 flex-1 items-start justify-between gap-4 px-5 py-5 sm:px-6">
          <div className="flex min-w-0 items-start gap-4">
            {leading}
            <div className="min-w-0">
              <p className="text-lg font-bold leading-snug text-parliament-fg">
                {title}
              </p>
              {subtitle ? (
                <p className="mt-1 text-sm leading-6 text-parliament-muted">
                  {subtitle}
                </p>
              ) : null}
            </div>
          </div>
          {to ? <ParliamentCardChevron className="mt-1 shrink-0" /> : null}
        </div>
      </div>
      <div className={memberDetailCareerCardFooterClassName}>
        <span>{footerLeft}</span>
        {footerRight}
      </div>
    </>
  )

  return (
    <div className={cn('space-y-2', className)}>
      <h3 className={memberDetailCardLabelClassName}>{label}</h3>
      {to ? (
        <Link
          to={to}
          search={withParliamentSiteKeys(props.search ?? {}) as never}
          params={'params' in props ? props.params : undefined}
          className={cn(
            memberDetailCareerCardClassName,
            'group block transition-colors hover:bg-parliament-hover',
          )}
        >
          {body}
        </Link>
      ) : (
        <div className={memberDetailCareerCardClassName}>{body}</div>
      )}
    </div>
  )
}

type ChamberBadgeProps = {
  readonly chamber: 'camera' | 'senat'
}

/** Small chamber badge for career card footers */
export function MemberProfileChamberBadge({ chamber }: ChamberBadgeProps) {
  const label = chamber === 'camera' ? t`Camera Deputaților` : t`Senat`
  // A solid disc under white text: the non-flipping chamber fill.
  const color = chamber === 'camera' ? PARLIAMENT_CAMERA_GREEN : PARLIAMENT_SENAT_RED

  return (
    <span className="inline-flex items-center gap-2 font-semibold text-parliament-fg">
      <span
        className="flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold text-white"
        style={{ backgroundColor: color }}
        aria-hidden
      >
        P
      </span>
      {label}
    </span>
  )
}

type PartyBadgeProps = {
  readonly shortName: string
  readonly color: string
}

/** Circular party badge for affiliation cards */
export function MemberProfilePartyBadge({ shortName, color }: PartyBadgeProps) {
  return (
    <span
      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
      style={{ backgroundColor: color }}
      aria-hidden
    >
      {shortName}
    </span>
  )
}
