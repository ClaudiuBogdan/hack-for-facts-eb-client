import type { ElectionUatTable } from '@/schemas/election-uat-table'
import { t } from '@lingui/core/macro'
import { z } from 'zod'
import { countyTurnoutSchema, turnoutSchema, turnoutScopesSchema, type CountyTurnoutResponse, type PlaceTurnoutResponse, type TurnoutDaysResponse, type turnoutRowSchema } from '@/schemas/elections-results'
import { placeName } from './display-name'
import { PLACE_KINDS, type PlaceKind } from './races'
import { COUNTY_DAYS, TURNOUT_DAY_SPECS, type TurnoutDayKey } from './turnout-days'

export { ANNULLED_DAYS, COUNTY_DAYS, dayDate, dayLabel, familyLabel, specOf, TURNOUT_DAY_SPECS, type TurnoutDayKey } from './turnout-days'

/**
 * The Prezență view's figures (owner, 29 November 2026; `docs/design/elections/pages.md`, Turnout rate and History
 * scope), every national ballot day 1990–2025:
 * - a rate only where the API serves one (`participation`); the client never divides two counts itself;
 * - otherwise the counts the source gives (who voted, who is on the lists), each with what it counts: a roll of the
 *   lists inside Romania beside votes that take in abroad, a protocol's total of several lists, postal envelopes;
 * - abroad: votes cast and their share of all votes, never a rate (its registered is 0 or a few thousand).
 */

/** The days read's schema: each day under its key, its votes abroad under `<key>Abroad` (keys built from the day list). */
export const turnoutDaysResponseSchema = z.object(
  Object.fromEntries(
    TURNOUT_DAY_SPECS.flatMap((spec) => [
      [spec.key, turnoutSchema.nullable()] as const,
      ...(spec.abroad === 'scope' ? [[`${spec.key}Abroad`, turnoutScopesSchema] as const] : spec.abroad === 'contest' ? [[`${spec.key}Abroad`, turnoutSchema.nullable()] as const] : []),
    ]),
  ),
) as unknown as z.ZodType<TurnoutDaysResponse>

/** The county read's schema: each county-map day's counties under its key. */
export const countyTurnoutResponseSchema = z.object(Object.fromEntries(COUNTY_DAYS.map((key) => [key, countyTurnoutSchema] as const))) as unknown as z.ZodType<CountyTurnoutResponse>

type TurnoutRow = z.infer<typeof turnoutRowSchema>
type Turnout = { readonly turnout: readonly TurnoutRow[]; readonly participation: { readonly percent: string | null } | null }

const measureOf = (turnout: readonly TurnoutRow[] | undefined, measure: string): number | null => {
  const row = turnout?.find((item) => item.measure === measure)
  return row ? Number(row.value) : null
}

/** The served rate (0–1), or `null`. */
const servedOf = (result: Turnout | null | undefined): number | null => (result?.participation?.percent ? Number(result.participation.percent) / 100 : null)

/** What the source says its two counts take in, where that keeps them from making a rate. */
export type CountsNote = 'protocol-lists' | 'domestic-roll' | 'supplementary' | 'postal'

/** The distinct notes of many rows, in the order the notes are listed. */
export const distinctNotes = (lists: readonly (readonly CountsNote[])[]): readonly CountsNote[] => {
  const found = new Set(lists.flat())
  return (['protocol-lists', 'domestic-roll', 'supplementary', 'postal'] as const).filter((note) => found.has(note))
}

/** The notes on who voted and who is on the lists, read from the counts' issue codes and their reach abroad. */
export function countsNotesOf(turnout: readonly TurnoutRow[] | undefined): readonly CountsNote[] {
  const registered = turnout?.find((row) => row.measure === 'registered')
  const voted = turnout?.find((row) => row.measure === 'voted')
  return [
    ...(registered?.issues.includes('PROTOCOL_LIST_TOTAL') ? (['protocol-lists'] as const) : []),
    ...(registered?.includesDiaspora === false && voted?.includesDiaspora === true ? (['domestic-roll'] as const) : []),
    ...(voted?.issues.includes('TURNOUT_INCLUDES_SUPPLEMENTARY_VOTERS') ? (['supplementary'] as const) : []),
    ...(voted?.issues.includes('POSTAL_VOTED_ENVELOPES') ? (['postal'] as const) : []),
  ]
}

/** A note as the view says it; the first three in the election page's own words. */
export const countsNoteText = (note: CountsNote): string =>
  ({
    'protocol-lists': t`Formularul însumează mai multe liste, inclusiv rubrica pentru listele suplimentare. Totalul nu stabilește singur electoratul dinaintea votării.`,
    'domestic-roll': t`Registrul cuprinde listele din țară. Participanții includ și alegătorii care au votat în străinătate.`,
    supplementary: t`Participanții includ și alegători care au votat pe alte liste decât lista permanentă a zonei.`,
    postal: t`Participanții includ și plicurile votului prin corespondență.`,
  })[note]

/** The notes of many places, once each, in the order they are listed. */
const notesOfAll = (items: readonly Turnout[]): readonly CountsNote[] => {
  const found = new Set(items.flatMap((item) => countsNotesOf(item.turnout)))
  return (['protocol-lists', 'domestic-roll', 'supplementary', 'postal'] as const).filter((note) => found.has(note))
}

export type TurnoutDay = {
  readonly key: TurnoutDayKey
  /** How many voted; `null` when not served (a day stays while either count is served). */
  readonly voted: number | null
  /** Who is on the lists, as the source counts them; `null` when not served. */
  readonly registered: number | null
  /** The rate the API serves; `null` where it serves none. */
  readonly rate: number | null
  /** What the two counts take in, where the source says. */
  readonly notes: readonly CountsNote[]
  /** Votes cast abroad and their share of all votes; `null` where none are served (the local elections have no vote abroad). */
  readonly abroad: number | null
  readonly abroadShare: number | null
  /** Whether a national count behind the day's figures is not yet verified by the platform. */
  readonly unchecked: boolean
  /** Whether the count of votes abroad is not yet verified by the platform: said apart, as the abroad figure's own. */
  readonly abroadUnchecked: boolean
  /** The issue codes on the two counts the day shows. */
  readonly issues: readonly string[]
}

function dayOf(key: TurnoutDayKey, result: Turnout | null, abroadResult: Turnout | null | undefined): TurnoutDay {
  const voted = measureOf(result?.turnout, 'voted')
  const abroad = abroadResult ? measureOf(abroadResult.turnout, 'voted') : null
  const used = (result?.turnout ?? []).filter((row) => row.measure === 'voted' || row.measure === 'registered')
  return {
    key,
    voted,
    registered: measureOf(result?.turnout, 'registered'),
    rate: servedOf(result),
    notes: countsNotesOf(result?.turnout),
    abroad,
    abroadShare: abroad !== null && voted ? abroad / voted : null,
    unchecked: used.some((row) => row.status !== 'VERIFIED'),
    abroadUnchecked: Boolean(abroadResult?.turnout.some((row) => row.measure === 'voted' && row.status !== 'VERIFIED')),
    issues: [...new Set(used.flatMap((row) => row.issues))],
  }
}

type Scopes = { readonly total: number; readonly items: readonly Turnout[] }
const isScopes = (value: unknown): value is Scopes => typeof value === 'object' && value !== null && 'items' in value

/** Every day the read serves, in date order; a day with neither count is left out (not served, never zero). */
export function turnoutDaysOf(raw: TurnoutDaysResponse): readonly TurnoutDay[] {
  return TURNOUT_DAY_SPECS.flatMap((spec) => {
    const national = raw[spec.key]
    const abroad = raw[`${spec.key}Abroad`]
    const abroadResult = spec.abroad === null ? undefined : isScopes(abroad) ? (abroad.items[0] ?? null) : ((abroad as Turnout | null | undefined) ?? null)
    const day = dayOf(spec.key, isScopes(national) ? null : (national ?? null), abroadResult)
    return day.voted !== null || day.registered !== null ? [day] : []
  })
}

export type CountyDay = TurnoutDayKey

/** A county's two counts on a day; either may be missing (never zero). */
export type CountyCounts = { readonly code: string; readonly voted: number | null; readonly registered: number | null }

/** A county day: the served rates (the map), every county's counts (the table where no rate is served), their notes. */
export type CountyDayTurnout = {
  /** Each county's served rate; a county with none is left out (missing, never zero). */
  readonly rates: readonly { readonly code: string; readonly rate: number }[]
  readonly counts: readonly CountyCounts[]
  readonly notes: readonly CountsNote[]
}

export type CountyTurnout = {
  readonly issues?: readonly string[]
  /** Each county-map day, by its key. */
  readonly days: Readonly<Record<CountyDay, CountyDayTurnout>>
  /** The days with a county count not yet verified by the platform. */
  readonly unchecked: readonly CountyDay[]
}

const countIssues = (items: readonly Turnout[]) => [...new Set(items.flatMap(item => item.turnout.filter(row => row.measure === 'registered' || row.measure === 'voted').flatMap(row => row.issues)))]

const uncheckedOf = (items: readonly Turnout[]) => items.some((item) => item.turnout.some((row) => (row.measure === 'voted' || row.measure === 'registered') && row.status !== 'VERIFIED'))

function countyDayOf(scopes: CountyTurnoutResponse[string]): CountyDayTurnout {
  const counties = scopes.items.filter((item) => item.place.countyCode)
  return {
    rates: counties.flatMap((item) => {
      const rate = servedOf(item)
      return rate !== null ? [{ code: item.place.countyCode ?? '', rate }] : []
    }),
    counts: counties.flatMap((item) => {
      const voted = measureOf(item.turnout, 'voted')
      const registered = measureOf(item.turnout, 'registered')
      return voted === null && registered === null ? [] : [{ code: item.place.countyCode ?? '', voted, registered }]
    }),
    notes: notesOfAll(counties),
  }
}

export function countyTurnoutOf(raw: CountyTurnoutResponse): CountyTurnout {
  const served = COUNTY_DAYS.filter((day) => raw[day] !== undefined)
  return {
    issues: [...new Set(served.flatMap(day => countIssues(raw[day].items)))],
    days: Object.fromEntries(served.map((day) => [day, countyDayOf(raw[day] as CountyTurnoutResponse[string])])),
    unchecked: served.filter((day) => uncheckedOf((raw[day] as CountyTurnoutResponse[string]).items)),
  }
}

/** One locality at the Chamber: its two counts (either may be missing) and the rate the API serves, if any. */
export type PlaceTurnout = { readonly siruta: string; readonly name: string; readonly voted: number | null; readonly registered: number | null; readonly rate: number | null }
/** A locality with a served rate: the only kind the rankings, the steps and the rate by type use. */
export type RatedPlace = PlaceTurnout & { readonly voted: number; readonly registered: number; readonly rate: number }

export const ratedOf = (places: readonly PlaceTurnout[]): readonly RatedPlace[] =>
  places.filter((place): place is RatedPlace => place.rate !== null && place.voted !== null && place.registered !== null && place.registered > 0)

export type CountyPlaces = {
  readonly issues?: readonly string[]
  readonly c2020: readonly PlaceTurnout[]
  readonly c2024: readonly PlaceTurnout[]
  /** What the localities' counts take in, where the source says. */
  readonly notes: readonly CountsNote[]
  /** Whether a locality count is not yet verified by the platform. */
  readonly unchecked: boolean
}

/** Every locality with a count stays, a rate or not: the client never makes a rate the API did not give. */
function placesOf(pages: readonly PlaceTurnoutResponse['c2020'][]): readonly PlaceTurnout[] {
  return pages.flatMap((page) =>
    page.items.flatMap((item) => {
      const voted = measureOf(item.turnout, 'voted')
      const registered = measureOf(item.turnout, 'registered')
      if (!item.place.sirutaCode || (voted === null && registered === null)) return []
      return [{ siruta: item.place.sirutaCode, name: placeName(item.place.name), voted, registered, rate: servedOf(item) }]
    }),
  )
}

export function countyPlacesOf(pages: readonly PlaceTurnoutResponse[]): CountyPlaces {
  return {
    issues: countIssues(pages.flatMap(page => [...page.c2020.items, ...page.c2024.items])),
    c2020: placesOf(pages.map((page) => page.c2020)),
    c2024: placesOf(pages.map((page) => page.c2024)),
    notes: notesOfAll(pages.flatMap((page) => [...page.c2020.items, ...page.c2024.items])),
    unchecked: pages.some((page) => uncheckedOf(page.c2020.items) || uncheckedOf(page.c2024.items)),
  }
}

/** Preserve the per-column quality override when reducing a table to the existing turnout figures. */
export function tableTurnoutOf(before: ElectionUatTable, after: ElectionUatTable): CountyPlaces {
  function scopes(table: ElectionUatTable) {
    const defaults = new Map(table.qualityDefaults.map((q) => [q.column, q]))
    const overrides = new Map(table.qualityExceptions.map(({ placeIndex, quality }) => [`${placeIndex}:${quality.column}`, quality]))
    return { total: table.siruta.length, hasMore: false, items: table.siruta.map((sirutaCode, i) => ({
      place: { sirutaCode, name: table.name[i] },
      participation: { percent: table.participationPercent[i] },
      turnout: (['registered', 'voted'] as const).flatMap((measure) => {
        const value = table[measure][i]
        const quality = overrides.get(`${i}:${measure}`) ?? defaults.get(measure)
        return value == null ? [] : [{ measure, value, status: quality?.status ?? 'UNCHECKED', issues: quality?.issues ?? [], includesDiaspora: null }]
      }),
    })) }
  }
  return countyPlacesOf([{ c2020: scopes(before), c2024: scopes(after) }])
}

export const RATE_BIN = 0.05

/** The localities by rate in steps of 5 points, over the span the rates cover: `from` is each step's lower edge. */
export function rateBins(places: readonly RatedPlace[], lo: number, hi: number): readonly { readonly from: number; readonly count: number }[] {
  const steps = Math.max(1, Math.round((hi - lo) / RATE_BIN))
  const counts = Array.from({ length: steps }, () => 0)
  for (const place of places) {
    const index = Math.min(steps - 1, Math.max(0, Math.floor((place.rate - lo) / RATE_BIN + 1e-9)))
    counts[index] = (counts[index] ?? 0) + 1
  }
  return counts.map((count, index) => ({ from: lo + index * RATE_BIN, count }))
}

/** The span of 5-point steps that holds every rate of the given lists. */
export function rateSpan(...lists: readonly (readonly RatedPlace[])[]): readonly [number, number] {
  const rates = lists.flat().map((place) => place.rate)
  if (rates.length === 0) return [0, RATE_BIN]
  const lo = Math.floor(Math.min(...rates) / RATE_BIN + 1e-9) * RATE_BIN
  const hi = Math.max(lo + RATE_BIN, Math.ceil(Math.max(...rates) / RATE_BIN - 1e-9) * RATE_BIN)
  return [lo, hi]
}

/**
 * The served rates by type of place: each type's lowest and highest served rate and how many localities carry one.
 * Only rates the API served, never one made from the counts; a place with no type is counted apart.
 */
export function servedRangesByKind(
  places: readonly RatedPlace[],
  kindOf: ReadonlyMap<string, string>,
): { readonly kinds: readonly { readonly kind: PlaceKind; readonly low: number; readonly high: number; readonly places: number }[]; readonly unknown: number } {
  const ranges = new Map<PlaceKind, { low: number; high: number; places: number }>()
  let unknown = 0
  for (const place of places) {
    const kind = kindOf.get(place.siruta)
    if (!kind || !(PLACE_KINDS as readonly string[]).includes(kind)) {
      unknown += 1
      continue
    }
    const was = ranges.get(kind as PlaceKind)
    ranges.set(kind as PlaceKind, was ? { low: Math.min(was.low, place.rate), high: Math.max(was.high, place.rate), places: was.places + 1 } : { low: place.rate, high: place.rate, places: 1 })
  }
  return {
    kinds: PLACE_KINDS.flatMap((kind) => {
      const range = ranges.get(kind)
      return range ? [{ kind, ...range }] : []
    }),
    unknown,
  }
}

/** Which count a note qualifies: the roll (who is on the lists) or the attendance (who voted). */
export const NOTE_COUNT: Readonly<Record<CountsNote, 'registered' | 'voted'>> = {
  'protocol-lists': 'registered',
  'domestic-roll': 'registered',
  supplementary: 'voted',
  postal: 'voted',
}
