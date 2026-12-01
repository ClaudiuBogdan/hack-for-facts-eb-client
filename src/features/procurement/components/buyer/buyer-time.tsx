import { t } from '@lingui/core/macro'
import { institutionLinkOf } from '../../lib/buyer-links'
import { institutionColumnsOf } from '../../lib/buyer-years'
import type { BuyerProfile } from '../../lib/buyer-model'
import { suppliersCount } from '../../lib/home-format'
import { periodYear, type PeriodChoice } from '../../lib/profile-period'
import { yearThrough } from '../../lib/supplier-links'
import { seasonalityOf } from '../../lib/supplier-model'
import { MonthsGrid, SeasonChart, YearsChart, type TimeView } from '../profile/profile-time-charts'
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
          // Both of the year in progress's bars are sums of its months (`truncatePartYear`).
          partComputed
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
