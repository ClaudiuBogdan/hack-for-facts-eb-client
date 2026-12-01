import { t } from '@lingui/core/macro'
import type { ElectionEvent } from '@/schemas/elections-catalog'
import type { ElectionsAnalyticsView } from '@/schemas/elections-search'
import { ROMANIA_COUNTIES } from '@/lib/territory-counties'
import { stringifyAppSearch } from '@/lib/router-search-codec'
import type { EntitySearchHit } from '@/schemas/entity-search'

/**
 * The `/alegeri` front door's rules, apart from its components (design: `docs/design/elections/pages.md`, front
 * door): the names of the kinds of election, the addresses it links to with every key the target page reads, and
 * where a place found by the head's search opens.
 */

/** The kinds of election, in the order the page lists them. */
export const KINDS = ['presidential', 'parliamentary', 'european', 'local', 'referendum'] as const

export function familyName(family: string): string {
  switch (family) {
    case 'presidential':
      return t`Prezidențiale`
    case 'parliamentary':
      return t`Parlamentare`
    case 'european':
      return t`Europarlamentare`
    case 'local':
      return t`Locale`
    case 'referendum':
      return t`Referendum`
    default:
      return family
  }
}

/** An election's days, oldest first. */
export const daysOf = (event: ElectionEvent) => event.occurrences.slice().sort((a, b) => a.ballotDate.localeCompare(b.ballotDate))

export const isAnnulledEvent = (event: ElectionEvent) => event.occurrences.length > 0 && event.occurrences.every((occurrence) => occurrence.status === 'annulled')

/**
 * The latest ballot day of the newest elections, one per election: the head's „Ultimele alegeri". A round of the
 * president's election is named by its number; a local by-election day or a referendum is one day.
 */
export function latestDays(events: readonly ElectionEvent[], count: number) {
  return events
    .flatMap((event) => {
      const days = daysOf(event)
      const last = days[days.length - 1]
      if (!last) return []
      const round = event.family === 'presidential' && days.length > 1 ? days.length : null
      return [{ event, occurrence: last, round }]
    })
    .sort((a, b) => b.occurrence.ballotDate.localeCompare(a.occurrence.ballotDate))
    .slice(0, count)
}

/** „Prezidențiale 2025, turul 2". */
export function dayName(family: string, year: number, round: number | null): string {
  const base = `${familyName(family)} ${year}`
  return round === null ? base : t`${base}, turul ${round}`
}

/** The election page's own keys, every one written (a child route's search merges over the root's). */
export const EVENT_SEARCH = { data: undefined, functie: undefined, total: undefined, zona: undefined, arie: undefined, judet: undefined, pagina: undefined } as const

/**
 * A view of the analytics page and a section in it, as the page writes its address: every key it reads, the
 * reader's language kept.
 */
export function analyticsSearch(tip?: ElectionsAnalyticsView, dupa?: string) {
  return (previous: Record<string, unknown>) => ({
    ...(typeof previous.lang === 'string' ? { lang: previous.lang } : {}),
    tip,
    dupa,
    judet: undefined,
    alegere: undefined,
    partid: undefined,
    candidat: undefined,
    referendum: undefined,
    an: undefined,
  })
}

/** A county's name as the search index writes it, folded: no diacritics, no case, no „Județul", Bucharest by its name. */
const fold = (name: string) =>
  name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/^judetul\s+/u, '')
    .replace(/^municipiul\s+/u, '')
    .trim()

const COUNTY_BY_NAME = new Map(ROMANIA_COUNTIES.map((county) => [fold(county.nameRo), county.code]))

/**
 * Where a place found by the head's search opens: its place page, through `/alegeri/loc?cui=` (the city hall's CUI
 * joined there to its SIRUTA, so the page carries no table). A place row whose CUI cannot be read opens its county
 * on the Hartă view, or the country's when the county cannot be read either. The field asks for places only, so no
 * row keeps a profile's page.
 */
export function electionsHrefOf(hit: Pick<EntitySearchHit, 'isUat' | 'countyName' | 'href' | 'isExternal'>): string | null {
  if (!hit.isUat) return null
  const cui = hit.isExternal ? undefined : /^\/entities\/(\d{2,10})$/u.exec(hit.href)?.[1]
  if (cui) return `/alegeri/loc${stringifyAppSearch({ cui: Number(cui) })}`
  const code = hit.countyName ? COUNTY_BY_NAME.get(fold(hit.countyName)) : undefined
  return `/alegeri/analize${stringifyAppSearch(code ? { tip: 'harta', judet: code } : { tip: 'harta' })}`
}
