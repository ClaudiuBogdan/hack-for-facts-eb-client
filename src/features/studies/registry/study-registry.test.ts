import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadStudyContent } from './study-catalog'
import { STUDY_INDEX, findVisibleStudy, isStudyStatusVisible, visibleStudySlugs } from './study-index'

describe('studies registry', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('agrees with each study’s own metadata', async () => {
    for (const entry of STUDY_INDEX) {
      const { STUDY } = await loadStudyContent(entry.slug)
      expect(STUDY.slug).toBe(entry.slug)
      expect(STUDY.status).toBe(entry.status)
    }
  })

  it('shows a draft only to a Vite dev server', () => {
    vi.stubEnv('DEV', false)
    expect(isStudyStatusVisible('draft')).toBe(false)
    expect(isStudyStatusVisible('published')).toBe(true)
    vi.stubEnv('DEV', true)
    expect(isStudyStatusVisible('draft')).toBe(true)
  })

  it('hides every draft from a production build', () => {
    vi.stubEnv('DEV', false)
    const drafts = STUDY_INDEX.filter((entry) => entry.status === 'draft')
    for (const entry of drafts) expect(findVisibleStudy(entry.slug)).toBeUndefined()
    expect(visibleStudySlugs()).toEqual(STUDY_INDEX.filter((entry) => entry.status === 'published').map((entry) => entry.slug))
  })

  it('knows no slug it does not list', () => {
    expect(findVisibleStudy('nu-exista')).toBeUndefined()
  })
})
