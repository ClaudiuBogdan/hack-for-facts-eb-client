import { z } from 'zod'
import { lazySchema, type LazyOutput } from '@/lib/route-contract'
import { EXPLORER_KEYS } from '@/features/procurement/lib/legacy-links'

// ---------------------------------------------------------------------------
// Front door — /procurement
// ---------------------------------------------------------------------------

/**
 * The front door's choices, each in the URL so a view can be shared: whose
 * money the categories show, whose the buyers and the sellers are ranked by,
 * what the county map is coloured by, and whether the largest contracts are
 * the year's or the newest month's. A value the page does not know is
 * dropped, and the default is never written.
 */
export const PROCUREMENT_HOME_MONEY = ['contracte', 'directe'] as const
export type ProcurementHomeMoney = (typeof PROCUREMENT_HOME_MONEY)[number]

export const PROCUREMENT_HOME_MAP = ['lei', 'contracte'] as const
export type ProcurementHomeMap = (typeof PROCUREMENT_HOME_MAP)[number]

export const PROCUREMENT_HOME_LARGEST = ['an', 'luna'] as const
export type ProcurementHomeLargest = (typeof PROCUREMENT_HOME_LARGEST)[number]

export const PROCUREMENT_HOME_DEFAULTS = {
  indicator: 'lei',
  bani: 'contracte',
  cine: 'contracte',
  mari: 'an',
} as const satisfies Required<ProcurementHomeSearch>

/** Built on first use: the front door's route, which the route tree loads on every page, validates with it. */
export const procurementHomeSearchSchema = lazySchema(() =>
  z
    .object({
      indicator: z.enum(PROCUREMENT_HOME_MAP).optional().catch(undefined),
      bani: z.enum(PROCUREMENT_HOME_MONEY).optional().catch(undefined),
      cine: z.enum(PROCUREMENT_HOME_MONEY).optional().catch(undefined),
      mari: z.enum(PROCUREMENT_HOME_LARGEST).optional().catch(undefined),
    })
    .catch({}),
)

export type ProcurementHomeSearch = LazyOutput<typeof procurementHomeSearchSchema>

/** Old links' choices the page no longer has: always dropped from the address. */
const DROPPED = { firme: undefined, cumparatori: undefined, recente: undefined } as const

/** The page's own keys, the dropped ones included: everything else an old link carries is the explorer's or the site's. */
export const PROCUREMENT_HOME_KEYS: ReadonlySet<string> = new Set(Object.keys({ ...PROCUREMENT_HOME_DEFAULTS, ...DROPPED }))

/**
 * What an old `/procurement` link carried for the explorer, when it carried
 * anything: the whole search less the front door's own choices (the language
 * and the currency travel with it), or null for a front-door link. Read off
 * the keys, not the parsed values — the explorer fills a default period, so a
 * bare link would parse as a choice.
 */
export function explorerSearchOf(raw: Record<string, unknown>): Record<string, unknown> | null {
  if (!Object.keys(raw).some((key) => EXPLORER_KEYS.has(key))) return null
  return Object.fromEntries(Object.entries(raw).filter(([key]) => !PROCUREMENT_HOME_KEYS.has(key)))
}

/**
 * Parsed, with every default left out of the address. The sellers' old choice (`firme`) is the band's own (`cine`) where
 * the address makes none. A dropped key is returned as undefined: the router merges this result over the search it was
 * given, so a key left out would stay in the address.
 */
export function parseProcurementHomeSearch(search: Record<string, unknown>): ProcurementHomeSearch & Partial<typeof DROPPED> {
  const parsed = procurementHomeSearchSchema.parse(search.cine === undefined ? { ...search, cine: search.firme } : search)
  const chosen = Object.fromEntries(
    Object.entries(parsed).filter(
      ([key, value]) => value !== undefined && PROCUREMENT_HOME_DEFAULTS[key as keyof ProcurementHomeSearch] !== value,
    ),
  ) as ProcurementHomeSearch
  return { ...chosen, ...DROPPED }
}
