import { t } from '@lingui/core/macro'
import { institutionsCount } from '../../lib/home-format'
import { DIRECT_COMPARABLE_FROM } from '../../lib/home-model'
import { periodYear, type PeriodChoice } from '../../lib/profile-period'
import { contractHistoryWhole, countedYearsOf, seasonalityOf, type SupplierView } from '../../lib/supplier-model'
import type { ProcurementSupplierSalesView } from '@/schemas/procurement-supplier'
import { MonthsGrid, SeasonChart, TimeToggle, YearsChart, type YearColumn, type YearsChartText } from '../profile/profile-time-charts'
import { linkCodeOf, analyticsLinkOf, yearThrough } from '../../lib/supplier-links'
import { awardsCount, uncountedYearsText } from '../../lib/supplier-text'
import { EMPTY_CLASS } from './supplier-parts'

/**
 * The firm's sales to the state over time, as one figure with two views.
 *
 * „Pe ani": two panels that share the years and nothing else, as the company
 * profile's chart — direct purchases in lei above (one scale), contract
 * awards as a count below (its own, shorter). A year whose awards are not
 * published, or not counted here, is hatched, never drawn as none. A column is a button that makes
 * its year the page's; pointing at it reads the year in a tooltip.
 *
 * „Pe luni": the same direct purchases as a year × month grid, shaded by the
 * money — when in the year the firm sells. Months after SEAP's cutoff are
 * left open, not drawn as a collapse.
 *
 * Under either, the firm's typical year: each month's share of a year's
 * money, averaged over the complete years.
 *
 * Both views carry their figures as a table for assistive technology.
 */

export type SalesView = ProcurementSupplierSalesView

function columnsOf(view: SupplierView): readonly YearColumn[] {
  const last = Math.max(view.partYear ?? view.latest, periodYear(view.period) ?? 0)
  const direct = new Map(view.directYears.map((point) => [point.year, point]))
  const contracts = new Map(countedYearsOf(view).map((point) => [point.year, point.count]))
  const buyers = new Map((view.buyersByYear ?? []).map((point) => [point.year, point.count]))
  return Array.from({ length: Math.max(0, last - DIRECT_COMPARABLE_FROM + 1) }, (_, index) => {
    const year = DIRECT_COMPARABLE_FROM + index
    return {
      year,
      value: direct.get(year)?.value ?? null,
      count: direct.get(year)?.count ?? null,
      contracts: contracts.get(year) ?? null,
      parties: buyers.get(year) ?? null,
      part: year > view.latest,
      published: true,
    }
  })
}

export function SalesFigure({ view, mode, onChoice }: { readonly view: SupplierView; readonly mode: SalesView; readonly onChoice: (choice: PeriodChoice) => void }) {
  const columns = columnsOf(view)
  const hasDirect = columns.some((column) => (column.value ?? 0) > 0 || (column.count ?? 0) > 0)
  const hasContracts = columns.some((column) => (column.contracts ?? 0) > 0)
  if (!hasDirect && !hasContracts) {
    return (
      <p className={EMPTY_CLASS}>
        {/* „No sale" only when every year's contracts were counted: a year not counted may hold one. */}
        {!contractHistoryWhole(view) ? t`Nicio achiziție directă din ${DIRECT_COMPARABLE_FROM} încoace.` : t`Nicio vânzare către stat din ${DIRECT_COMPARABLE_FROM} încoace.`}
      </p>
    )
  }
  // The firm's typical year stands under either view: the years say how much, it says when.
  const season = hasDirect ? seasonalityOf(view.directMonths, view.latest, view.cutoff.direct) : null
  return (
    <>
      {mode === 'luni' && hasDirect ? (
        <MonthsGrid
          months={view.directMonths}
          cutoff={view.cutoff.direct}
          lastYear={view.partYear ?? view.latest}
          picked={periodYear(view.period)}
          period={view.period}
          caption={t`Achizițiile directe de la firmă, pe ani și luni, lei fără TVA`}
          yearLink={(year) => analyticsLinkOf({ tip: 'directe', furnizor: linkCodeOf(view), period: yearThrough(year, view.cutoff.direct), dupa: 'luna' })}
          yearHint={(year) => t`achizițiile directe de la firmă din ${year}, lună de lună, în analiză`}
        />
      ) : (
        <YearsChart
          columns={columns}
          picked={periodYear(view.period)}
          hasDirect={hasDirect}
          partYear={view.partYear}
          through={view.cutoff.direct}
          text={yearsText(view, columns)}
          // Each year's direct purchases are a sum of months; the contracts' bar is the API's own count for the period.
          allComputed={hasDirect}
          onChoice={onChoice}
        />
      )}
      {season ? (
        <SeasonChart
          season={season}
          caption={t`Anul obișnuit al firmei: partea fiecărei luni din banii unui an`}
          note={(span) => t`Media anilor compleți ${span}; fiecare an cântărește la fel, oricât a vândut firma în el.`}
        />
      ) : null}
    </>
  )
}

/** The years or the months: the profile's own toggle. */
export const SalesToggle = TimeToggle

/** The chart's words for a firm: the awards it won, the institutions that bought from it. */
function yearsText(view: SupplierView, columns: readonly YearColumn[]): YearsChartText {
  // Why a year has no award count: not published or not counted here; a read that failed, is off or still runs left them all unread.
  const awardsRead = view.awardsState === 'ready' || view.awardsState === 'before-floor'
  const uncounted = uncountedYearsText(
    view,
    columns.filter((column) => column.contracts === null).map((column) => column.year),
  )
  return {
    contractsLegend: t`Contracte și acorduri-cadru câștigate, număr`,
    contractsText: awardsCount,
    contractsHead: t`Contracte și acorduri-cadru`,
    unknownText: awardsRead ? uncounted : view.awardsState === 'pending' ? t`contractele se încarcă` : t`contractele nu pot fi citite acum`,
    unknownShort: awardsRead ? uncounted : t`contracte necitite`,
    partiesHead: t`Instituții cliente`,
    partiesTip: (count) => t`${institutionsCount(count)} au cumpărat direct`,
    caption: t`Vânzările firmei către stat, pe ani`,
  }
}
