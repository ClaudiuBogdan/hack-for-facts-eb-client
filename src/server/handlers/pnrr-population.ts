import type { PnrrPopulation } from '@/features/pnrr/lib/pnrr-population'
import { BUCHAREST_SECTOR_NATCODES } from '@/features/pnrr/lib/pnrr-uat-assignment'
import { fetchMapPopulation } from '@/lib/api/map-population'
import { createLogger } from '@/lib/logger'
import type { PnrrLiveRelease } from '@/schemas/pnrr-live'
import type { PnrrReleaseModel } from './pnrr-dashboard-release'

/*
 * The population behind the per-resident map: what the site's other maps use,
 * read for the year of the ministry's list and kept with the release model. A
 * failed read is tried again after a cooldown; until then the map says that
 * the population is unavailable, and never uses another one.
 */

/** A new year has no values until they are published: then the newest year that has them. */
const YEARS_TRIED = 3
const READ_TIMEOUT_MS = 15_000
const FAILURE_COOLDOWN_MS = 30_000

const logger = createLogger('pnrr-population')

export type PnrrPopulations = {
  readonly county: PnrrPopulation
  readonly uat: PnrrPopulation
}

type PopulationSlot = {
  value: PnrrPopulations | null
  pending: Promise<PnrrPopulations | null> | null
  failedAt: number
}

const slots = new WeakMap<PnrrReleaseModel, PopulationSlot>()

function listYear(release: PnrrLiveRelease): number {
  const list = release.lanes.find((lane) => lane.lane === 'mipe_projects')?.asOf
  const year = Number(list?.slice(0, 4))
  if (!Number.isInteger(year)) throw new Error('The PNRR project list has no date')
  return year
}

async function readLevel(
  newestYear: number,
  level: 'County' | 'UAT',
  signal: AbortSignal,
): Promise<PnrrPopulation> {
  for (let year = newestYear; year > newestYear - YEARS_TRIED; year--) {
    const byTerritory = new Map<string, number>()
    const years = { sectors: 0, others: 0 }
    for (const { territoryCode, population, metadata } of await fetchMapPopulation(year, level, signal)) {
      if (population === null || !metadata) continue
      byTerritory.set(territoryCode, population)
      const group = BUCHAREST_SECTOR_NATCODES.has(territoryCode) ? 'sectors' : 'others'
      years[group] = Math.max(years[group], metadata.sourceYearMax)
    }
    if (years.others > 0) {
      const sectorsYear = years.sectors > 0 && years.sectors !== years.others ? years.sectors : null
      return { byTerritory, year: years.others, sectorsYear }
    }
  }
  throw new Error(`No population from ${newestYear} back`)
}

/** The population of both map levels, or null while it cannot be read. */
export function readPnrrPopulations(
  model: PnrrReleaseModel,
  now: () => number = Date.now,
): Promise<PnrrPopulations | null> {
  const slot = slots.get(model) ?? { value: null, pending: null, failedAt: Number.NEGATIVE_INFINITY }
  slots.set(model, slot)
  if (slot.value) return Promise.resolve(slot.value)
  if (slot.pending) return slot.pending
  if (now() - slot.failedAt < FAILURE_COOLDOWN_MS) return Promise.resolve(null)

  const read = async (): Promise<PnrrPopulations | null> => {
    try {
      const year = listYear(model.release)
      const signal = AbortSignal.timeout(READ_TIMEOUT_MS)
      const county = await readLevel(year, 'County', signal)
      slot.value = { county, uat: await readLevel(year, 'UAT', signal) }
    } catch (error) {
      slot.failedAt = now()
      logger.warn('PNRR population read failed', {
        releaseId: model.releaseId,
        error: error instanceof Error ? error.message : String(error),
      })
    }
    return slot.value
  }
  slot.pending = read().finally(() => {
    slot.pending = null
  })
  return slot.pending
}
