import { t } from '@lingui/core/macro'
import type { CountyTurnoutResponse, PlaceTurnoutResponse, TurnoutDayKey, TurnoutDaysResponse, turnoutRowSchema } from '@/schemas/elections-results'
import type { z } from 'zod'
import { EUROPEAN_2024, PARLIAMENT_2020, PARLIAMENT_2024 } from './parties'
import { LOCAL_2024 } from './mandates'
import { PLACE_KINDS, type PlaceKind } from './races'

/**
 * The Prezență view's figures (owner, 29 November 2026; `docs/design/elections/pages.md`, Turnout rate):
 * - how many voted, every day;
 * - the rate where the API serves it (European, local), or voted ÷ registered where registered is on the same base
 *   (the presidential days, whose rolls track the European one), marked derived;
 * - no parliamentary rate: the Chamber's registered is a wider base;
 * - abroad: votes cast and their share of all votes, never a rate (its registered is 0 or a few thousand).
 */

/** How each day's rate may be had: served by the API, derived on the same base, or not at all. */
const RATE_BASE: Readonly<Record<TurnoutDayKey, 'served' | 'derived' | 'none'>> = {
  c2020: 'none',
  eu2024: 'served',
  lc2024: 'served',
  p2024: 'derived',
  c2024: 'none',
  p2025a: 'derived',
  p2025b: 'derived',
}

/** Each day's occurrence, to read its status (an annulled round) from the events. */
export const TURNOUT_OCCURRENCES: Readonly<Record<TurnoutDayKey, string>> = {
  c2020: PARLIAMENT_2020,
  eu2024: EUROPEAN_2024,
  lc2024: LOCAL_2024,
  p2024: 'ro:presidential:2024:2024-11-24',
  c2024: PARLIAMENT_2024,
  p2025a: 'ro:presidential:2025:2025-05-04',
  p2025b: 'ro:presidential:2025:2025-05-18',
}

/**
 * The days whose round is annulled, as the events named them on 2026-11-29: the mark stands while the events are
 * still loading or fail to load; the page adds any round the events name annulled later.
 */
export const ANNULLED_DAYS: readonly TurnoutDayKey[] = ['p2024']

/** A day as the view names it. */
export const dayLabel = (key: TurnoutDayKey): string =>
  ({
    c2020: t`Parlamentare 2020`,
    eu2024: t`Europarlamentare 2024`,
    lc2024: t`Locale 2024`,
    p2024: t`Prezidențiale 2024, turul 1`,
    c2024: t`Parlamentare 2024`,
    p2025a: t`Prezidențiale 2025, turul 1`,
    p2025b: t`Prezidențiale 2025, turul 2`,
  })[key]

/** A day's ballot date, from its occurrence key (`…:YYYY-MM-DD`). */
export const dayDate = (key: TurnoutDayKey): string => TURNOUT_OCCURRENCES[key].slice(-10)

type TurnoutRow = z.infer<typeof turnoutRowSchema>
type Turnout = { readonly turnout: readonly TurnoutRow[]; readonly participation: { readonly percent: string | null } | null }

const measureOf = (turnout: readonly TurnoutRow[] | undefined, measure: string): number | null => {
  const row = turnout?.find((item) => item.measure === measure)
  return row ? Number(row.value) : null
}

/** The served rate (0–1), or `null`. */
const servedOf = (result: Turnout | null | undefined): number | null => (result?.participation?.percent ? Number(result.participation.percent) / 100 : null)

export type RateKind = 'served' | 'derived'

export type TurnoutDay = {
  readonly key: TurnoutDayKey
  /** How many voted; `null` when the day is not served. */
  readonly voted: number | null
  readonly rate: number | null
  readonly rateKind: RateKind | null
  /** Votes cast abroad and their share of all votes; `null` where none are served (the local elections have no vote abroad). */
  readonly abroad: number | null
  readonly abroadShare: number | null
  /** Whether a count behind the day's figures is not yet verified by the platform. */
  readonly unchecked: boolean
  /** The issue codes on the counts the day's figures use: voted always, registered only where it makes the rate. */
  readonly issues: readonly string[]
}

function dayOf(key: TurnoutDayKey, result: Turnout | null, abroadResult: Turnout | null | undefined): TurnoutDay {
  const voted = measureOf(result?.turnout, 'voted')
  const registered = measureOf(result?.turnout, 'registered')
  // The owner's rule first (29 November 2026): a parliamentary day stays count-only even if a rate is served one day.
  const base = RATE_BASE[key]
  const rate = base === 'served' ? servedOf(result) : base === 'derived' && voted !== null && registered ? voted / registered : null
  const abroad = abroadResult ? measureOf(abroadResult.turnout, 'voted') : null
  const used = (result?.turnout ?? []).filter((row) => row.measure === 'voted' || (row.measure === 'registered' && base === 'derived'))
  return {
    key,
    voted,
    rate,
    rateKind: rate === null ? null : base === 'served' ? 'served' : 'derived',
    abroad,
    abroadShare: abroad !== null && voted ? abroad / voted : null,
    unchecked: used.some((row) => row.status !== 'VERIFIED'),
    issues: [...new Set(used.flatMap((row) => row.issues))],
  }
}

export function turnoutDaysOf(raw: TurnoutDaysResponse): readonly TurnoutDay[] {
  const first = (scopes: { readonly items: readonly Turnout[] }) => scopes.items[0] ?? null
  return [
    dayOf('c2020', raw.c2020, raw.c2020Abroad),
    dayOf('eu2024', raw.eu2024, first(raw.eu2024Abroad)),
    dayOf('lc2024', raw.lc2024, undefined),
    dayOf('p2024', raw.p2024, first(raw.p2024Abroad)),
    dayOf('c2024', raw.c2024, raw.c2024Abroad),
    dayOf('p2025a', raw.p2025a, first(raw.p2025aAbroad)),
    dayOf('p2025b', raw.p2025b, first(raw.p2025bAbroad)),
  ].filter((day) => day.voted !== null)
}

export const COUNTY_DAYS = ['eu2024', 'lc2024', 'p2024', 'p2025a', 'p2025b'] as const
export type CountyDay = (typeof COUNTY_DAYS)[number]

/** Each county's served rate on a day; a county with none is left out (missing, never zero). */
export type CountyRates = Readonly<Record<CountyDay, readonly { readonly code: string; readonly rate: number }[]>> & {
  /** The days with a county count not yet verified by the platform. */
  readonly unchecked: readonly CountyDay[]
}

const uncheckedOf = (items: readonly Turnout[]) => items.some((item) => item.turnout.some((row) => (row.measure === 'voted' || row.measure === 'registered') && row.status !== 'VERIFIED'))

export function countyTurnoutOf(raw: CountyTurnoutResponse): CountyRates {
  const ratesOf = (scopes: CountyTurnoutResponse[CountyDay]) =>
    scopes.items.flatMap((item) => {
      const rate = servedOf(item)
      return item.place.countyCode && rate !== null ? [{ code: item.place.countyCode, rate }] : []
    })
  return {
    eu2024: ratesOf(raw.eu2024),
    lc2024: ratesOf(raw.lc2024),
    p2024: ratesOf(raw.p2024),
    p2025a: ratesOf(raw.p2025a),
    p2025b: ratesOf(raw.p2025b),
    unchecked: COUNTY_DAYS.filter((day) => uncheckedOf(raw[day].items)),
  }
}

/** One locality's Chamber turnout: the rate the API serves, on the Chamber's own base. */
export type PlaceTurnout = { readonly siruta: string; readonly name: string; readonly voted: number; readonly registered: number; readonly rate: number }

export type CountyPlaces = {
  readonly c2020: readonly PlaceTurnout[]
  readonly c2024: readonly PlaceTurnout[]
  /** Whether a locality count is not yet verified by the platform. */
  readonly unchecked: boolean
}

/** A locality counts only with a served rate and both counts: the client never makes a rate the API did not give. */
function placesOf(pages: readonly PlaceTurnoutResponse['c2020'][]): readonly PlaceTurnout[] {
  return pages.flatMap((page) =>
    page.items.flatMap((item) => {
      const voted = measureOf(item.turnout, 'voted')
      const registered = measureOf(item.turnout, 'registered')
      const rate = servedOf(item)
      if (!item.place.sirutaCode || voted === null || !registered || rate === null) return []
      return [{ siruta: item.place.sirutaCode, name: item.place.name, voted, registered, rate }]
    }),
  )
}

export function countyPlacesOf(pages: readonly PlaceTurnoutResponse[]): CountyPlaces {
  return {
    c2020: placesOf(pages.map((page) => page.c2020)),
    c2024: placesOf(pages.map((page) => page.c2024)),
    unchecked: pages.some((page) => uncheckedOf(page.c2020.items) || uncheckedOf(page.c2024.items)),
  }
}

export const RATE_BIN = 0.05

/** The localities by rate in steps of 5 points, over the span the rates cover: `from` is each step's lower edge. */
export function rateBins(places: readonly PlaceTurnout[], lo: number, hi: number): readonly { readonly from: number; readonly count: number }[] {
  const steps = Math.max(1, Math.round((hi - lo) / RATE_BIN))
  const counts = Array.from({ length: steps }, () => 0)
  for (const place of places) {
    const index = Math.min(steps - 1, Math.max(0, Math.floor((place.rate - lo) / RATE_BIN + 1e-9)))
    counts[index] = (counts[index] ?? 0) + 1
  }
  return counts.map((count, index) => ({ from: lo + index * RATE_BIN, count }))
}

/** The span of 5-point steps that holds every rate of the given lists. */
export function rateSpan(...lists: readonly (readonly PlaceTurnout[])[]): readonly [number, number] {
  const rates = lists.flat().map((place) => place.rate)
  if (rates.length === 0) return [0, RATE_BIN]
  const lo = Math.floor(Math.min(...rates) / RATE_BIN + 1e-9) * RATE_BIN
  const hi = Math.max(lo + RATE_BIN, Math.ceil(Math.max(...rates) / RATE_BIN - 1e-9) * RATE_BIN)
  return [lo, hi]
}

/** The rate by type of place: the votes over the registered of each type's localities; a place with no type is counted apart. */
export function ratesByKind(
  places: readonly PlaceTurnout[],
  kindOf: ReadonlyMap<string, string>,
): { readonly kinds: readonly { readonly kind: PlaceKind; readonly rate: number; readonly places: number }[]; readonly unknown: number } {
  const sums = new Map<PlaceKind, { voted: number; registered: number; places: number }>()
  let unknown = 0
  for (const place of places) {
    const kind = kindOf.get(place.siruta)
    if (!kind || !(PLACE_KINDS as readonly string[]).includes(kind)) {
      unknown += 1
      continue
    }
    const was = sums.get(kind as PlaceKind) ?? { voted: 0, registered: 0, places: 0 }
    sums.set(kind as PlaceKind, { voted: was.voted + place.voted, registered: was.registered + place.registered, places: was.places + 1 })
  }
  return {
    kinds: PLACE_KINDS.flatMap((kind) => {
      const sum = sums.get(kind)
      return sum && sum.registered > 0 ? [{ kind, rate: sum.voted / sum.registered, places: sum.places }] : []
    }),
    unknown,
  }
}
