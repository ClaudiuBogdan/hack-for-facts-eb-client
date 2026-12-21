import { beforeEach, describe, expect, it, vi } from 'vitest'

const index = vi.hoisted(() => ({ status: 'draft' as 'draft' | 'published' }))

vi.mock('@/features/studies/registry/study-index', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/features/studies/registry/study-index')>()
  return {
    ...original,
    get STUDY_INDEX() {
      return [{ slug: 'populatia-si-mobilitatea-romaniei', status: index.status }]
    },
  }
})

const { respondChildSitemap, respondSitemapIndex, STUDIES_SITEMAP_PATH } = await import('./child-sitemaps')

const noApi = () => Promise.reject(new Error('no API in this test'))

describe('the studies sitemap', () => {
  beforeEach(() => {
    index.status = 'draft'
  })

  it('lists nothing while every study is a draft', async () => {
    const response = await respondSitemapIndex({ env: {}, fetchApi: noApi })
    expect(await response.text()).not.toContain(STUDIES_SITEMAP_PATH)
    expect((await respondChildSitemap('studii-1.xml', { env: {}, fetchApi: noApi })).status).toBe(404)
  })

  it('lists a published study’s pages after the sections', async () => {
    index.status = 'published'
    const indexXml = await (await respondSitemapIndex({ env: {}, fetchApi: noApi })).text()
    expect(indexXml.indexOf('/sitemap-sections.xml')).toBeLessThan(indexXml.indexOf(STUDIES_SITEMAP_PATH))
    const child = await respondChildSitemap('studii-1.xml', { env: {}, fetchApi: noApi })
    expect(child.status).toBe(200)
    const xml = await child.text()
    expect(xml).not.toContain('/exploreaza')
    for (const path of ['/studii', '/studii/populatia-si-mobilitatea-romaniei', '/studii/populatia-si-mobilitatea-romaniei/metodologie', '/studii/populatia-si-mobilitatea-romaniei/sinteza', '/studii/populatia-si-mobilitatea-romaniei/demografie', '/studii/populatia-si-mobilitatea-romaniei/play', '/studii/populatia-si-mobilitatea-romaniei/editii']) {
      expect(xml).toContain(`<loc>https://transparenta.eu${path}</loc>`)
    }
  })

  it('lists nothing under the crawl guard', async () => {
    index.status = 'published'
    const env = { ROBOTS_DISALLOW_ALL: 'true' }
    expect(await (await respondSitemapIndex({ env, fetchApi: noApi })).text()).not.toContain(STUDIES_SITEMAP_PATH)
    expect((await respondChildSitemap('studii-1.xml', { env, fetchApi: noApi })).status).toBe(404)
  })
})
