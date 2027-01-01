export type MetricId = 'B9' | 'GD' | 'TE' | 'TR' | 'GF09' | 'GF07' | 'GF10' | 'GF02' | 'AROPE' | 'UNE' | 'PPS'

export type Observation = {
  readonly geo: string
  readonly year: number
  /** `null` means Eurostat published no value. Zero is a real value. */
  readonly value: number | null
  /** Eurostat status codes, possibly combined (`b`, `p`, `bp`); empty when unflagged. */
  readonly flag: string
}

export type Series = {
  readonly id: MetricId
  /** Lowercase dataset code, e.g. `gov_10dd_edpt1`. */
  readonly code: string
  /** ISO 8601 time of Eurostat's last data update. */
  readonly updated: string
  /** ISO 8601 date (`YYYY-MM-DD`, UTC) when the response was retrieved. */
  readonly retrieved: string
  /** The API request these observations came from. It answers with current data, so a later revision can differ. */
  readonly url: string
  readonly observations: readonly Observation[]
}

/** Eurostat codes: Greece is `EL`, not `GR`. */
export const MEMBERS: readonly string[] = [
  'AT',
  'BE',
  'BG',
  'CY',
  'CZ',
  'DE',
  'DK',
  'EE',
  'EL',
  'ES',
  'FI',
  'FR',
  'HR',
  'HU',
  'IE',
  'IT',
  'LT',
  'LU',
  'LV',
  'MT',
  'NL',
  'PL',
  'PT',
  'RO',
  'SE',
  'SI',
  'SK',
]

export const EU = 'EU27_2020'

const HOME = 'RO'

export function getPoint(series: Pick<Series, 'observations'>, geo: string, year: number): Observation {
  return (
    series.observations.find((point) => point.geo === geo && point.year === year) ?? {
      geo,
      year,
      value: null,
      flag: '',
    }
  )
}

export function getYears(series: Series): readonly number[] {
  return [...new Set(series.observations.map((point) => point.year))].sort((a, b) => a - b)
}

/** Latest year with a value for both Romania and `peer`, else the latest year in the series. */
export function latestCommonYear(series: Series, peer: string): number {
  const years = getYears(series)
  const common = years.filter((year) => [HOME, peer].every((geo) => getPoint(series, geo, year).value !== null))
  return Math.max(...(common.length > 0 ? common : years))
}
