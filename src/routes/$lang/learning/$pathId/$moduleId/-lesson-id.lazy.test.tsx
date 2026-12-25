import type { ComponentType } from 'react'
import { render, screen } from '@/test/test-utils'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@tanstack/react-router', () => ({
  createLazyFileRoute: () => (options: Record<string, unknown>) => ({
    ...options,
    options,
  }),
}))

vi.mock('@/features/learning/components/player/LessonPlayer', () => ({
  LessonPlayer: () => <div>Lesson player</div>,
}))

vi.mock('@/features/learning/components/player/lesson-player-shell', () => ({
  LessonRoutePending: () => <div>Learning pending shell</div>,
}))

vi.mock('@/features/learning/hooks/use-auto-onboarding', () => ({
  useAutoOnboarding: vi.fn(),
}))

const preloadModuleContent = vi.hoisted(() => vi.fn<(input: unknown) => Promise<void>>())
vi.mock('@/features/learning/utils/module-content-resource', () => ({ preloadModuleContent }))

describe('learning lesson lazy route', () => {
  it('asks for the text of the lesson in the address before the browser takes the page over, and waits for it', async () => {
    let arrive = () => undefined as void
    preloadModuleContent.mockReturnValueOnce(new Promise((resolve) => (arrive = () => resolve(undefined))))
    window.history.replaceState(null, '', '/ro/learning/budget-basics/budget-basics/pb101-what-is-a-budget')
    try {
      const { Route } = await import('./$lessonId.lazy')
      const { preload } = Route.options.component as unknown as { readonly preload: () => Promise<void> }
      const ready = vi.fn()
      const reading = preload().then(ready)
      await vi.waitFor(() => expect(preloadModuleContent).toHaveBeenCalledExactlyOnceWith({ contentDir: 'citizen-foundations/01-what-is-a-budget', locale: 'ro' }))
      await new Promise((resolve) => setTimeout(resolve, 0))
      expect(ready).not.toHaveBeenCalled()
      arrive()
      await reading
      expect(ready).toHaveBeenCalled()
    } finally {
      window.history.replaceState(null, '', '/')
    }
  })

  it('registers a route pending component for lesson transitions', async () => {
    const { Route } = await import('./$lessonId.lazy')

    expect(Route.options.pendingComponent).toBeTypeOf('function')

    const PendingComponent = Route.options.pendingComponent as ComponentType
    render(<PendingComponent />)

    expect(screen.getByText('Learning pending shell')).toBeInTheDocument()
  })
})
