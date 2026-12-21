import { describe, expect, it } from 'vitest'
import { STUDY } from '..'
import { buildStudyHead, studyImage, type StudyPageKind } from '../../../lib/study-head'
import { studyShareLink } from './share-link'
import { findingsOf, themes } from './themes'

const site = 'https://dev.transparenta.eu'
const base = site + '/studii/' + STUDY.slug
function preview(kind: StudyPageKind, search: { capitol?: number; tema?: string } = {}) {
  const head = buildStudyHead({
    siteUrl: site, kind, study: STUDY, title: STUDY.title.ro, description: STUDY.description.ro, locale: 'ro',
    bareAddress: false, translated: false, crumbs: { catalogue: 'Studii' }, search,
  })
  const value = (key: string) => head.meta.find(m => (m.property ?? m.name) === key)?.content
  expect(value('robots')).toBe('noindex,follow')
  expect(value('og:image')).toMatch(/^https:\/\/dev\.transparenta\.eu\//)
  expect(value('twitter:image')).toEqual(value('og:image'))
  expect(value('twitter:image:alt')).toEqual(value('og:image:alt'))
  expect([value('og:image:width'), value('og:image:height')]).toEqual(['1200', '630'])
  return value
}

describe('study share previews', () => {
  it('distinguishes all six pages and the catalogue', () => {
    const urls = (['article', 'visuals', 'methodology', 'demography', 'editions', 'play'] as const).map(kind => preview(kind)('og:image'))
    expect(new Set([...urls, studyImage(STUDY, site, 'catalogue')?.url]).size).toBe(7)
  })
  it('retains the chapter jump and gives crawlers the same chapter number', () => {
    for (const chapter of STUDY.chapters) {
      const url = new URL(studyShareLink(new URL(base + '?lang=ro#' + chapter.anchor)))
      expect(url.searchParams.get('capitol')).toBe(String(chapter.number))
      expect(url.searchParams.get('lang')).toBe('ro')
      expect(decodeURIComponent(url.hash.slice(1))).toBe(chapter.anchor)
      const value = preview('article', { capitol: chapter.number })
      expect(value('og:title')).toContain(chapter.title.ro)
      expect(value('og:url')).toBe(base + '?capitol=' + chapter.number)
      expect(value('og:image')).toBe(studyImage(STUDY, site, chapter.id)?.url)
    }
  })
  it('keeps every chart anchored and selects its tab', () => {
    for (const theme of themes) {
      const value = preview('visuals', { tema: theme.id })
      expect(value('og:title')).toContain(theme.question)
      expect(value('og:image')).toBe(studyImage(STUDY, site, 'theme-' + theme.id)?.url)
      for (const id of [theme.id, ...findingsOf(theme).map(f => f.key)]) {
        const link = studyShareLink(new URL(base + '/sinteza#' + id))
        expect(link).toBe(value('og:url') + '#' + id)
      }
    }
  })
  it('uses the regular page card for unknown or mismatched parameters', () => {
    for (const tema of ['constructor', 'article', 'other', '../play']) {
      expect(preview('visuals', { tema })('og:image')).toBe(preview('visuals')('og:image'))
    }
    expect(preview('article', { capitol: 99 })('og:image')).toBe(preview('article')('og:image'))
  })
})
