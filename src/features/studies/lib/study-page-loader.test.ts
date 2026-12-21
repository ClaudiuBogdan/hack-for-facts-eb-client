import { describe, expect, it } from 'vitest'
import { buildStudyHead } from './study-head'
import { articleLocale, hasEnglishEdition, resolveChapterContent } from './study-chapter-content'
import { studyBundle } from '../registry/study-catalog'
import { loadStudyPage, readStudyView } from './study-page-loader'

const SLUG = 'populatia-si-mobilitatea-romaniei'

describe('study page loader', () => {
  it('registers the complete web edition and all eight Romanian chapter compositions', async () => {
    const bundle = studyBundle(SLUG)
    expect(Object.keys(bundle.views ?? {}).sort()).toEqual(['article', 'demography', 'editions', 'methodology', 'play', 'visuals'])
    const { STUDY } = await bundle.content()
    expect(STUDY.chapters).toHaveLength(8)
    for (const chapter of STUDY.chapters) expect(resolveChapterContent(SLUG, chapter.id, 'ro')).not.toBeNull()
  })

  it('preloads the registered edition without duplicating its ledger in router data', async () => {
    const data = await loadStudyPage({ slug: SLUG, locale: 'ro', kind: 'editions' })
    const view = readStudyView(SLUG, 'editions')
    expect(view?.custom).toBe(true)
    expect(view?.Page).toBe(await studyBundle(SLUG).views?.editions?.())
    expect(data.claims).toEqual([])
    expect(data.sources).toEqual([])
  })

  it('reports a Romanian-only study as untranslated whatever the reader’s language', async () => {
    const ro = await loadStudyPage({ slug: SLUG, locale: 'ro', kind: 'editions' })
    const en = await loadStudyPage({ slug: SLUG, locale: 'en', kind: 'editions' })
    expect(ro.translated).toBe(false)
    expect(en.translated).toBe(false)
    expect(hasEnglishEdition(SLUG, ro.study.chapters)).toBe(false)
  })

  it('gives an English reader of an untranslated study the whole article in Romanian', async () => {
    const { study } = await loadStudyPage({ slug: SLUG, locale: 'en', kind: 'editions' })
    expect(articleLocale(SLUG, study.chapters, 'en')).toBe('ro')
    expect(resolveChapterContent(SLUG, study.chapters[1]?.id ?? '', 'en')).toBeNull()
  })

  it('names no English alternate on the Romanian page of an untranslated study (loader and head together)', async () => {
    const data = await loadStudyPage({ slug: SLUG, locale: 'ro', kind: 'editions' })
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
