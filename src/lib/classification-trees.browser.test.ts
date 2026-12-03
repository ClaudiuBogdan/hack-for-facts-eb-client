import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

it('shares a cold read and requests only the language used by the page', async () => {
  const fetch = vi.fn(async (url: string) => Response.json([{ description: url }]))
  vi.stubGlobal('fetch', fetch)
  const { classificationTree } = await import('./classification-trees.browser')
  expect(fetch).not.toHaveBeenCalled()

  function coldRead(locale: 'en' | 'ro', kind: 'functional' | 'economic') {
    try {
      classificationTree(kind, locale)
    } catch (pending) {
      expect(pending).toBeInstanceOf(Promise)
      return pending as Promise<void>
    }
    throw new Error('Expected the first classification read to suspend')
  }

  const english = coldRead('en', 'functional')
  expect(coldRead('en', 'economic')).toBe(english)
  await english
  expect(fetch).toHaveBeenCalledTimes(2)
  expect(fetch.mock.calls.every(([url]) => url.includes('-general-en'))).toBe(true)
  expect(classificationTree('functional', 'en')[0].description).toContain('functional-classifications-general-en')

  await coldRead('ro', 'economic')
  expect(classificationTree('economic', 'ro')[0].description).toContain('economic-classifications-general-ro')
  expect(classificationTree('functional', 'en')[0].description).toContain('functional-classifications-general-en')
  expect(fetch).toHaveBeenCalledTimes(4)
})
