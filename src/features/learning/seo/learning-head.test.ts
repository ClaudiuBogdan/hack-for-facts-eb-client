import { describe, expect, it } from 'vitest'
import { buildLearningHead } from './learning-head'
import { learningPageFacts } from './learning-page-facts'

/**
 * Learning pages sent the same generic shell (title "Transparenta.eu", no canonical, GSC-001 audit A2), and 23 lesson
 * texts are served under two or three paths. Each page now names itself; a shared lesson names its home path's address
 * as canonical (the path whose module holds its content).
 */
const SITE = 'https://transparenta.eu'
type Head = ReturnType<typeof buildLearningHead>
const titleOf = (head: Head) => head.meta?.find((tag) => 'title' in tag)?.title
const robotsOf = (head: Head) => head.meta?.find((tag) => tag.name === 'robots')?.content
const canonicalOf = (head: Head) => (head.links ?? []).filter((link) => link.rel === 'canonical').map((link) => link.href)
const hreflang = (head: Head, lang: string) => (head.links ?? []).find((link) => link.hrefLang === lang)?.href

describe('learning page facts', () => {
  it('reads a lesson in its path, with its home occurrence', () => {
    const facts = learningPageFacts({ lang: 'ro', pathId: 'advanced-budgets-journalists', moduleId: 'db-why-budgets-matter', lessonId: 'db-what-is-a-budget' })
    expect(facts).toMatchObject({
      kind: 'lesson',
      title: 'Ce este un buget public?',
      pathTitle: 'Analiză Bugetară Avansată',
      home: { pathId: 'local-budgets-guide', moduleId: 'citizen-foundations', lessonId: 'what-is-a-budget' },
    })
  })

  it('knows no lesson outside its path', () => {
    expect(learningPageFacts({ lang: 'ro', pathId: 'budget-basics', moduleId: 'nope', lessonId: 'nope' })).toBeNull()
    expect(learningPageFacts({ lang: 'ro', pathId: 'nope' })).toBeNull()
  })
})

describe('learning heads (GSC-001 A2)', () => {
  it('gives two lessons two titles and canonicals, in the page’s language path', () => {
    const a = buildLearningHead({ facts: learningPageFacts({ lang: 'ro', pathId: 'budget-basics', moduleId: 'budget-basics', lessonId: 'pb101-what-is-a-budget' }), siteUrl: SITE })
    const b = buildLearningHead({ facts: learningPageFacts({ lang: 'en', pathId: 'local-budgets-guide', moduleId: 'revenue-sources', lessonId: 'types-of-revenue' }), siteUrl: SITE })
    expect(titleOf(a)).not.toBe('Transparenta.eu')
    expect(titleOf(a)).not.toBe(titleOf(b))
    expect(robotsOf(b)).toBe('index,follow')
    expect(canonicalOf(b)).toEqual(['https://transparenta.eu/en/learning/local-budgets-guide/revenue-sources/types-of-revenue'])
    expect(hreflang(b, 'ro')).toBe('https://transparenta.eu/ro/learning/local-budgets-guide/revenue-sources/types-of-revenue')
  })

  it('points every copy of a shared lesson at its home address', () => {
    const copies = [
      { pathId: 'advanced-budgets-journalists', moduleId: 'db-why-budgets-matter', lessonId: 'db-what-is-a-budget' },
      { pathId: 'budget-basics', moduleId: 'budget-basics', lessonId: 'pb101-what-is-a-budget' },
      { pathId: 'local-budgets-guide', moduleId: 'citizen-foundations', lessonId: 'what-is-a-budget' },
    ]
    for (const copy of copies) {
      const head = buildLearningHead({ facts: learningPageFacts({ lang: 'ro', ...copy }), siteUrl: SITE })
      expect(canonicalOf(head)).toEqual(['https://transparenta.eu/ro/learning/local-budgets-guide/citizen-foundations/what-is-a-budget'])
    }
  })

  it('names a path and the hub under their own addresses', () => {
    const path = buildLearningHead({ facts: learningPageFacts({ lang: 'ro', pathId: 'budget-basics' }), siteUrl: SITE })
    expect(titleOf(path)).toContain('Bazele Bugetelor')
    expect(canonicalOf(path)).toEqual(['https://transparenta.eu/ro/learning/budget-basics'])
    // The hub is the reader's own dashboard, and sends a first visit to onboarding: crawled, not indexed (review).
    const hub = buildLearningHead({ facts: { kind: 'hub', lang: 'en' }, siteUrl: SITE })
    expect(robotsOf(hub)).toBe('noindex,follow')
    expect(canonicalOf(hub)).toEqual([])
    expect(titleOf(hub)).not.toBe('Transparenta.eu')
  })

  it('keeps a lesson out of the index in a language it has no text in, and offers only the languages it has (review)', () => {
    const address = { pathId: 'local-budgets-guide', moduleId: 'citizen-foundations', lessonId: 'foundations-review' }
    const ro = buildLearningHead({ facts: learningPageFacts({ lang: 'ro', ...address }), siteUrl: SITE })
    expect(robotsOf(ro)).toBe('noindex,follow')
    const en = buildLearningHead({ facts: learningPageFacts({ lang: 'en', ...address }), siteUrl: SITE })
    expect(robotsOf(en)).toBe('index,follow')
    expect(canonicalOf(en)).toEqual(['https://transparenta.eu/en/learning/local-budgets-guide/citizen-foundations/foundations-review'])
    expect(hreflang(en, 'ro')).toBeUndefined()
  })

  it('keeps an unknown path, a personal page and a language it does not have out of the index', () => {
    expect(robotsOf(buildLearningHead({ facts: null, siteUrl: SITE }))).toBe('noindex,follow')
    expect(robotsOf(buildLearningHead({ facts: { kind: 'personal', lang: 'ro' }, siteUrl: SITE }))).toBe('noindex,follow')
    expect(robotsOf(buildLearningHead({ facts: { kind: 'hub', lang: 'xx' }, siteUrl: SITE }))).toBe('noindex,follow')
  })
})
