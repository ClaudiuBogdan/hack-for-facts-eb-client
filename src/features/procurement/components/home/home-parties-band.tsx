import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { HUB_CAPTION_CLASS, HubPending, HubSectionHead } from '@/features/statistics/components/hub/hub-chrome'
import { useLinkLanguage, type LinkLanguage } from '@/lib/hooks/use-link-language'
import type { ProcurementHomeMoney } from '@/schemas/procurement-home'
import { isPersonCode, linkedSupplierCode, supplierRowName } from '../../lib/buyer-links'
import { buyersSearch, sellersSearch } from '../../lib/home-chart-links'
import { countText, moneyText, percentText } from '../../lib/home-format'
import type { HomeGrain, NationalRead, RankedRow, Ranking } from '../../lib/home-model'
import type { SellersRead } from '../../lib/home-trends'
import { daSuppliersUnavailableText } from '../../lib/withheld-party'
import { CompactRank, type RankLine } from '../profile/compact-rank'
import { EMPTY_CLASS } from '../supplier/supplier-parts'
import { HomeBand, ProvisionalMark } from './home-chrome'
import { AnalyticsLink, MoneyToggle, Slot, type ReadState } from './home-parts'

/**
 * Who buys and who sells, side by side under one choice of money: the two
 * halves of the page's own title. Each side is the year's first ten, a line
 * each. What no firm can be credited with, joint wins and suppliers the
 * platform cannot name, is said under the firms: no row among them.
 */

const SHOWN = 10
const LINK_CLASS = 'underline-offset-4 hover:underline'

/** The figure is what the API ranked by: lei, or a number where it withholds the lei. */
function linesOf({ rows, rankedBy }: Pick<Ranking, 'rows' | 'rankedBy'>, nameOf: (row: RankedRow) => ReactNode): readonly RankLine[] {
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

/** An institution by its name, a link to its page; one the API gives no name by its code, unlinked; a person's code never printed. */
function BuyerName({ row, year, language }: { readonly row: RankedRow; readonly year: number; readonly language: LinkLanguage }) {
  if (isPersonCode(row.key)) return <Trans>Cumpărător nepublicat</Trans>
  if (row.label === row.key) return `CUI ${row.key}`
  return (
    <Link to="/procurement/institutions/$cui" params={{ cui: row.key }} search={{ ...language, year }} preload={false} className={LINK_CLASS}>
      {row.label}
    </Link>
  )
}

/** A firm as the API names it; a link only for one its page may be opened for (`linkedSupplierCode`). */
function SellerName({ row, grain, year, language }: { readonly row: RankedRow; readonly grain: HomeGrain; readonly year: number; readonly language: LinkLanguage }) {
  const bucket = { key: row.key, displayKind: row.displayKind ?? null, displayName: row.displayName ?? null }
  const code = linkedSupplierCode(grain, bucket)
  const name = supplierRowName(grain, bucket)
  if (code === null) return name
  return (
    <Link to="/procurement/suppliers/$cui" params={{ cui: code }} search={{ ...language, year }} preload={false} className={LINK_CLASS}>
      {name}
    </Link>
  )
}

function Side({ id, title, children, all }: { readonly id: string; readonly title: ReactNode; readonly children: ReactNode; readonly all: ReactNode }) {
  return (
    <div id={id} className="min-w-0 scroll-mt-20">
      <h3 className={HUB_CAPTION_CLASS}>{title}</h3>
      <div className="mt-3">{children}</div>
      {all}
    </div>
  )
}

/** The contracts' value no firm of the ranking holds: the API's own shares, each said as what it is. */
function UnrankedValue({ sellers }: { readonly sellers: SellersRead }) {
  if (sellers.ranking.rankedBy !== 'value') return null
  const { joint, withheld } = sellers
  if (!joint && !withheld) return null
  return (
    <div className="mt-3 space-y-1 text-sm leading-relaxed text-muted-foreground">
      {joint ? (
        <p>
          <Trans>Alte {percentText(joint)} din valoare au fost câștigate de firme în asociere: SEAP nu publică partea fiecăreia, așa că nu intră în clasament.</Trans>
        </p>
      ) : null}
      {withheld ? (
        <p>
          <Trans>Furnizori nenumiți: {percentText(withheld)} din valoare.</Trans>
        </p>
      ) : null}
    </div>
  )
}

export function HomePartiesBand({
  year,
  national,
  sellers,
  money,
  onMoney,
}: {
  readonly year: number
  /** Both moneys' buyers and the direct purchases' firms are the national read's. */
  readonly national: ReadState<NationalRead>
  /** The contracts' winners, the browser's own read. */
  readonly sellers: ReadState<SellersRead>
  readonly money: ProcurementHomeMoney
  readonly onMoney: (money: ProcurementHomeMoney) => void
}) {
  const language = useLinkLanguage()
  const contracts = money === 'contracte'
  const grain: HomeGrain = contracts ? 'contract' : 'direct'
  const buyers: ReadState<Ranking> = { ...national, data: national.data?.buyers[grain] }
  const rankedBy = [buyers.data?.rankedBy, contracts ? sellers.data?.ranking.rankedBy : national.data?.directSellers?.rankedBy]
  const pending = <HubPending rows={SHOWN} />
  const firms = (ranking: Pick<Ranking, 'rows' | 'rankedBy'>) => (
    <CompactRank label={t`Firmele, de la cea mai mare`} lines={linesOf(ranking, (row) => <SellerName row={row} grain={grain} year={year} language={language} />)} />
  )
  return (
    <HomeBand id="cine" labelledBy="procurement-home-parties-title">
      <HubSectionHead
        titleId="procurement-home-parties-title"
        title={<Trans>Cine cumpără și cine vinde</Trans>}
        lede={
          // Where the API ranked a side by number, nothing is said of value; the other side may still show the contracts' money.
          rankedBy.includes('count') ? (
            <>
              <Trans>Primii zece de fiecare parte, în {year}.</Trans> {contracts && rankedBy.includes('value') ? <ProvisionalMark plain /> : null}
            </>
          ) : contracts ? (
            <>
              <Trans>Primii zece de fiecare parte, după valoarea contractelor atribuite în {year}.</Trans> <ProvisionalMark plain />
            </>
          ) : (
            <Trans>Primii zece de fiecare parte, după valoarea achizițiilor directe din {year}, fără TVA.</Trans>
          )
        }
        aside={<MoneyToggle value={money} onChange={onMoney} />}
      />
      <div className="mt-8 grid gap-10 lg:grid-cols-2 lg:gap-12" data-reveal>
        <Side
          id="cine-cumpara"
          title={<Trans>Instituțiile care cumpără cel mai mult</Trans>}
          all={
            <AnalyticsLink search={buyersSearch(money, year)}>
              <Trans>Toate instituțiile</Trans>
            </AnalyticsLink>
          }
        >
          <Slot state={buyers} pending={pending}>
            {(ranking) => <CompactRank label={t`Instituțiile, de la cea mai mare`} lines={linesOf(ranking, (row) => <BuyerName row={row} year={year} language={language} />)} />}
          </Slot>
        </Side>
        <Side
          id="cine-vinde"
          title={<Trans>Firmele care vând cel mai mult</Trans>}
          all={
            <AnalyticsLink search={sellersSearch(money, year)}>
              <Trans>Toate firmele</Trans>
            </AnalyticsLink>
          }
        >
          {contracts ? (
            <Slot state={sellers} pending={pending}>
              {(read) => (
                <>
                  {firms({ rankedBy: read.ranking.rankedBy, rows: read.firms })}
                  <UnrankedValue sellers={read} />
                </>
              )}
            </Slot>
          ) : (
            <Slot state={national} pending={pending}>
              {({ directSellers }) => (directSellers ? firms(directSellers) : <p className={EMPTY_CLASS}>{daSuppliersUnavailableText()}</p>)}
            </Slot>
          )}
        </Side>
      </div>
    </HomeBand>
  )
}
