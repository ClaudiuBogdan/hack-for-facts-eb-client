import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ArrowUpRight } from 'lucide-react'
import { useLinkLanguage } from '@/lib/hooks/use-link-language'
import { institutionLinkOf, linkedSupplierCode, supplierRowName } from '../../lib/buyer-links'
import type { BuyerProfile, SupplierRanking } from '../../lib/buyer-model'
import { contractsCount, countText, directPurchasesCount, moneyText, rankShareText } from '../../lib/home-format'
import type { HomeGrain } from '../../lib/home-model'
import { caReservedSupplierBucket, isNaturalPersonKey } from '../../lib/withheld-party'
import { linkedYearSearch, periodYear } from '../../lib/profile-period'
import { AnalyticsLink, FillRows, QUIET_LINK_CLASS } from '../supplier/supplier-parts'

/**
 * The institution's suppliers, ranked. Every one is named by the API's own
 * bucket (`supplierBucketName`): a reserved group — „Persoane fizice", the
 * unnamed suppliers, the joint awards — by what it holds. A company the API
 * names opens its supplier page on the same period, and under its row a quiet
 * link opens what the institution bought from it; a reserved group, a masked
 * name and a code shown without a name are plain text with no link and no
 * code in any address (`linkedSupplierCode`).
 */

/** Rows a ranking shows: the API ranks ten direct-purchase buckets and eight contract ones. */
const SUPPLIERS_SHOWN = 8

const NAME_LINK = 'rounded-[1px] underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

/** A reserved group — the natural persons', the unnamed suppliers', the joint awards' — ranks no firm. */
function isReservedRow(grain: HomeGrain, row: SupplierRanking['rows'][number]): boolean {
  return isNaturalPersonKey(row.cui) || (grain === 'contract' && caReservedSupplierBucket({ key: row.cui, displayKind: row.displayKind ?? null }) !== null)
}

export function SupplierRankRows({
  profile,
  ranking,
  grain,
  limit = SUPPLIERS_SHOWN,
  className,
}: {
  readonly profile: BuyerProfile
  readonly ranking: SupplierRanking
  readonly grain: HomeGrain
  /** Firms shown; the entity page's summary shows fewer. */
  readonly limit?: number
  readonly className?: string
}) {
  const language = useLinkLanguage()
  // The limit counts firms: a reserved group is never cut by it (the contract-award lists' rule, 28 November 2026).
  const firms = ranking.rows.filter((row) => !isReservedRow(grain, row)).slice(0, limit)
  const rows = ranking.rows.filter((row) => isReservedRow(grain, row) || firms.includes(row))
  const measure = (row: (typeof rows)[number]) => (ranking.rankedBy === 'value' ? row.value : row.count)
  const top = Math.max(...rows.map((row) => measure(row) ?? 0), 1)
  const cui = profile.identity.cui
  return (
    <FillRows
      className={className}
      fill={grain === 'direct' ? 'bg-primary/70' : 'bg-chart-2'}
      label={grain === 'direct' ? t`Furnizorii achizițiilor directe, de la cel mai mare` : t`Câștigătorii contractelor atribuite, de la cel mai mare`}
      rows={rows.map((row) => {
        const bucket = { key: row.cui, displayKind: row.displayKind ?? null, displayName: row.displayName ?? null }
        const name = supplierRowName(grain, bucket)
        const code = linkedSupplierCode(grain, bucket)
        const counted = grain === 'direct' ? directPurchasesCount(row.count) : contractsCount(row.count)
        const measured = measure(row)
        const records = code ? institutionLinkOf(cui, { tip: grain === 'direct' ? 'directe' : 'contracte', furnizor: code, period: profile.period, dupa: 'inregistrari' }) : null
        return {
          key: row.cui,
          label: code ? (
            <Link to="/procurement/suppliers/$cui" params={{ cui: code }} search={{ ...linkedYearSearch('supplier', periodYear(profile.period)), ...language }} preload={false} className={NAME_LINK}>
              {name}
            </Link>
          ) : (
            name
          ),
          fraction: measured === null ? null : measured / top,
          figure: ranking.rankedBy === 'value' ? (row.value === null ? '—' : moneyText(row.value)) : countText(row.count),
          meta: (
            <>
              {[ranking.rankedBy === 'value' ? counted : null, row.share !== null ? rankShareText(row.share) : null].filter(Boolean).join(' · ')}
              {records ? (
                <span className="mt-1 block">
                  <AnalyticsLink
                    search={records}
                    hint={grain === 'direct' ? t`ce a cumpărat instituția direct de la firmă în perioadă, în analiză` : t`contractele atribuite firmei de instituție în perioadă, în analiză`}
                    kind={grain === 'direct' ? 'supplier-direct' : 'supplier-contracts'}
                    className={QUIET_LINK_CLASS}
                  >
                    {grain === 'direct' ? <Trans>ce a cumpărat de la ea</Trans> : <Trans>contractele cu ea</Trans>}
                    <ArrowUpRight className="size-3" aria-hidden="true" />
                  </AnalyticsLink>
                </span>
              ) : null}
            </>
          ),
        }
      })}
    />
  )
}
