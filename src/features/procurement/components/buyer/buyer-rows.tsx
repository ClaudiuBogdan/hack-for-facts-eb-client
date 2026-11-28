import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { cn } from '@/lib/utils'
import { type BuyerProfile, type SupplierRanking } from '../../lib/buyer-model'
import { supplierBucketName } from '../../lib/withheld-party'
import { contractsCount } from '../../lib/home-format'
import type { HomeGrain, Ranking } from '../../lib/home-model'
import { PartyRows } from '../home/home-rows'
import { periodText } from '../../lib/profile-period-text'
import { periodYear } from '../../lib/profile-period'

/**
 * The buyer page's own list, in the front door's row rhythm; the counties and
 * the procedures are the profile rows a firm's page shares.
 */

const EMPTY = 'border-y py-4 text-sm text-muted-foreground'

/** A supplier ranking with its names, in the front door's party rows; each opens the firm's page on the year. */
export function SupplierRows({
  profile,
  ranking,
  grain,
  className,
}: {
  readonly profile: BuyerProfile
  readonly ranking: SupplierRanking
  readonly grain: HomeGrain
  readonly className?: string
}) {
  if (ranking.rows.length === 0) {
    return (
      <p className={cn(EMPTY, className)}>
        {grain === 'direct' ? <Trans>Nicio achiziție directă în {periodText(profile.period)}.</Trans> : <Trans>Niciun contract atribuit în {periodText(profile.period)}.</Trans>}
      </p>
    )
  }
  const named: Ranking = {
    rankedBy: ranking.rankedBy,
    // DA-009, and for contract awards too (owner, 28 November 2026): a supplier is named by the API's gated name alone, never the registry's.
    rows: ranking.rows.map((row) => ({
      key: row.cui,
      label: supplierBucketName(grain, { key: row.cui, displayKind: row.displayKind ?? null, displayName: row.displayName ?? null }),
      count: row.count,
      value: row.value,
      share: row.share,
      displayKind: row.displayKind ?? null,
      displayName: row.displayName ?? null,
    })),
  }
  const rest = grain === 'contract' ? ranking.rest : null
  return (
    <>
      <PartyRows className={className} ranking={named} grain={grain} kind="supplier" year={periodYear(profile.period)} limit={8} />
      {/* The firms past the listed ones, together: the list's shares add up with them. */}
      {rest ? <p className="mt-2 text-xs text-muted-foreground">{t`Alte firme, împreună: ${contractsCount(rest.count)}.`}</p> : null}
    </>
  )
}
