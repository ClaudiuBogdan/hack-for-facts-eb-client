import { useQueryClient } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { datasetQueryOptions } from '../data'
import type { Filters, Loaded } from '../series'
import { openingRange, yearSpan, type YearRange } from './periods'
import { GEO, isPeer } from './read'

export type View = 'chart' | 'map'

/** What the address can hold. `dims` is one object, so no dimension can take the name of another parameter. */
interface Choice {
  readonly dims?: Filters
  readonly from?: number
  readonly to?: number
  readonly period?: string
  /** The place compared with `dims.geo`. The EU comparison uses the same name. */
  readonly peer?: string
  readonly view?: 'map'
}

const MAX_CODE = 128

const isText = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= MAX_CODE

/** The pins that name a dimension of this dataset. Whether the code exists is the API's answer. */
function readPins(value: unknown, dataset: Loaded): { readonly pins: Filters; readonly isInvalid: boolean } {
  if (value === undefined) return { pins: {}, isInvalid: false }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return { pins: {}, isInvalid: true }
  const entries = Object.entries(value)
  const known = entries.filter(
    (entry): entry is [string, string] => isText(entry[1]) && dataset.axes.some(({ axis }) => axis === entry[0])
  )
  return { pins: Object.fromEntries(known), isInvalid: known.length < entries.length }
}

/** `from` and `to` are whole years: the API finds the months, quarters or days inside them. */
function readRange(search: Readonly<Record<string, unknown>>, dataset: Loaded) {
  const { from, to } = search
  if (from === undefined && to === undefined) return { range: openingRange(dataset), isInvalid: false }
  const span = yearSpan(dataset)
  const read = (value: unknown): number | undefined => {
    const text = typeof value === 'number' || typeof value === 'string' ? String(value) : ''
    const year = /^\d{4}$/u.test(text) ? Number(text) : undefined
    return year !== undefined && span !== null && year >= span.first && year <= span.last ? year : undefined
  }
  const range: YearRange = { from: read(from), to: read(to) }
  const isReversed = range.from !== undefined && range.to !== undefined && range.from > range.to
  const isInvalid =
    isReversed || (from !== undefined && range.from === undefined) || (to !== undefined && range.to === undefined)
  return { range: isInvalid ? openingRange(dataset) : range, isInvalid }
}

/** The router reads `2024` as a number. */
function readPeriod(value: unknown): string | undefined {
  if (typeof value === 'number') return String(value)
  return isText(value) ? value : undefined
}

/**
 * The address holds the choice (`dims`, `from`, `to`, `period`, `peer`, `view`) and is never written on load:
 * without `dims` the page opens on a series it chooses, and the first choice of a code or of years writes all its codes.
 * The release is chosen by the route, so a choice here keeps its pin.
 */
export function useSelection(dataset: Loaded) {
  const search = useSearch({ strict: false }) as Readonly<Record<string, unknown>>
  const navigate = useNavigate()
  const client = useQueryClient()
  const { pins, isInvalid: hasInvalidPins } = readPins(search.dims, dataset)
  const { range, isInvalid: hasInvalidRange } = readRange(search, dataset)
  const period = readPeriod(search.period)
  const askedPeer = isText(search.peer) && isPeer(search.peer) ? search.peer : undefined
  // A place is not compared with itself.
  const peer = askedPeer === pins[GEO] ? undefined : askedPeer

  const go = (next: Choice, replace: boolean) => {
    // The first choice pins the version shown. It is already here, so the page must not load it again under the reader.
    const { queryKey } = datasetQueryOptions(dataset)
    if (client.getQueryData(queryKey) === undefined) client.setQueryData(queryKey, dataset)
    void navigate({
      to: '.',
      search: (previous: Record<string, unknown>) => ({
        ...previous,
        publication: dataset.publication,
        snapshot: dataset.snapshot,
        ...next,
      }),
      // The way back to the search results stays.
      state: ({ eurostatQuery }) => ({ eurostatQuery }),
      replace,
      resetScroll: false,
    })
  }

  return {
    pins,
    range,
    /** The period the address asks for, even one the series does not have. */
    period,
    /** The place to compare with, even one without this series; undefined while it follows the default. */
    peer,
    view: (search.view === 'map' ? 'map' : 'chart') as View,
    isInvalid:
      hasInvalidPins ||
      hasInvalidRange ||
      (search.period !== undefined && period === undefined) ||
      (search.peer !== undefined && peer === undefined) ||
      (search.view !== undefined && search.view !== 'map' && search.view !== 'chart'),
    /** The address asks for something other than what the page opens on. */
    hasChoice: search.dims !== undefined || search.from !== undefined || search.to !== undefined,
    /** Another series is a new page to go back from. It keeps the peer, unless that is now the place shown. */
    setDims: (dims: Filters) => go(dims[GEO] === askedPeer ? { dims, peer: undefined } : { dims }, false),
    /** Other years of the series shown: without its codes, the page could choose another one for them. */
    setRange: ({ from, to }: YearRange, dims: Filters) =>
      go({ dims: Object.keys(dims).length > 0 ? dims : undefined, from, to, period: undefined }, false),
    setPeriod: (next: string) => go({ period: next }, true),
    /** Adjusts the series in view, like the period. Undefined goes back to the default. */
    setPeer: (next: string | undefined) => go({ peer: next }, true),
    setView: (next: View) => go({ view: next === 'map' ? 'map' : undefined }, false),
    /** Writes what is shown over a link that could not be used whole. */
    repair: (dims: Filters | undefined) =>
      go(
        {
          dims,
          from: range.from,
          to: range.to,
          period: undefined,
          peer: dims?.[GEO] === peer ? undefined : peer,
          view: undefined,
        },
        true
      ),
    /** Back to what the page opens on. */
    reset: () =>
      go(
        { dims: undefined, from: undefined, to: undefined, period: undefined, peer: undefined, view: undefined },
        false
      ),
  }
}

export type Selection = ReturnType<typeof useSelection>
