import { globSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { pnrrDashboardObservationSchema, pnrrProjectSchema } from '@/schemas/pnrr-live'
import { makeObservation } from './pnrr-api-snapshot.fixture'
import { pnrrTitleState } from './withheld-title'

describe('a project title, as the API gives it', () => {
  it('is shown whenever it is sent, whatever the flag says', () => {
    expect(pnrrTitleState('Reabilitare spital', null)).toBe('shown')
    expect(pnrrTitleState('Reabilitare spital', 'privacy')).toBe('shown')
  })

  it('is withheld only by the flag’s own word, beside no title', () => {
    for (const title of [null, undefined, '', '  ']) expect(pnrrTitleState(title, 'privacy')).toBe('withheld')
  })

  it('is absent where the API gives neither a title nor that reason', () => {
    // A reason this page has no words for is not explained with another one's.
    for (const flag of [null, undefined, '', 'other']) expect(pnrrTitleState(null, flag)).toBe('absent')
  })
})

describe('the API’s flag for a title it withholds', () => {
  afterEach(() => {
    vi.doUnmock('./title-flag')
    vi.resetModules()
  })

  /** Every document that asks for a project, built with the flag served or not. */
  async function documents(served: boolean) {
    vi.resetModules()
    vi.doMock('./title-flag', () => ({ PNRR_TITLE_FLAG_SERVED: served }))
    const [pnrr, ngo] = await Promise.all([import('../api/graphql/pnrr-queries'), import('@/features/ngos/organization/public-money-api')])
    return { ...pnrr, NGO_PNRR_PROJECTS_QUERY: ngo.NGO_PNRR_PROJECTS_QUERY }
  }
  const PROJECT_DOCUMENTS = ['PNRR_PROJECTS_QUERY', 'PNRR_PROJECT_QUERY', 'PNRR_PROJECT_HISTORY_QUERY', 'NGO_PNRR_PROJECTS_QUERY'] as const

  it('is asked for by no document while it is not served: an API that does not know a field refuses the whole query', async () => {
    for (const [name, text] of Object.entries(await documents(false))) if (typeof text === 'string') expect(text, name).not.toContain('Withheld')
  })

  it('is asked for beside every project title once it is served', async () => {
    const queries = await documents(true)
    for (const name of PROJECT_DOCUMENTS) expect(queries[name], name).toMatch(/\bcontractTitle contractTitleWithheld\b/u)
    // Any other document that names a project's title: only the commitments', which no page shows.
    const others = Object.entries(queries).filter(([name, text]) => typeof text === 'string' && text.includes('contractTitle') && !text.includes('contractTitleWithheld') && !PROJECT_DOCUMENTS.includes(name as never))
    for (const [name, text] of others) expect(String(text), name).toContain('commitmentKey')
  })

  it('is named in one place, so that it is switched on, or renamed, there', () => {
    const root = path.resolve(__dirname, '../../../..')
    const naming = globSync('src/{features,routes,server,lib,components}/**/*.{ts,tsx}', { cwd: root }).filter((file) => !/\.(?:test|fixture)\./u.test(file) && readFileSync(path.join(root, file), 'utf8').includes("'contractTitle contractTitleWithheld'"))
    expect(naming).toEqual(['src/features/pnrr/lib/withheld-title.ts'])
  })

  it('is read where it is sent, and missed nowhere it is not', () => {
    const observation = makeObservation({ contractTitle: null })
    for (const schema of [pnrrProjectSchema, pnrrDashboardObservationSchema]) {
      expect(schema.parse({ ...observation, contractTitleWithheld: 'privacy' }).contractTitleWithheld).toBe('privacy')
      expect(schema.parse({ ...observation, contractTitleWithheld: null }).contractTitleWithheld).toBeNull()
      expect(schema.parse(observation).contractTitleWithheld ?? null).toBeNull()
    }
  })
})
