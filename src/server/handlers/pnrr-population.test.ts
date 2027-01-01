import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchMapPopulation, type MapPopulationCell } from '@/lib/api/map-population'
import { makeFixtureRelease } from '@/features/pnrr/lib/pnrr-api-snapshot.fixture'
import type { PnrrReleaseModel } from './pnrr-dashboard-release'
import { readPnrrPopulations } from './pnrr-population'

vi.mock('@/lib/api/map-population', () => ({ fetchMapPopulation: vi.fn() }))

const cell = (territoryCode: string, population: number | null, sourceYear = 2026): MapPopulationCell => ({
  territoryCode,
  territoryId: 1,
  year: 2026,
  population,
  metadata:
    population === null
      ? null
      : { sourceYearMin: sourceYear, sourceYearMax: sourceYear, maxCarryAge: 0, carriedCount: 0, provisionalCount: 0, sourceUrl: null },
})

const COUNTIES = [cell('B', 2_108_049), cell('IF', 547_872)]
const LOCALITIES = [cell('143450', 160_000), cell('179141', 264_698, 2025)]

// The fixture's list is of 15 October 2026.
const newModel = () => ({ releaseId: 'r', release: makeFixtureRelease() }) as unknown as PnrrReleaseModel

let now = 0
const read = (model: PnrrReleaseModel) => readPnrrPopulations(model, () => now)

describe('the population of the per-resident map', () => {
  beforeEach(() => {
    now = 0
    vi.mocked(fetchMapPopulation).mockReset()
    vi.mocked(fetchMapPopulation).mockImplementation(async (_year, level) => (level === 'County' ? COUNTIES : LOCALITIES))
  })

  it('is read once for both levels, for the year of the list, with the years the values come from', async () => {
    const model = newModel()
    const [first, second] = await Promise.all([read(model), read(model)])

    expect(second).toBe(first)
    expect(await read(model)).toBe(first)
    expect(vi.mocked(fetchMapPopulation).mock.calls.map(([year, level]) => [year, level])).toEqual([
      [2026, 'County'],
      [2026, 'UAT'],
    ])
    expect(first?.county.byTerritory.get('IF')).toBe(547_872)
    expect(first?.county).toMatchObject({ year: 2026, sectorsYear: null })
    expect(first?.uat).toMatchObject({ year: 2026, sectorsYear: 2025 })
  })

  it('takes the newest year that has values, and names that one', async () => {
    vi.mocked(fetchMapPopulation).mockImplementation(async (year, level) => {
      if (year === 2026) return [cell('B', null), cell('IF', null)]
      return level === 'County' ? [cell('B', 2_100_000, 2025)] : [cell('143450', 159_000, 2025), cell('179141', 260_000, 2025)]
    })

    const populations = await read(newModel())
    expect(populations?.county).toMatchObject({ year: 2025, sectorsYear: null })
    expect(populations?.uat).toMatchObject({ year: 2025, sectorsYear: null })
  })

  it('is missing after a failed read, and is read again after a pause', async () => {
    const model = newModel()
    vi.mocked(fetchMapPopulation).mockRejectedValueOnce(new Error('down'))

    expect(await read(model)).toBeNull()
    expect(await read(model)).toBeNull()
    expect(fetchMapPopulation).toHaveBeenCalledTimes(1)

    now = 31_000
    expect((await read(model))?.county.byTerritory.size).toBe(2)
  })

  it('is read again after a pause also when the list has no date yet', async () => {
    const release = makeFixtureRelease()
    const lanes = release.lanes.map((lane) => ({ ...lane, asOf: null as string | null }))
    const model = { releaseId: 'r', release: { ...release, lanes } } as unknown as PnrrReleaseModel

    expect(await read(model)).toBeNull()
    for (const lane of lanes) lane.asOf = '2026-10-15'
    now = 31_000
    expect(await read(model)).not.toBeNull()
  })

  it('is missing when no recent year has values', async () => {
    vi.mocked(fetchMapPopulation).mockResolvedValue([cell('B', null)])

    expect(await read(newModel())).toBeNull()
  })
})
