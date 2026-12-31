import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ArrowUpRight } from 'lucide-react'
import { IndicatorToggle } from '@/components/landing-skin/indicator-toggle'
import { HomeBand } from '@/features/procurement/components/home/home-section-nav'
import { ProvisionalMark } from '@/features/procurement/components/home/home-chrome'
import { EMPTY_CLASS, OUT_LINK_CLASS } from '@/features/procurement/components/supplier/supplier-parts'
import { isPersonCode, linkedSupplierCode, supplierRowName } from '@/features/procurement/lib/buyer-links'
import { countText, moneyText, percentText } from '@/features/procurement/lib/home-format'
import { buyersSearch, sellersSearch } from '@/features/procurement/lib/home-chart-links'
import type { NationalRead, RankedRow, Ranking } from '@/features/procurement/lib/home-model'
import type { SellersRead } from '@/features/procurement/lib/home-trends'
import { daSuppliersUnavailableText } from '@/features/procurement/lib/withheld-party'
import { HUB_CAPTION_CLASS, HubLoadError, HubPending, HubSectionHead } from '@/features/statistics/components/hub/hub-chrome'
import { CompactRank, type RankLine } from '../profile/compact-rank'

/**
 * Who buys and who sells, side by side under one choice of money: the two
 * halves of the page's own title. Each side is the year's ten first, one line
 * each; what no firm can be credited with (joint wins) is a sentence, not a
 * row among firms.
 */

export type Money = 'contracte' | 'directe'
const SHOWN = 10

/** The figure is what the API ranked by: lei, or a number where it withholds the lei. */
const linesOf = (rows: readonly RankedRow[], rankedBy: Ranking['rankedBy'], nameOf: (row: RankedRow) => ReactNode): readonly RankLine[] => {
  const shown = rows.slice(0, SHOWN)
  const measure = (row: RankedRow) => (rankedBy === 'value' ? row.value : row.count)
  const top = Math.max(1, ...shown.map((row) => measure(row) ?? 0))
  return shown.map((row) => {
    const measured = measure(row)
    return {
      key: row.key,
      name: nameOf(row),
      note: row.share !== null ? percentText(row.share) : null,
      figure: measured === null ? '—' : rankedBy === 'value' ? moneyText(measured) : countText(measured),
      fraction: measured === null ? null : measured / top,
    }
  })
}

/** An institution by its name, a link to its page; one with no name by its code, unlinked; a person's code never printed. */
function buyerName(row: RankedRow, year: number): ReactNode {
  if (isPersonCode(row.key)) return t`Cumpărător nepublicat`
  if (row.label === row.key) return `CUI ${row.key}`
  return (
    <Link to="/procurement/institutions/$cui" params={{ cui: row.key }} search={{ year }} preload={false} className="underline-offset-4 hover:underline">
      {row.label}
    </Link>
  )
}

function Side({ id, title, children, all }: { readonly id: string; readonly title: ReactNode; readonly children: ReactNode; readonly all: ReactNode }) {
  return (
    <div id={id} className="min-w-0 scroll-mt-20">
      <h3 className={HUB_CAPTION_CLASS}>{title}</h3>
      <div className="mt-3">{children}</div>
      <div className="mt-3">{all}</div>
    </div>
  )
}

export function PartiesBand({ year, national, sellers, failed, onRetry, money, onMoney }: { readonly year: number; readonly national: NationalRead | undefined; readonly sellers: SellersRead | undefined; readonly failed: boolean; readonly onRetry: () => void; readonly money: Money; readonly onMoney: (money: Money) => void }) {
  const grain = money === 'contracte' ? 'contract' : 'direct'
  const buyers = national?.buyers[grain]
  // The direct purchases' firms are null while the API serves no supplier ranking: said, never an empty list.
  const firms = money === 'contracte' ? sellers?.firms : national?.directSellers === null ? null : national?.directSellers?.rows
  const firmsBy = (money === 'contracte' ? sellers?.ranking.rankedBy : national?.directSellers?.rankedBy) ?? 'value'
  const byValue = (buyers?.rankedBy ?? 'value') === 'value' && firmsBy === 'value'
  const joint = money === 'contracte' && sellers?.ranking.rankedBy === 'value' ? sellers.joint : null
  const tip = money === 'contracte' ? 'contracte' : 'directe'
  return (
    <HomeBand id="cine" labelledBy="home-parties-title">
      <HubSectionHead
        titleId="home-parties-title"
        title={<Trans>Cine cumpără și cine vinde</Trans>}
        lede={
          !byValue ? (
            <Trans>Primii zece de fiecare parte, în {year}.</Trans>
          ) : money === 'contracte' ? (
            <>
              <Trans>Primii zece de fiecare parte, după valoarea contractelor atribuite în {year}.</Trans> <ProvisionalMark plain />
            </>
          ) : (
            <Trans>Primii zece de fiecare parte, după valoarea achizițiilor directe din {year}, fără TVA.</Trans>
          )
        }
        aside={
          <IndicatorToggle
            label={t`Banii din`}
            options={[
              { key: 'contracte', label: t`Contracte` },
              { key: 'directe', label: t`Achiziții directe` },
            ]}
            value={money}
            onChange={onMoney}
          />
        }
      />
      <div className="mt-8 grid gap-10 lg:grid-cols-2 lg:gap-12">
        <Side
          id="cine-cumpara"
          title={<Trans>Instituțiile care cumpără cel mai mult</Trans>}
          all={
            <Link to="/procurement/analytics" search={buyersSearch(tip, year)} className={OUT_LINK_CLASS}>
              <Trans>Toate instituțiile</Trans>
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </Link>
          }
        >
          {failed ? (
            <HubLoadError onRetry={onRetry} />
          ) : buyers ? (
            <CompactRank
              label={t`Instituțiile, de la cea mai mare`}
              lines={linesOf(buyers.rows, buyers.rankedBy, (row) => buyerName(row, year))}
            />
          ) : (
            <HubPending rows={SHOWN} />
          )}
        </Side>
        <Side
          id="cine-vinde"
          title={<Trans>Firmele care vând cel mai mult</Trans>}
          all={
            <Link to="/procurement/analytics" search={sellersSearch(tip, year)} className={OUT_LINK_CLASS}>
              <Trans>Toate firmele</Trans>
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </Link>
          }
        >
          {failed ? (
            <HubLoadError onRetry={onRetry} />
          ) : firms === null ? (
            <p className={EMPTY_CLASS}>{daSuppliersUnavailableText()}</p>
          ) : firms ? (
            <>
              <CompactRank
                label={t`Firmele, de la cea mai mare`}
                lines={linesOf(firms, firmsBy, (row) => {
                  const bucket = { key: row.key, displayKind: row.displayKind ?? null, displayName: row.displayName ?? null }
                  const code = linkedSupplierCode(grain, bucket)
                  const name = supplierRowName(grain, bucket)
                  return code ? (
                    <Link to="/procurement/suppliers/$cui" params={{ cui: code }} search={{ year }} preload={false} className="underline-offset-4 hover:underline">
                      {name}
                    </Link>
                  ) : (
                    name
                  )
                })}
              />
              {joint !== null && joint > 0 ? (
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                  <Trans>Alte {percentText(joint)} din valoare au fost câștigate de firme în asociere: SEAP nu publică partea fiecăreia, așa că nu intră în clasament.</Trans>
                </p>
              ) : null}
            </>
          ) : (
            <HubPending rows={SHOWN} />
          )}
        </Side>
      </div>
    </HomeBand>
  )
}
