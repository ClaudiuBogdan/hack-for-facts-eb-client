import { beforeEach, describe, expect, it, vi } from 'vitest'

const routeStub = vi.fn((options: Record<string, unknown>) => options)
const notFoundMock = vi.fn(() => new Error('NOT_FOUND'))
const getLearningPathByIdMock = vi.fn()
const preloadModuleContentMock = vi.fn()

vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => routeStub,
  notFound: notFoundMock,
}))

vi.mock('@/features/learning/utils/paths', () => ({
  getLearningPathById: getLearningPathByIdMock,
}))

vi.mock('@/features/learning/utils/module-content-resource', () => ({
  preloadModuleContent: preloadModuleContentMock,
}))

// The lesson's head facts (GSC-001 A2): what the loader hands the head.
const LESSON_FACTS = { kind: 'lesson', lang: 'ro', title: 'Lecția A' }
vi.mock('@/features/learning/seo/learning-page-facts', () => ({ learningPageFacts: () => LESSON_FACTS }))
vi.mock('@/lib/ssr/page-response', () => ({ readRequestOrigin: async () => 'https://transparenta.eu' }))

describe('learning lesson route loader', () => {
  beforeEach(() => {
    vi.resetModules()
    routeStub.mockClear()
    notFoundMock.mockClear()
    getLearningPathByIdMock.mockReset()
    preloadModuleContentMock.mockReset()
    preloadModuleContentMock.mockResolvedValue(undefined)
  })

  it('preloads the selected lesson content for SSR', async () => {
    getLearningPathByIdMock.mockReturnValue({
      modules: [
        {
          id: 'module-a',
          lessons: [
            {
              id: 'lesson-a',
              contentDir: 'citizen-foundations/lesson-a',
            },
          ],
        },
      ],
    })

    const { Route } = await import('./$lessonId')
    const routeWithLoader = Route as unknown as {
      loader: (input: Record<string, unknown>) => Promise<null>
      pendingMs: number
      pendingMinMs: number
    }

    await expect(
      routeWithLoader.loader({
        params: {
          lang: 'ro',
          pathId: 'path-a',
          moduleId: 'module-a',
          lessonId: 'lesson-a',
        },
      }),
    ).resolves.toEqual({ facts: LESSON_FACTS, siteUrl: 'https://transparenta.eu' })

    expect(getLearningPathByIdMock).toHaveBeenCalledWith('path-a')
    expect(preloadModuleContentMock).toHaveBeenCalledWith({
      contentDir: 'citizen-foundations/lesson-a',
      locale: 'ro',
    })
    expect(routeWithLoader.pendingMs).toBe(0)
    expect(routeWithLoader.pendingMinMs).toBe(250)
  })

  it('throws notFound when the path, module, or lesson is missing', async () => {
    const { Route } = await import('./$lessonId')
    const routeWithLoader = Route as unknown as {
      loader: (input: Record<string, unknown>) => Promise<null>
      pendingMs: number
      pendingMinMs: number
    }

    getLearningPathByIdMock.mockReturnValue(null)
    await expect(
      routeWithLoader.loader({
        params: {
          lang: 'en',
          pathId: 'missing-path',
          moduleId: 'module-a',
          lessonId: 'lesson-a',
        },
      }),
    ).rejects.toThrow('NOT_FOUND')

    getLearningPathByIdMock.mockReturnValue({ modules: [] })
    await expect(
      routeWithLoader.loader({
        params: {
          lang: 'en',
          pathId: 'path-a',
          moduleId: 'missing-module',
          lessonId: 'lesson-a',
        },
      }),
    ).rejects.toThrow('NOT_FOUND')

    getLearningPathByIdMock.mockReturnValue({
      modules: [
        {
          id: 'module-a',
          lessons: [],
        },
      ],
    })
    await expect(
      routeWithLoader.loader({
        params: {
          lang: 'en',
          pathId: 'path-a',
          moduleId: 'module-a',
          lessonId: 'missing-lesson',
        },
      }),
    ).rejects.toThrow('NOT_FOUND')

    expect(preloadModuleContentMock).not.toHaveBeenCalled()
  })
})
