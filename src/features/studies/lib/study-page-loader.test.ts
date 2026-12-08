import { describe, expect, it } from 'vitest'
import { buildStudyHead } from './study-head'
import { articleLocale, hasEnglishEdition, resolveChapterContent } from './study-chapter-content'
import { loadStudyPage } from './study-page-loader'

const SLUG = 'populatia-si-mobilitatea-romaniei'

describe('study page loader', () => {
  it('reports a Romanian-only study as untranslated whatever the reader’s language', async () => {
    const ro = await loadStudyPage({ slug: SLUG, locale: 'ro', withChapters: false })
    const en = await loadStudyPage({ slug: SLUG, locale: 'en', withChapters: false })
    expect(ro.translated).toBe(false)
    expect(en.translated).toBe(false)
    expect(hasEnglishEdition(SLUG, ro.study.chapters)).toBe(false)
  })

  it('gives an English reader of an untranslated study the whole article in Romanian', async () => {
    const { study } = await loadStudyPage({ slug: SLUG, locale: 'en', withChapters: false })
    expect(articleLocale(SLUG, study.chapters, 'en')).toBe('ro')
    expect(resolveChapterContent(SLUG, study.chapters[1]?.id ?? '', 'en')).toBeNull()
  })

  it('names no English alternate on the Romanian page of an untranslated study (loader and head together)', async () => {
    const data = await loadStudyPage({ slug: SLUG, locale: 'ro', withChapters: false })
    const head = buildStudyHead({
      siteUrl: 'https://transparenta.eu',
      locale: 'ro',
      study: { ...data.study, status: 'published', publishedAt: '2027-01-15' },
      kind: 'article',
      title: 'Titlu',
      description: 'Descriere',
      translated: data.translated,
      bareAddress: true,
      crumbs: { catalogue: 'Studii' },
    })
    expect(head.links.filter((link) => link.rel === 'alternate' && link.hrefLang)).toEqual([])
  })
})
