import { EU, MEMBERS, type MetricId } from '../model'

const API = 'https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/'

export const FIRST_YEAR = 2015

type Codes = Readonly<Record<string, string | readonly string[]>>

/** One metric inside one Eurostat request. A request may carry several metrics. */
export type SeriesSource = {
  readonly id: MetricId
  readonly code: string
  readonly filters: Codes
  /** Single-code dimensions the dataset adds by itself: checked, never sent. */
  readonly implied?: Codes
  /** The code of this metric on each dimension that holds several. */
  readonly pick?: Readonly<Record<string, string>>
}

const COMMON: Codes = { freq: 'A', geo: [...MEMBERS, EU] }

const toList = (codes: string | readonly string[]): readonly string[] =>
  typeof codes === 'string' ? [codes] : codes

export function sourceUrl({ code, filters }: SeriesSource): string {
  const query: Codes = {
    ...filters,
    ...COMMON,
    lang: 'EN',
    sinceTimePeriod: String(FIRST_YEAR),
  }
  const params = new URLSearchParams()
  for (const [name, codes] of Object.entries(query)) {
    for (const item of [...toList(codes)].sort()) params.append(name, item)
  }
  params.sort()
  return `${API}${code}?${params}`
}

/** Every dimension the response must have, with its exact codes. `time` is open-ended. */
export function expectedAxes({
  filters,
  implied,
}: SeriesSource): Readonly<Record<string, readonly string[]>> {
  const axes: Codes = { ...filters, ...implied, ...COMMON }
  return Object.fromEntries(Object.entries(axes).map(([name, codes]) => [name, toList(codes)]))
}
