import type { CompanyProfileModel } from './company-profile-model'
import { yearRowsOf, type YearRow } from './company-years-rows'
import { reportedNumber } from './financial-qualification'

/** How many years stand side by side on a share picture, as on that of an institution. */
const SHOWN_YEARS = 5

export type SharedTurnover = {
  /** The year the picture's figure is of: the last with a turnover, which a later year without one follows as the zero it is. */
  readonly shown: { readonly year: number; readonly turnover: number; readonly publisher: YearRow['publisher'] }
  readonly isLatest: boolean
  /** The years beside one another, the latest filed last; empty when they do not agree with it. */
  readonly compared: readonly YearRow[]
}

/**
 * What a share picture of the company shows of its turnover; null when the latest filed year states none, or no year shown is above zero.
 * One rule for the picture and for the head that describes it.
 */
export function sharedTurnover(model: CompanyProfileModel): SharedTurnover | null {
  const { latest } = model
  const turnover = latest ? reportedNumber(latest, 'turnover') : null
  if (!latest || turnover === null) return null
  // The page's year rows (`yearRowsOf`): typed years and years held only in the IFRS file, so a filed year is no gap.
  const rows = yearRowsOf(model).filter(({ year }) => year <= latest.fiscalYear).slice(-SHOWN_YEARS)
  const compared = rows[rows.length - 1]?.turnover === turnover ? rows : []
  if (turnover !== 0) return { shown: { year: latest.fiscalYear, turnover, publisher: latest.sourceSystem ?? null }, isLatest: true, compared }
  // An earlier year is only shown with the later ones beside it: not where one is negative, which has no column.
  const before = compared.some((row) => (row.turnover ?? 0) < 0) ? [] : compared.filter((row) => (row.turnover ?? 0) > 0)
  const last = before[before.length - 1]
  return last ? { shown: { year: last.year, turnover: last.turnover!, publisher: last.publisher }, isLatest: false, compared } : null
}
