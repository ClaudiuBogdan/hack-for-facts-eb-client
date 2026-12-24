import { describe, expect, it } from 'vitest'
import { buildLearningHead } from '@/features/learning/seo/learning-head'
import { learningPageFacts } from '@/features/learning/seo/learning-page-facts'
import { learningSitemapPaths } from '@/features/learning/seo/learning-sitemap'
import { getLearningPaths } from '@/features/learning/utils/paths'
import { LEARNING_SITEMAP_PATH, respondChildSitemap, respondSitemapIndex } from './child-sitemaps'

const SITE = 'https://transparenta.eu'
const noApi = () => Promise.reject(new Error('no API in this test'))

/** Every learning page there is: the paths and their lessons, in both languages. */
const pages = (['ro', 'en'] as const).flatMap((lang) =>
  getLearningPaths().flatMap((path) => [
    { address: `/${lang}/learning/${path.id}`, facts: learningPageFacts({ lang, pathId: path.id }) },
    ...path.modules.flatMap((module) =>
      module.lessons.map((lesson) => ({
        address: `/${lang}/learning/${path.id}/${module.id}/${lesson.id}`,
        facts: learningPageFacts({ lang, pathId: path.id, moduleId: module.id, lessonId: lesson.id }),
      })),
    ),
  ]),
)

describe('the learning sitemap', () => {
  it('lists the pages whose own head puts them in search under their own address, each once, and no other', () => {
    const indexed = pages.flatMap(({ address, facts }) => {
      const head = buildLearningHead({ facts, siteUrl: SITE })
      const robots = head.meta?.find((tag) => tag.name === 'robots')?.content
      const canonical = head.links?.find((link) => link.rel === 'canonical')?.href
      return robots === 'index,follow' && canonical === `${SITE}${address}` ? [address] : []
    })
    const listed = learningSitemapPaths()
    expect(new Set(listed).size).toBe(listed.length)
    expect([...listed].sort()).toEqual([...indexed].sort())
    // A lesson told on two paths is listed once; a lesson without a Romanian text is not a Romanian page.
    expect(listed.length).toBeLessThan(pages.length)
    expect(listed).toContain('/ro/learning/local-budgets-guide/citizen-foundations/what-is-a-budget')
    expect(listed).not.toContain('/ro/learning/budget-basics/budget-basics/pb101-what-is-a-budget')
    // The hub and the onboarding are the reader's own.
    expect(listed.filter((path) => /\/learning$|onboarding|certificates/u.test(path))).toEqual([])
  })

  it('stands in the index and answers by itself, without the API', async () => {
    expect(await (await respondSitemapIndex({ env: {}, fetchApi: noApi })).text()).toContain(`<loc>${SITE}${LEARNING_SITEMAP_PATH}</loc>`)
    const child = await respondChildSitemap('learning-1.xml', { env: {}, fetchApi: noApi })
    expect(child.status).toBe(200)
    expect((await child.text()).match(/<loc>/gu)).toHaveLength(learningSitemapPaths().length)
  })

  it('lists nothing under the crawl guard', async () => {
    const env = { ROBOTS_DISALLOW_ALL: 'true' }
    expect(await (await respondSitemapIndex({ env, fetchApi: noApi })).text()).not.toContain(LEARNING_SITEMAP_PATH)
    expect((await respondChildSitemap('learning-1.xml', { env, fetchApi: noApi })).status).toBe(404)
  })
})
