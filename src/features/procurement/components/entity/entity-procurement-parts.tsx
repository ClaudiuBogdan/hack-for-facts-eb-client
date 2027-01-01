import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import { useLinkLanguage } from '@/lib/hooks/use-link-language'
import { HubInfoNote } from '@/features/statistics/components/hub/hub-info-note'
import type { ProcurementBuyerSearch } from '@/schemas/procurement-buyer'
import type { BuyerProfile } from '../../lib/buyer-model'
import { periodLinkSearch } from '../../lib/profile-period'
import { OUT_LINK_CLASS } from '../supplier/supplier-parts'

/**
 * The entity page's procurement view's chrome: its cards, drawn as the entity
 * page's own rounded cards in its reading column, and its doors into the
 * institution's procurement page on the period shown.
 */

export const CARD_CLASS = 'rounded-[28px] border border-border/50 bg-card px-5 py-5 shadow-sm sm:px-6 sm:py-6'
export const QUIET_DOOR_CLASS = 'inline-flex min-h-11 items-center gap-1 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline sm:min-h-0'

/** A door into the institution's procurement page: its section (`hash`), on the period shown here. */
export function Door({
  profile,
  hash,
  search,
  quiet = false,
  children,
}: {
  readonly profile: BuyerProfile
  readonly hash?: string
  readonly search?: ProcurementBuyerSearch
  readonly quiet?: boolean
  readonly children: ReactNode
}) {
  const language = useLinkLanguage()
  return (
    <Link
      to="/procurement/institutions/$cui"
      params={{ cui: profile.identity.cui }}
      search={{ ...periodLinkSearch(profile.period), ...search, ...language }}
      hash={hash}
      data-door={hash ?? 'page'}
      className={quiet ? QUIET_DOOR_CLASS : OUT_LINK_CLASS}
    >
      {children}
      <ArrowRight className="size-3.5" aria-hidden="true" />
    </Link>
  )
}

export function Card({
  id,
  title,
  note,
  foot,
  children,
}: {
  readonly id: string
  readonly title: ReactNode
  /** The card's caveats, behind one marker beside its title. */
  readonly note?: ReactNode
  /** The card's doors. */
  readonly foot?: ReactNode
  readonly children: ReactNode
}) {
  const titleId = `entity-procurement-${id}-title`
  return (
    <section className={CARD_CLASS} aria-labelledby={titleId} data-card={id}>
      <h2 id={titleId} className="inline-flex min-w-0 items-center gap-1 text-lg font-semibold tracking-tight text-foreground">
        {title}
        {note ? <HubInfoNote>{note}</HubInfoNote> : null}
      </h2>
      <div className="mt-4">{children}</div>
      {foot ? <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t border-border/60 pt-3">{foot}</div> : null}
    </section>
  )
}
