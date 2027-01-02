import { beforeEach, describe, expect, it, vi } from 'vitest'
import { makeFixtureSnapshot, makeObservation } from '../lib/pnrr-api-snapshot.fixture'
import { buildCsv, buildOverviewSummary, buildPnrrWorkerModelFromApiSnapshot, buildProjectPage } from './pnrr-query-model'
import { computeAggregates, flattenPnrrProjectRecords } from '../lib/data-transform'

// The switch for the API's flag, which these tests turn: on unless a test says otherwise.
const flag = vi.hoisted(() => ({ served: true }))
vi.mock('../lib/title-flag', () => ({
  get PNRR_TITLE_FLAG_SERVED() {
    return flag.served
  },
}))
beforeEach(() => {
  flag.served = true
})

/** The dashboard's model from a snapshot with one titled project, one whose title the API withholds, and one that has none. */
function model(sent: { readonly flagged?: string | null } = {}) {
  const observation = (key: string, patch: object) => ({ ...makeObservation({ projectKey: key, sourceObservationId: key, commitmentBusinessId: key, contractNumber: `C-${key}` }), ...patch })
  return buildPnrrWorkerModelFromApiSnapshot({
    ...makeFixtureSnapshot(),
    observations: [
      observation('b', { contractTitle: 'Bibliotecă' }),
      observation('withheld', { contractTitle: null, contractTitleWithheld: sent.flagged === undefined ? 'privacy' : sent.flagged }),
      observation('absent', { contractTitle: null, contractTitleWithheld: null }),
      observation('a', { contractTitle: 'Ambulatoriu', contractTitleWithheld: null }),
    ],
  })
}
const titles = (rows: readonly { readonly title: string; readonly contractNumber?: string | null }[]) => rows.map((row) => row.title || row.contractNumber)

describe('a project whose title the API withholds, in the dashboard’s model', () => {
  it('keeps the title empty and says that it is withheld; a project without a title in the source says nothing', () => {
    const { rows } = buildProjectPage(model().projects, {})
    const row = (contract: string) => rows.find(({ contractNumber }) => contractNumber === contract)
    expect(row('C-withheld')).toMatchObject({ title: '', titleWithheld: true })
    expect(row('C-absent')).toMatchObject({ title: '' })
    for (const contract of ['C-absent', 'C-a', 'C-b']) expect(row(contract)).not.toHaveProperty('titleWithheld')
  })

  it('stands after the titled ones when the list is sorted by title, in either direction', () => {
    const order = (sortOrder: 'asc' | 'desc') => titles(buildProjectPage(model().projects, { sortBy: 'title', sortOrder }).rows)
    expect(order('asc')).toEqual(['Ambulatoriu', 'Bibliotecă', 'C-withheld', 'C-absent'])
    expect(order('desc')).toEqual(['Bibliotecă', 'Ambulatoriu', 'C-withheld', 'C-absent'])
  })

  it('leaves its title empty in the CSV and gives the reason in its own column, for it alone', () => {
    const lines = buildCsv(model().projects, { sortBy: 'title', sortOrder: 'asc' }, 'release-1').split('\r\n')
    const column = lines[0].split(',').indexOf('Title note')
    expect(column).toBeGreaterThan(0)
    const note = 'The title is not shown because it may contain a person\'s name.'
    expect(lines.filter((line) => line.split(',')[column] === note).map((line) => line.split(',')[4])).toEqual(['C-withheld'])
    expect(lines.find((line) => line.includes('C-withheld'))?.split(',')[6]).toBe('')
    expect(lines.find((line) => line.includes('C-absent'))?.split(',')[column]).toBe('')
  })

  it('adds no column to the CSV while the API has no flag', () => {
    flag.served = false
    const [header, ...rows] = buildCsv(model({ flagged: null }).projects, {}, 'release-1').split('\r\n')
    expect(header).toMatch(/,Ce merită verificat,Data progresului financiar$/u)
    expect(new Set(rows.map((row) => row.split(',').length))).toEqual(new Set([header.split(',').length]))
  })

  it('is matched by no emblematic project, which are found by words of the title', () => {
    const { projects } = model()
    const overview = buildOverviewSummary(model(), projects, flattenPnrrProjectRecords(projects), computeAggregates(projects))
    expect(overview.emblematicProjectRows).toEqual([])
  })
})
