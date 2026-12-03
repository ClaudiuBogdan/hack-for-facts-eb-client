import { expect, it, vi } from 'vitest'
import { createClassificationTrees } from './classification-trees.browser'

it('shares a cold read and loads only the language used by the page', async () => {
  const load = vi.fn(async (kind: string, locale: string) => [{ description: `${kind}-classifications-general-${locale}` }] as never)
  const classificationTree = createClassificationTrees(load)
  expect(load).not.toHaveBeenCalled()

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
  expect(load).toHaveBeenCalledTimes(2)
  expect(load.mock.calls.every(([, locale]) => locale === 'en')).toBe(true)
  expect(classificationTree('functional', 'en')[0]!.description).toBe('functional-classifications-general-en')

  await coldRead('ro', 'economic')
  expect(classificationTree('economic', 'ro')[0]!.description).toBe('economic-classifications-general-ro')
  expect(classificationTree('functional', 'en')[0]!.description).toBe('functional-classifications-general-en')
  expect(load).toHaveBeenCalledTimes(4)
})

it('throws the failed read again, so the section shows its error', async () => {
  const classificationTree = createClassificationTrees(async () => {
    throw new Error('no list')
  })
  let pending: unknown
  try {
    classificationTree('functional', 'ro')
  } catch (thrown) {
    pending = thrown
  }
  await pending
  expect(() => classificationTree('functional', 'ro')).toThrow('no list')
})

it('loads the lists as modules, so the dev server and the build both serve them', async () => {
  const { classificationTree } = await import('./classification-trees.browser')
  let pending: unknown
  try {
    classificationTree('functional', 'ro')
  } catch (thrown) {
    pending = thrown
  }
  await pending
  expect(classificationTree('functional', 'ro').length).toBeGreaterThan(0)
})
