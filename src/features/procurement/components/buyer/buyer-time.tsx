import { t } from '@lingui/core/macro'
import { institutionLinkOf } from '../../lib/buyer-links'
import type { BuyerProfile } from '../../lib/buyer-model'
import { suppliersCount } from '../../lib/home-format'
import { DIRECT_COMPARABLE_FROM } from '../../lib/home-model'
import { periodYear, type PeriodChoice } from '../../lib/profile-period'
import { yearThrough } from '../../lib/supplier-links'
import { seasonalityOf } from '../../lib/supplier-model'
import { MonthsGrid, SeasonChart, YearsChart, type TimeView, type YearColumn } from '../profile/profile-time-charts'
import { EMPTY_CLASS } from '../supplier/supplier-parts'

/**
 * What the institution bought over time, as one figure with two views — the
 * supplier page's with the roles swapped (`profile-time-charts.tsx`).
 *
 * „Pe ani": the years start at the page's first year (the contract awards'
 * floor, which can be before 2019); a year before 2019 has no published
 * direct purchases, so its direct column is hatched, never drawn as none.
 * „Pe luni": every month since 2019. Under either, the institution's typical
 * year: whether December is its month, over all complete years.
 */

/** The years from the page's first through the year in progress (or the year shown, should it be later). */
function institutionColumnsOf(profile: BuyerProfile): readonly YearColumn[] {
  const last = Math.max(profile.partYear ?? profile.latest, periodYear(profile.period) ?? 0)
  const direct = new Map(profile.directYears.map((point) => [point.year, point]))
  const awards = new Map(profile.awardYears.map((point) => [point.year, point]))
  const firms = new Map((profile.firmsByYear ?? []).map((point) => [point.year, point.count]))
  // The awards' years are unknown, not none, when the API served no award figures at all.
  const awardsRead = profile.awards.count !== null || profile.awardYears.length > 0
  return Array.from({ length: Math.max(0, last - profile.firstYear + 1) }, (_, index) => {
    const year = profile.firstYear + index
    const published = year >= DIRECT_COMPARABLE_FROM
    return {
      year,
      value: published ? (direct.get(year)?.value ?? null) : null,
      count: published ? (direct.get(year)?.count ?? null) : null,
      contracts: awardsRead ? (awards.get(year)?.count ?? 0) : null,
      parties: firms.get(year) ?? null,
      part: year > profile.latest,
      published,
    }
  })
}

export function BuyerTimeFigure({ profile, mode, onChoice }: { readonly profile: BuyerProfile; readonly mode: TimeView; readonly onChoice: (choice: PeriodChoice) => void }) {
  const columns = institutionColumnsOf(profile)
  const cui = profile.identity.cui
  const hasDirect = columns.some((column) => (column.value ?? 0) > 0 || (column.count ?? 0) > 0)
  const hasContracts = columns.some((column) => (column.contracts ?? 0) > 0)
  const { firstYear } = profile
  if (!hasDirect && !hasContracts) return <p className={EMPTY_CLASS}>{t`Nicio achiziție publicată din ${firstYear} încoace.`}</p>
  // The typical year stands under either view: the years say how much, it says when.
  const season = hasDirect ? seasonalityOf(profile.directMonthsAll, profile.latest, profile.cutoff.direct) : null
  const unknownText = t`contractele nu pot fi citite acum`
  return (
    <>
      {mode === 'luni' && hasDirect ? (
        <MonthsGrid
          months={profile.directMonthsAll}
          cutoff={profile.cutoff.direct}
          lastYear={profile.partYear ?? profile.latest}
          picked={periodYear(profile.period)}
          period={profile.period}
          caption={t`Achizițiile directe ale instituției, pe ani și luni, lei fără TVA`}
          yearLink={(year) => institutionLinkOf(cui, { tip: 'directe', period: yearThrough(year, profile.cutoff.direct), dupa: 'luna' })}
          yearHint={(year) => t`achizițiile directe ale instituției din ${year}, lună de lună, în analiză`}
        />
      ) : (
        <YearsChart
          columns={columns}
          picked={periodYear(profile.period)}
          hasDirect={hasDirect}
          partYear={profile.partYear}
          through={profile.cutoff.direct}
          text={{
            contractsLegend: t`Contracte atribuite, număr`,
            contractsHead: t`Contracte atribuite`,
            unknownText,
            unknownShort: unknownText,
            partiesHead: t`Furnizori, achiziții directe`,
            partiesTip: (count) => t`a cumpărat direct de la ${suppliersCount(count)}`,
            caption: t`Achizițiile instituției, pe ani`,
          }}
          onChoice={onChoice}
        />
      )}
      {season ? (
        <SeasonChart
          season={season}
          caption={t`Anul obișnuit al instituției: partea fiecărei luni din banii unui an`}
          note={(span) => t`Media anilor compleți ${span}, calculată de Transparenta.eu; fiecare an cântărește la fel, oricât a cumpărat instituția în el.`}
        />
      ) : null}
    </>
  )
}
