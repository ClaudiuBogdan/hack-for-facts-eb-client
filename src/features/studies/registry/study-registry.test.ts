import { afterEach, describe, expect, it, vi } from 'vitest'
import { hasEnglishEdition } from '../lib/study-chapter-content'
import { loadStudyContent } from './study-catalog'
import { STUDY_INDEX, findVisibleStudy, isStudyStatusVisible, visibleStudySlugs } from './study-index'

describe('studies registry', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('agrees with each study’s own metadata', async () => {
    for (const entry of STUDY_INDEX) {
      const { STUDY } = await loadStudyContent(entry.slug)
      expect(STUDY.slug).toBe(entry.slug)
      expect(STUDY.status).toBe(entry.status)
      expect(STUDY.edition).toBe(entry.edition)
      expect(entry.languages).toEqual(hasEnglishEdition(entry.slug, STUDY.chapters) ? ['ro', 'en'] : ['ro'])
      expect(entry.edition).toMatch(/^[a-z0-9-]+$/i)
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

  it('requires both the dev deployment and the preview site on server and browser', () => {
    vi.stubEnv('DEV', false)
    const site = 'https://dev-chronos.transparenta.eu'
    for (const [origin, environment, visible] of [
      [site, 'development', true],
      ['https://dev.transparenta.eu', 'development', true],
      [site, 'production', false],
      ['https://transparenta.eu', 'development', false],
    ] as const) {
      vi.stubEnv('VITE_SITE_URL', origin)
      vi.stubEnv('VITE_APP_ENVIRONMENT', environment)
      vi.stubGlobal('__APP_RUNTIME_CONFIG__', { VITE_SITE_URL: origin, VITE_APP_ENVIRONMENT: environment })
      expect(isStudyStatusVisible('preview')).toBe(visible)
    }
  })

  it('knows no slug it does not list', () => {
    expect(findVisibleStudy('nu-exista')).toBeUndefined()
  })
})
