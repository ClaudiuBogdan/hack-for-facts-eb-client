import { describe, expect, it } from 'vitest'
import type { PnrrSearchState } from '@/schemas/pnrr'
import { buildComparisonModel, getFilteredProjects } from '../workers/pnrr-query-model'
import { processPnrrApiObservations } from './data-transform'
import { getPnrrExportSearch } from './export-search'
import { makeObservation } from './pnrr-api-snapshot.fixture'

const { projects } = processPnrrApiObservations([
  makeObservation({ projectKey: 'over', financialProgressRatio: 1.2, physicalProgressRatio: 1 }),
  makeObservation({ projectKey: 'at-zero', sourceObservationId: 'b', financialProgressRatio: 0.2, physicalProgressRatio: 0 }),
  makeObservation({ projectKey: 'plain', sourceObservationId: 'c', financialProgressRatio: 0.5, physicalProgressRatio: 0.5 }),
])
const exported = (search: Partial<PnrrSearchState>) =>
  getFilteredProjects({ projects } as never, getPnrrExportSearch(search), new Map()).map((project) => project.projectKey)

describe('the projects of an export', () => {
  it.each([
    [{}, ['over', 'at-zero']],
    [{ comparisons: ['over-100-paid'] }, ['over']],
  ] satisfies [Partial<PnrrSearchState>, string[]][])('are those of the comparisons tab when it is open: %j', (filters, keys) => {
    const search = { ...filters, view: 'anomalies' as const }

    expect(exported(search)).toEqual(keys)
    expect(buildComparisonModel(projects, search).page.rows.map((row) => row.projectKey).sort()).toEqual([...keys].sort())
  })

  it('are all projects on the other tabs', () => {
    expect(exported({ view: 'projects' })).toEqual(['over', 'at-zero', 'plain'])
  })
})
