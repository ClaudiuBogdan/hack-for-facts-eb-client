import { act, type ComponentType, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { getSsrStatus } from '@tanstack/react-router/ssr/server'
import { hydrateRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getEmptyLearningGuestProgress } from '@/features/learning/schemas/progress'
import { AuthProvider } from '@/lib/auth'

/**
 * A learning path and a lesson as the server sends them: the text a guest reads is in the HTML, and the browser takes
 * it over, also while the lesson's own code is still on its way; a returning reader's progress comes in place.
 */

/** The lesson's text as the build compiles it, with the two controls every lesson ends on. */
const lesson = vi.hoisted(() => ({ loaded: true, wait: undefined as Promise<void> | undefined, arrive: () => undefined as void }))
vi.mock('@/features/learning/utils/module-content-resource', () => {
  const Text = ({ components: { Quiz, MarkComplete } }: { readonly components: Record<string, ComponentType<Record<string, unknown>>> }) => (
    <>
      <h1>Bugetul tău invizibil</h1>
      <p>În fiecare zi folosești lucruri plătite din bugetul public.</p>
      <Quiz id="q1" question="Cine aprobă bugetul local?" options={[{ id: 'a', text: 'Consiliul local', isCorrect: true }, { id: 'b', text: 'Guvernul', isCorrect: false }]} explanation="Consiliul local îl aprobă." />
      <MarkComplete />
    </>
  )
  const read = () => {
    if (!lesson.loaded) throw lesson.wait
    return { default: Text }
  }
  return {
    preloadModuleContent: async () => lesson.wait,
    readModuleContent: read,
    getModuleContentErrorMessage: () => null,
    learningContentLocales: () => ['ro', 'en'],
  }
})

const PATH = '/ro/learning/budget-basics'
const LESSON = `${PATH}/budget-basics/pb101-what-is-a-budget`
const SNAPSHOT_KEY = 'learning_progress_snapshot'

async function routerAt(address: string, isServer: boolean) {
  const [layout, layoutLazy, path, page] = await Promise.all([import('./route'), import('./route.lazy'), import('./$pathId/index'), import('./$pathId/$moduleId/$lessonId')])
  // The site's root has a not-found page of its own: a route's must be known by the time its loader answers.
  const root = createRootRoute({ notFoundComponent: () => <p>Pagina rădăcinii</p> })
  type Built = { update: (options: object) => Built; lazy: (load: () => Promise<unknown>) => Built; addChildren: (children: readonly unknown[]) => Built }
  const parent = (layout.Route as unknown as Built).update({ id: '/$lang/learning', path: '/$lang/learning', getParentRoute: () => root }).lazy(async () => layoutLazy.Route)
  const router = createRouter({
    routeTree: root.addChildren([
      parent.addChildren([
        (path.Route as unknown as Built).update({ id: '/$pathId/', path: '/$pathId/', getParentRoute: () => parent }).lazy(async () => (await import('./$pathId/index.lazy')).Route),
        (page.Route as unknown as Built).update({ id: '/$pathId/$moduleId/$lessonId', path: '/$pathId/$moduleId/$lessonId', getParentRoute: () => parent }).lazy(async () => (await import('./$pathId/$moduleId/$lessonId.lazy')).Route),
      ]) as never,
    ]),
    history: createMemoryHistory({ initialEntries: [address] }),
    isServer,
  })
  await router.load()
  return router
}
/** The status the server answers with: the router keeps one only where it runs as the server's. */
const statusAt = async (address: string) => getSsrStatus(await routerAt(address, true))
async function pageAt(address: string): Promise<ReactNode> {
  const router = await routerAt(address, false)
  return (
    <QueryClientProvider client={new QueryClient()}>
      <AuthProvider>
        <RouterProvider router={router as never} />
      </AuthProvider>
    </QueryClientProvider>
  )
}

let root: Root | null = null
async function open(address: string) {
  const box = document.createElement('div')
  box.innerHTML = renderToString(await pageAt(address))
  document.body.append(box)
  const served = { text: box.textContent ?? '', headings: [...box.querySelectorAll('h1')].map((heading) => heading.textContent), nodes: [...box.querySelectorAll('h1, h2, p')], links: [...box.querySelectorAll('a')].map((link) => link.getAttribute('href')) }
  const errors: unknown[] = []
  const hydrate = async () => {
    const page = await pageAt(address)
    await act(async () => {
      root = hydrateRoot(box, page, { onRecoverableError: (error) => errors.push(error) })
    })
    await act(async () => new Promise((resolve) => setTimeout(resolve, 50)))
  }
  return { box, served, errors, hydrate }
}
const gone = (nodes: readonly Element[]) => nodes.filter((node) => !node.isConnected).map((node) => node.textContent)

describe('the learning pages in the server\'s HTML', () => {
  beforeEach(() => {
    localStorage.clear()
    lesson.loaded = true
    lesson.wait = undefined
  })
  afterEach(() => {
    act(() => root?.unmount())
    root = null
    document.body.innerHTML = ''
  })

  it('a path: its name, what it is about and every lesson as a link', async () => {
    const { served, errors, hydrate, box } = await open(PATH)
    expect(served.headings).toEqual(['Bazele Bugetelor'])
    expect(served.links).toContain(LESSON)
    await hydrate()
    expect(errors).toEqual([])
    expect(gone(served.nodes)).toEqual([])
    expect(box.textContent).toBe(served.text)
  })

  it('a path that is none: the page says so, with a 404', async () => {
    const { served } = await open('/ro/learning/niciun-traseu')
    expect(await statusAt('/ro/learning/niciun-traseu')).toBe(404)
    expect(await statusAt(PATH)).toBe(200)
    expect(served.text).toContain('Path not found')
    expect(served.text).not.toContain('Pagina rădăcinii')
    expect(served.links).toContain('/ro/learning')
  })

  it('a lesson: its whole text and its questions', async () => {
    const { served, errors, hydrate } = await open(LESSON)
    expect(served.headings).toEqual(['Bugetul tău invizibil'])
    expect(served.text).toContain('plătite din bugetul public')
    expect(served.text).toContain('Cine aprobă bugetul local?')
    await hydrate()
    expect(errors).toEqual([])
    expect(gone(served.nodes)).toEqual([])
  })

  it('hides no part of a lesson until the scripts run', async () => {
    const { box, served } = await open(LESSON)
    expect(served.headings).toHaveLength(1)
    expect([...box.querySelectorAll('h1, h3, p, button')].filter((element) => element.closest('[style*="opacity:0"]')).map((element) => element.textContent)).toEqual([])
  })

  it('takes a lesson over only once its code is here, so the served text never gives way to a skeleton', async () => {
    const { box, served, errors, hydrate } = await open(LESSON)
    lesson.loaded = false
    lesson.wait = new Promise((resolve) => (lesson.arrive = resolve))
    const taken = hydrate()
    await new Promise((resolve) => setTimeout(resolve, 30))
    expect(box.textContent).toBe(served.text)
    lesson.loaded = true
    lesson.arrive()
    await taken
    expect(errors).toEqual([])
    expect(gone(served.nodes)).toEqual([])
    // The browser's first page runs no loader: the component itself asks for the text (`preload`), and the router waits.
    const { Route } = await import('./$pathId/$moduleId/$lessonId.lazy')
    expect((Route.options.component as { preload?: unknown }).preload).toBeTypeOf('function')
  })

  it('brings a returning reader\'s progress in place, and writes nothing over it', async () => {
    const stored = {
      ...getEmptyLearningGuestProgress(),
      onboarding: { pathId: 'budget-basics', relatedPaths: [], completedAt: '2026-12-20T09:00:00.000Z' },
      content: { 'pb101-what-is-a-budget': { contentId: 'pb101-what-is-a-budget', status: 'completed', score: 100, lastAttemptAt: '2026-12-20T10:00:00.000Z', completedAt: '2026-12-20T10:00:00.000Z', contentVersion: 'v1' } },
    }
    localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(stored))
    const path = await open(PATH)
    expect(path.served.text).toContain('0/4')
    await path.hydrate()
    expect(path.box.textContent).toContain('1/4')
    expect(gone(path.served.nodes)).toEqual([])
    act(() => root?.unmount())
    document.body.innerHTML = ''

    const page = await open(LESSON)
    await page.hydrate()
    expect(page.errors).toEqual([])
    expect(gone(page.served.nodes.filter((node) => node.tagName === 'H1'))).toEqual([])
    expect(localStorage.getItem(SNAPSHOT_KEY)).toBe(JSON.stringify(stored))
    expect(localStorage.getItem('learning_progress_events')).toBeNull()
  })
})
