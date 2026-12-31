import { describe, expect, it } from 'vitest'
import { buildAnomalyModel, getFilteredProjects } from '../workers/pnrr-query-model'
import { makeObservation } from './pnrr-api-snapshot.fixture'
import { processPnrrApiObservations } from './data-transform'
import { getPnrrExportSearch } from './export-search'
import type { PnrrSearchState } from '@/schemas/pnrr'

const { projects } = processPnrrApiObservations([
  makeObservation({ projectKey: 'over', financialProgressRatio: 1.2, physicalProgressRatio: 1 }),
  makeObservation({ projectKey: 'unpublished', sourceObservationId: 'b', financialProgressRatio: null, physicalProgressRatio: 0.5, euContributionRon: '20000000' }),
  makeObservation({ projectKey: 'plain', sourceObservationId: 'c', financialProgressRatio: 0.5, physicalProgressRatio: 0.5 }),
])
const exported = (search: Partial<PnrrSearchState>) =>
  getFilteredProjects({ projects } as never, getPnrrExportSearch(search), new Map()).map((project) => project.projectKey)

describe('the projects of an export', () => {
  it.each([
    [{}, ['over', 'unpublished']],
    [{ onlyAnomalies: true }, ['over']],
    [{ anomalyTypes: ['financial-overrun'] }, ['over']],
    [{ dataQualitySignalTypes: ['large-missing-financial-progress'] }, ['unpublished']],
  ] satisfies [Partial<PnrrSearchState>, string[]][])('are those of the signals tab when it is open: %j', (filters, keys) => {
    const search = { ...filters, view: 'anomalies' as const }

    expect(exported(search)).toEqual(keys)
    expect(buildAnomalyModel(projects, search).rows.map((row) => row.projectKey).sort()).toEqual([...keys].sort())
  })

  it('are all projects on the other tabs', () => {
    expect(exported({ view: 'projects' })).toEqual(['over', 'unpublished', 'plain'])
  })
})
