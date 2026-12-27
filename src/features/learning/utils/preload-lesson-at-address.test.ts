import { beforeEach, describe, expect, it, vi } from 'vitest'

const preload = vi.hoisted(() => vi.fn<(input: { readonly contentDir: string; readonly locale: string }) => Promise<void>>())
vi.mock('./module-content-resource', () => ({ preloadModuleContent: preload }))

const { preloadLessonAtAddress } = await import('./preload-lesson-at-address')

describe('the lesson in the address, read before the page is taken over', () => {
  beforeEach(() => {
    preload.mockReset()
    preload.mockResolvedValue(undefined)
  })

  it('reads the lesson\'s text in the language of the address', async () => {
    await preloadLessonAtAddress('/ro/learning/budget-basics/budget-basics/pb101-what-is-a-budget')
    expect(preload).toHaveBeenCalledExactlyOnceWith({ contentDir: 'citizen-foundations/01-what-is-a-budget', locale: 'ro' })
  })

  it('reads nothing on another page, nor for a lesson that does not exist', async () => {
    for (const address of ['/', '/ro/learning', '/ro/learning/budget-basics', '/ro/learning/budget-basics/budget-basics/nu-exista', '/ro/learning/a/b/c']) await preloadLessonAtAddress(address)
    expect(preload).not.toHaveBeenCalled()
  })

  it('leaves a text that does not load to the page', async () => {
    preload.mockRejectedValue(new Error('offline'))
    await expect(preloadLessonAtAddress('/en/learning/budget-basics/budget-basics/pb101-what-is-a-budget')).resolves.toBeUndefined()
  })
})
