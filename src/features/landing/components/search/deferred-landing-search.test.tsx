import { act, StrictMode, type ReactNode } from 'react'
import { hydrateRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { QueryClientProvider } from '@tanstack/react-query'
import { Building2 } from 'lucide-react'
import { fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { createTestQueryClient, render, screen, waitFor } from '@/test/test-utils'
import type { EntitySearchHit } from '@/schemas/entity-search'

/**
 * The plain field and its hand-over to the combobox, rendered against the real
 * combobox and hook with only the router and the API replaced. The module is
 * imported afresh for each test: whether the combobox has loaded is the
 * document's state, and each test starts before it has. Its arrival is held
 * at a gate each test opens, so the hand-over lands where the test says — a
 * test runner's click spans tasks a browser's does not.
 */

const gate = vi.hoisted(() => {
  const state = { calls: 0, open: () => {}, fail: () => {}, promise: Promise.resolve(), freshPage: true, reloads: 0 }
  const reset = () => {
    state.calls = 0
    state.reloads = 0
    state.freshPage = true
    state.promise = new Promise<void>((resolve, reject) => {
      state.open = resolve
      state.fail = () => reject(new Error('Failed to fetch dynamically imported module'))
    })
    // A failure nobody waits for is not this test's error.
    state.promise.catch(() => undefined)
  }
  reset()
  return { state, reset }
})
vi.mock('@/lib/chunk-recovery', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/chunk-recovery')>()),
  quietImport: <T,>(load: () => Promise<T>) => {
    gate.state.calls += 1
    return gate.state.promise.then(load)
  },
  reloadForFreshCode: () => {
    gate.state.reloads += 1
    return gate.state.freshPage
  },
}))

const navigate = vi.fn()
const searchEntities = vi.fn()

vi.mock('@tanstack/react-router', async (original) => ({
  ...await original<typeof import('@tanstack/react-router')>(),
  useMatches: () => false,
  // The router's own props (`preload`) are no attributes of the anchor.
  Link: ({ children, to, preload: _preload, ...props }: { readonly children: ReactNode; readonly to: string; readonly preload?: unknown }) => (
    <a href={typeof to === 'string' ? to : '#'} {...props}>
      {children}
    </a>
  ),
  useNavigate: () => navigate,
  useSearch: () => ({}),
}))
vi.mock('@/features/entity-search/api/entity-search-api.live', () => ({
  searchEntitiesLive: (...args: readonly unknown[]) => searchEntities(...args),
}))
vi.mock('@/lib/analytics', () => ({
  Analytics: { EVENTS: { EntitySearchPerformed: 'performed', EntitySearchSelected: 'selected' }, capture: vi.fn() },
}))

const IASI: EntitySearchHit = {
  id: 'organization:4541580', title: 'Municipiul Iași', docType: 'organization',
  href: '/entities/4541580', isExternal: false, identifiers: ['4541580'],
  countyName: 'Iași', subtitle: null, snippet: null, roles: ['organization'],
  isActive: true, docId: null, docKey: '4541580', url: null, score: null,
}
const response = (hits: readonly EntitySearchHit[]) => ({
  hits, degraded: false,
  generation: { generationId: 'entities_build_1759593600000_k3x9q2', registryScopeKey: 'onrc:published:41:3:7' },
  companyScope: 'onrc:published:41:3:7', companyContribution: 'CURRENT', companyContributionReason: null,
  continuation: { candidatesReturned: hits.length, nextOffset: null },
})

const SCOPE = { label: 'Firme', Icon: Building2 }

function viewport({ narrow }: { readonly narrow: boolean }) {
  vi.mocked(window.matchMedia).mockImplementation((query: string) => ({
    matches: query.includes('max-width') ? narrow : false, media: query, onchange: null,
    addListener: vi.fn(), removeListener: vi.fn(),
    addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
  }))
}

/** The combobox's input carries Base UI's id; the plain field's has none. */
const isCombobox = (element: HTMLElement) => element.id.startsWith('base-ui')
const field = () => screen.getByRole<HTMLInputElement>('combobox')
const group = () => screen.getByRole('group', { name: 'Căutare' })
async function handedOver(timeout = 1000) {
  await waitFor(() => expect(isCombobox(field())).toBe(true), { timeout })
  return field()
}
/** Lets the combobox in. */
const arrive = () => gate.state.open()

async function load() {
  vi.resetModules()
  return import('./deferred-landing-search')
}

beforeEach(() => {
  gate.reset()
  navigate.mockReset()
  searchEntities.mockReset()
  searchEntities.mockResolvedValue(response([IASI]))
  viewport({ narrow: true })
})

describe('DeferredLandingSearch', () => {
  it('server-renders the combobox’s field at rest, without its code', async () => {
    const { DeferredLandingSearch } = await load()
    const { LandingSearch } = await import('./landing-search')
    const plain = renderToString(<DeferredLandingSearch className="hero" fixedScope={SCOPE} placeholder="Nume sau CUI..." autoFocus />)
    const real = renderToString(
      <QueryClientProvider client={createTestQueryClient()}>
        <LandingSearch className="hero" fixedScope={SCOPE} placeholder="Nume sau CUI..." autoFocus />
      </QueryClientProvider>,
    )
    // The same box, pill, input and hint, attribute for attribute, less what is Base UI's own:
    // its ids, its list state and the hidden form input it puts beside the field.
    const own = (html: string) =>
      html
        .replace(/<input id="[^"]*-hidden-input"[^>]*>/, '')
        .replace(/ id="[^"]*"/g, '')
        .replace(/ data-list-empty=""/g, '')
    expect(own(plain)).toBe(own(real))
    expect(plain).toContain('role="combobox"')
    expect(plain).not.toMatch(/autofocus/i)
    expect(plain).not.toContain('base-ui')
  })

  it('fetches the combobox when the field is focused, and hands it the text and the caret', async () => {
    const { DeferredLandingSearch } = await load()
    const user = userEvent.setup()
    render(<DeferredLandingSearch fixedScope={SCOPE} />, { queryClient: createTestQueryClient() })
    expect(isCombobox(field())).toBe(false)
    expect(gate.state.calls).toBe(0)

    await user.click(field())
    expect(gate.state.calls).toBe(1)
    await user.type(field(), 'Iaș')
    expect(isCombobox(field())).toBe(false)
    arrive()
    const input = await handedOver()
    expect(input).toHaveValue('Iaș')
    expect(input).toHaveFocus()
    expect(input.selectionStart).toBe(3)
    // Typing goes on in the combobox, which searches what both fields were given.
    await user.type(input, 'i')
    expect(input).toHaveValue('Iași')
    await waitFor(() => expect(searchEntities).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'Iași' }), expect.any(AbortSignal)))
    await waitFor(() => expect(screen.getAllByRole('option').map((row) => row.getAttribute('href'))).toEqual(['/entities/4541580']))
  })

  it('loses no character typed while the combobox arrives', async () => {
    const { DeferredLandingSearch } = await load()
    const user = userEvent.setup()
    render(<DeferredLandingSearch />, { queryClient: createTestQueryClient() })
    await user.click(field())
    await user.keyboard('Municipiul ')
    // The combobox lands while the reader is still typing.
    arrive()
    await user.keyboard('Iasi')
    const input = await handedOver()
    expect(input).toHaveValue('Municipiul Iasi')
    expect(input).toHaveFocus()
  })

  it('keeps what was typed into the server’s field before the page hydrated, through the hand-over', async () => {
    const { DeferredLandingSearch } = await load()
    const queryClient = createTestQueryClient()
    const container = document.createElement('div')
    container.innerHTML = renderToString(<DeferredLandingSearch fixedScope={SCOPE} />)
    document.body.appendChild(container)
    // The reader types into the server's markup while the page's code is still on its way.
    const serverInput = container.querySelector('input')!
    serverInput.focus()
    serverInput.value = 'Iași'
    serverInput.setSelectionRange(2, 2)

    let root: Root | undefined
    await act(async () => {
      root = hydrateRoot(
        container,
        <QueryClientProvider client={queryClient}>
          <DeferredLandingSearch fixedScope={SCOPE} />
        </QueryClientProvider>,
      )
    })
    try {
      // The same node, its text now the field's own: the clear button stands where the shortcut hint was.
      expect(field()).toBe(serverInput)
      expect(serverInput).toHaveValue('Iași')
      expect(screen.getByRole('button', { name: 'Șterge căutarea' })).toBeInTheDocument()
      expect(serverInput.selectionStart).toBe(2)

      arrive()
      const input = await handedOver()
      expect(input).toHaveValue('Iași')
      expect(input).toHaveFocus()
      expect(input.selectionStart).toBe(2)
    } finally {
      act(() => root?.unmount())
      container.remove()
    }
  })

  it('keeps the keyboard ring only for keyboard focus, across the hand-over', async () => {
    const { DeferredLandingSearch } = await load()
    const user = userEvent.setup()
    render(
      <>
        <button type="button">before</button>
        <DeferredLandingSearch />
      </>,
      { queryClient: createTestQueryClient() },
    )
    await user.click(screen.getByRole('button', { name: 'before' }))
    await user.tab()
    expect(field()).toHaveFocus()
    expect(group().className).toContain('outline-ring')
    arrive()
    await handedOver()
    expect(field()).toHaveFocus()
    expect(group().className).toContain('outline-ring')
  })

  it('hands the focus on the clear button to the combobox’s clear button', async () => {
    const { DeferredLandingSearch } = await load()
    const user = userEvent.setup()
    render(<DeferredLandingSearch />, { queryClient: createTestQueryClient() })
    await user.click(field())
    await user.keyboard('Iasi')
    await user.tab()
    expect(screen.getByRole('button', { name: /[Șș]terge/u })).toHaveFocus()
    arrive()
    await handedOver()
    const clear = screen.getByRole('button', { name: /[Șș]terge/u })
    expect(clear).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(field()).toHaveValue('')
  })

  it('says so when the combobox cannot load, once the reader uses the field, and asks for a fresh page to try again', async () => {
    const { DeferredLandingSearch } = await load()
    const user = userEvent.setup()
    render(<DeferredLandingSearch />, { queryClient: createTestQueryClient() })
    await user.click(field())
    gate.state.fail()
    await new Promise((resolve) => setTimeout(resolve, 0))
    // Nothing is said for a background fetch alone, and the page is not reloaded.
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(gate.state.reloads).toBe(0)
    await user.keyboard('Iasi')
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Căutarea nu a răspuns.')
    // The failure is kept: focusing again does not ask for the same code.
    const calls = gate.state.calls
    await user.click(field())
    expect(gate.state.calls).toBe(calls)
    await user.click(screen.getByRole('button', { name: 'Încearcă din nou' }))
    expect(gate.state.reloads).toBe(1)
  })

  it('asks for the combobox again in place where no fresh page can be had (offline)', async () => {
    const { DeferredLandingSearch } = await load()
    const user = userEvent.setup()
    render(<DeferredLandingSearch />, { queryClient: createTestQueryClient() })
    await user.click(field())
    gate.state.fail()
    await user.keyboard('Iasi')
    await screen.findByRole('alert')
    // Offline: the retry fetches again, and this time the code comes.
    gate.state.freshPage = false
    const failed = gate.state.calls
    gate.reset()
    gate.state.freshPage = false
    arrive()
    await user.click(screen.getByRole('button', { name: 'Încearcă din nou' }))
    expect(gate.state.calls).toBeGreaterThan(0)
    expect(failed).toBeGreaterThan(0)
    const input = await handedOver()
    expect(input).toHaveValue('Iasi')
  })

  it('draws no ring for a pointer’s focus, before or after the hand-over', async () => {
    const { DeferredLandingSearch } = await load()
    const user = userEvent.setup()
    render(<DeferredLandingSearch />, { queryClient: createTestQueryClient() })
    await user.click(field())
    expect(group().className).not.toContain('outline-ring')
    arrive()
    await handedOver()
    expect(field()).toHaveFocus()
    expect(group().className).not.toContain('outline-ring')
  })

  it('takes the focus on a wide viewport once, and the combobox does not take it again', async () => {
    viewport({ narrow: false })
    const { DeferredLandingSearch } = await load()
    const user = userEvent.setup()
    render(
      <>
        <DeferredLandingSearch autoFocus />
        <button type="button">elsewhere</button>
      </>,
      { queryClient: createTestQueryClient() },
    )
    expect(field()).toHaveFocus()
    expect(group().className).not.toContain('outline-ring')
    // The reader moves on before the combobox arrives; its mount must not pull them back.
    await user.click(screen.getByRole('button', { name: 'elsewhere' }))
    arrive()
    await handedOver()
    expect(screen.getByRole('button', { name: 'elsewhere' })).toHaveFocus()
  })

  it('leaves a narrow viewport unfocused, and fetches the combobox when the page is idle', async () => {
    const { DeferredLandingSearch } = await load()
    render(<DeferredLandingSearch autoFocus />, { queryClient: createTestQueryClient() })
    expect(field()).not.toHaveFocus()
    expect(gate.state.calls).toBe(0)
    arrive()
    // jsdom has no idle callback: the fallback delay brings it.
    await handedOver(3000)
    expect(field()).not.toHaveFocus()
  })

  it('waits for a composition to end before handing over', async () => {
    const { DeferredLandingSearch } = await load()
    render(<DeferredLandingSearch />, { queryClient: createTestQueryClient() })
    const input = field()
    fireEvent.compositionStart(input)
    fireEvent.focus(input)
    arrive()
    // The combobox is in, but the field is mid-word: it stays.
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(isCombobox(field())).toBe(false)
    fireEvent.change(input, { target: { value: 'ș' } })
    fireEvent.compositionEnd(input)
    const combobox = await handedOver()
    expect(combobox).toHaveValue('ș')
  })

  it('empties the plain field on Escape, as the combobox’s second Escape does', async () => {
    const { DeferredLandingSearch } = await load()
    render(<DeferredLandingSearch />, { queryClient: createTestQueryClient() })
    const input = field()
    fireEvent.change(input, { target: { value: 'Iasi' } })
    expect(input).toHaveValue('Iasi')
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(input).toHaveValue('')
  })

  it('focuses the plain field on mod+K, as the combobox does', async () => {
    const { DeferredLandingSearch } = await load()
    render(<DeferredLandingSearch />, { queryClient: createTestQueryClient() })
    fireEvent.keyDown(document.body, { key: 'k', code: 'KeyK', ctrlKey: true })
    expect(field()).toHaveFocus()
  })

  it('leaves ⌘K in the plain field, and in another field, to the browser', async () => {
    const { DeferredLandingSearch } = await load()
    render(
      <>
        <DeferredLandingSearch />
        <input aria-label="Alt câmp" />
      </>,
      { queryClient: createTestQueryClient() },
    )
    const input = field()
    input.focus()
    expect(fireEvent.keyDown(input, { key: 'k', code: 'KeyK', ctrlKey: true })).toBe(true)
    expect(input).toHaveFocus()
    const other = screen.getByRole('textbox', { name: 'Alt câmp' })
    other.focus()
    expect(fireEvent.keyDown(other, { key: 'k', code: 'KeyK', ctrlKey: true })).toBe(true)
    expect(other).toHaveFocus()
  })

  it('fetches the combobox when the landing’s code asks, before any field mounts, once and quietly', async () => {
    const { DeferredLandingSearch, preloadCombobox } = await load()
    preloadCombobox()
    preloadCombobox()
    expect(gate.state.calls).toBe(1)
    arrive()
    await new Promise((resolve) => setTimeout(resolve, 50))
    render(<DeferredLandingSearch />, { queryClient: createTestQueryClient() })
    expect(isCombobox(field())).toBe(true)
  })

  it('where the landing’s early fetch fails, keeps the plain field and the page, and says so only once the reader types', async () => {
    const { DeferredLandingSearch, preloadCombobox } = await load()
    const user = userEvent.setup()
    preloadCombobox()
    gate.state.fail()
    await new Promise((resolve) => setTimeout(resolve, 0))
    render(<DeferredLandingSearch />, { queryClient: createTestQueryClient() })
    expect(isCombobox(field())).toBe(false)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await user.click(field())
    // The failure is kept: the field does not ask for the same code again, and nothing reloads.
    expect(gate.state.calls).toBe(1)
    expect(gate.state.reloads).toBe(0)
    await user.keyboard('Iasi')
    expect(await screen.findByRole('alert')).toHaveTextContent('Căutarea nu a răspuns.')
    await user.click(screen.getByRole('button', { name: 'Încearcă din nou' }))
    expect(gate.state.reloads).toBe(1)
  })

  it('draws the combobox at once where it has loaded already', async () => {
    const { DeferredLandingSearch } = await load()
    const user = userEvent.setup()
    const first = render(<DeferredLandingSearch />, { queryClient: createTestQueryClient() })
    arrive()
    await user.click(field())
    await handedOver()
    first.unmount()
    render(<DeferredLandingSearch />, { queryClient: createTestQueryClient() })
    expect(isCombobox(field())).toBe(true)
  })
})

describe('DeferredLandingSearch with a starting term (the landing’s /?q=)', () => {
  /** Server HTML for a field, put in the document as a page would get it. */
  function serve(element: ReactNode) {
    const container = document.createElement('div')
    container.innerHTML = renderToString(element)
    document.body.appendChild(container)
    return container
  }

  it('server-renders the term in the field, with the clear button in place of the shortcut hint', async () => {
    const { DeferredLandingSearch } = await load()
    const html = renderToString(<DeferredLandingSearch initialTerm="Iași" />)
    expect(html).toContain('value="Iași"')
    expect(html).toContain('aria-label="Șterge căutarea"')
  })

  it('shows markup-like text literally and adds no element', async () => {
    const { DeferredLandingSearch } = await load()
    const text = '<img src=x onerror="alert(1)"> & "q"'
    const container = serve(<DeferredLandingSearch initialTerm={text} />)
    try {
      expect(container.querySelector('img')).toBeNull()
      expect(container.querySelector('input')).toHaveValue(text)
    } finally {
      container.remove()
    }
  })

  it.each([
    ['replaced it', 'Cluj', 1],
    ['deleted it all', '', 0],
  ])('hydrates the server’s node with no error, and keeps what the reader did before: %s', async (_case, typed, caret) => {
    const { DeferredLandingSearch } = await load()
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const element = <DeferredLandingSearch initialTerm="Iași" />
    const container = serve(element)
    const serverInput = container.querySelector('input')!
    serverInput.focus()
    serverInput.value = typed
    serverInput.setSelectionRange(caret, caret)
    let root: Root | undefined
    try {
      await act(async () => {
        root = hydrateRoot(container, <QueryClientProvider client={createTestQueryClient()}>{element}</QueryClientProvider>)
      })
      expect(field()).toBe(serverInput)
      expect(serverInput).toHaveValue(typed)
      expect(serverInput.selectionStart).toBe(caret)
      arrive()
      const input = await handedOver()
      expect(input).toHaveValue(typed)
      expect(input).toHaveFocus()
      expect(errors).not.toHaveBeenCalled()
    } finally {
      errors.mockRestore()
      act(() => root?.unmount())
      container.remove()
    }
  })

  it('leaves the clear button the reader focused before hydration focused, on a wide viewport, through the hand-over', async () => {
    viewport({ narrow: false })
    const { DeferredLandingSearch } = await load()
    const element = <DeferredLandingSearch autoFocus initialTerm="Iași" />
    const container = serve(element)
    const serverClear = container.querySelector<HTMLButtonElement>('button[aria-label="Șterge căutarea"]')!
    serverClear.focus()
    let root: Root | undefined
    try {
      await act(async () => {
        root = hydrateRoot(
          container,
          <StrictMode>
            <QueryClientProvider client={createTestQueryClient()}>{element}</QueryClientProvider>
          </StrictMode>,
        )
      })
      expect(serverClear).toHaveFocus()
      arrive()
      await handedOver()
      expect(screen.getByRole('button', { name: /[Șș]terge/u })).toHaveFocus()
    } finally {
      act(() => root?.unmount())
      container.remove()
    }
  })

  it('where the combobox has loaded already, takes no focus the reader has put elsewhere', async () => {
    viewport({ narrow: false })
    const { DeferredLandingSearch } = await load()
    const first = render(<DeferredLandingSearch />, { queryClient: createTestQueryClient() })
    arrive()
    await handedOver(3000)
    first.unmount()
    const elsewhere = document.createElement('button')
    document.body.appendChild(elsewhere)
    elsewhere.focus()
    try {
      render(<DeferredLandingSearch autoFocus initialTerm="Iași" />, { queryClient: createTestQueryClient() })
      expect(isCombobox(field())).toBe(true)
      await new Promise((resolve) => setTimeout(resolve, 50))
      expect(elsewhere).toHaveFocus()
    } finally {
      elsewhere.remove()
    }
  })

  describe('where the combobox arrived before the page hydrated (the landing fetches it with its code)', () => {
    async function loadedEarly() {
      const module = await load()
      module.preloadCombobox()
      arrive()
      await gate.state.promise
      await import('./landing-search')
      await new Promise((resolve) => setTimeout(resolve, 0))
      // Loaded for sure: a field mounted on the client draws the combobox at once.
      const probe = render(<module.DeferredLandingSearch />, { queryClient: createTestQueryClient() })
      expect(isCombobox(field())).toBe(true)
      probe.unmount()
      return module
    }

    it('hydrates the plain field with no error, then hands over what was typed, the focus and the caret', async () => {
      viewport({ narrow: false })
      const { DeferredLandingSearch } = await loadedEarly()
      const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      const element = <DeferredLandingSearch autoFocus />
      const container = serve(element)
      const serverInput = container.querySelector('input')!
      serverInput.focus()
      serverInput.value = 'Iași'
      serverInput.setSelectionRange(2, 2)
      let root: Root | undefined
      try {
        await act(async () => {
          root = hydrateRoot(container, <QueryClientProvider client={createTestQueryClient()}>{element}</QueryClientProvider>)
        })
        const input = await handedOver()
        expect(input).toHaveValue('Iași')
        expect(input).toHaveFocus()
        expect(input.selectionStart).toBe(2)
        expect(errors).not.toHaveBeenCalled()
      } finally {
        errors.mockRestore()
        act(() => root?.unmount())
        container.remove()
      }
    }, 10_000)

    it('hands over the clear button the reader focused before hydration', async () => {
      viewport({ narrow: false })
      const { DeferredLandingSearch } = await loadedEarly()
      const element = <DeferredLandingSearch autoFocus initialTerm="Iași" />
      const container = serve(element)
      container.querySelector<HTMLButtonElement>('button[aria-label="Șterge căutarea"]')!.focus()
      let root: Root | undefined
      try {
        await act(async () => {
          root = hydrateRoot(container, <QueryClientProvider client={createTestQueryClient()}>{element}</QueryClientProvider>)
        })
        await handedOver()
        expect(screen.getByRole('button', { name: /[Șș]terge/u })).toHaveFocus()
      } finally {
        act(() => root?.unmount())
        container.remove()
      }
    }, 10_000)

    it('takes over in a task after hydration’s, never inside the event that hydrated the field', async () => {
      // A press that lands while the page hydrates hydrates the field inside its pointerdown. A swap there removes the
      // node the browser's mousedown then focuses, and the focus falls to the page: typing went nowhere (Chrome, 4x).
      viewport({ narrow: false })
      const { DeferredLandingSearch } = await loadedEarly()
      const element = <DeferredLandingSearch autoFocus />
      const container = serve(element)
      const serverInput = container.querySelector('input')!
      let root: Root | undefined
      try {
        act(() => {
          root = hydrateRoot(container, <QueryClientProvider client={createTestQueryClient()}>{element}</QueryClientProvider>)
        })
        expect(field()).toBe(serverInput)
        const input = await handedOver()
        expect(input).toHaveFocus()
      } finally {
        act(() => root?.unmount())
        container.remove()
      }
    }, 10_000)

    // An IME's word in progress (Gboard's „Clu") begun before the page's code: the field saw no `compositionstart`; the
    // landing's head did (`window.__searchComposing`). Replacing the input then would cut the word: letters lost or doubled.
    async function composingBeforeHydration(DeferredLandingSearch: Awaited<ReturnType<typeof loadedEarly>>['DeferredLandingSearch']) {
      const element = <DeferredLandingSearch autoFocus />
      const container = serve(element)
      const serverInput = container.querySelector('input')!
      serverInput.focus()
      serverInput.value = 'Clu'
      ;(window as { __searchComposing?: number }).__searchComposing = 1
      let root: Root | undefined
      await act(async () => {
        root = hydrateRoot(container, <QueryClientProvider client={createTestQueryClient()}>{element}</QueryClientProvider>)
      })
      // Past the task the hand-over would otherwise take.
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 20))
      })
      const cleanUp = () => {
        delete (window as { __searchComposing?: number }).__searchComposing
        act(() => root?.unmount())
        container.remove()
      }
      return { serverInput, cleanUp }
    }

    it('keeps the plain field through a composition begun before hydration, and hands over once it ends', async () => {
      viewport({ narrow: false })
      const { DeferredLandingSearch } = await loadedEarly()
      const { serverInput, cleanUp } = await composingBeforeHydration(DeferredLandingSearch)
      try {
        expect(field()).toBe(serverInput)
        expect(serverInput).toHaveFocus()
        ;(window as { __searchComposing?: number }).__searchComposing = 0
        fireEvent.compositionEnd(serverInput)
        const input = await handedOver()
        expect(input).toHaveValue('Clu')
        expect(input).toHaveFocus()
      } finally {
        cleanUp()
      }
    }, 10_000)

    it('hands over once the focus leaves a field still composing', async () => {
      viewport({ narrow: false })
      const { DeferredLandingSearch } = await loadedEarly()
      const { serverInput, cleanUp } = await composingBeforeHydration(DeferredLandingSearch)
      try {
        expect(field()).toBe(serverInput)
        act(() => serverInput.blur())
        const input = await handedOver()
        expect(input).toHaveValue('Clu')
        expect(input).not.toHaveFocus()
      } finally {
        cleanUp()
      }
    }, 10_000)

    it('takes no focus the reader put elsewhere before hydration', async () => {
      viewport({ narrow: false })
      const { DeferredLandingSearch } = await loadedEarly()
      const elsewhere = document.createElement('button')
      document.body.appendChild(elsewhere)
      elsewhere.focus()
      const element = <DeferredLandingSearch autoFocus />
      const container = serve(element)
      let root: Root | undefined
      try {
        await act(async () => {
          root = hydrateRoot(container, <QueryClientProvider client={createTestQueryClient()}>{element}</QueryClientProvider>)
        })
        await handedOver()
        expect(elsewhere).toHaveFocus()
      } finally {
        act(() => root?.unmount())
        container.remove()
        elsewhere.remove()
      }
    }, 10_000)
  })

  it('holds the hand-over for a composition its field saw begin only through its input (begun before hydration)', async () => {
    const { DeferredLandingSearch } = await load()
    render(<DeferredLandingSearch initialTerm="Iași" />, { queryClient: createTestQueryClient() })
    const input = field()
    fireEvent.input(input, { target: { value: 'Iașiș' }, isComposing: true })
    arrive()
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(isCombobox(field())).toBe(false)
    fireEvent.compositionEnd(input)
    const combobox = await handedOver()
    expect(combobox).toHaveValue('Iașiș')
  })

  it('fetches the combobox at once for a queryable term, and at idle for a short one', async () => {
    const { DeferredLandingSearch } = await load()
    const short = render(<DeferredLandingSearch initialTerm="Ia" />, { queryClient: createTestQueryClient() })
    expect(gate.state.calls).toBe(0)
    short.unmount()
    render(<DeferredLandingSearch initialTerm="Iași" />, { queryClient: createTestQueryClient() })
    expect(gate.state.calls).toBe(1)
  })

  it('on a wide viewport, focuses the term with the caret after it, and shows its results once the combobox is in', async () => {
    viewport({ narrow: false })
    const { DeferredLandingSearch } = await load()
    render(<DeferredLandingSearch autoFocus initialTerm="Iași" />, { queryClient: createTestQueryClient() })
    expect(field()).toHaveFocus()
    expect(field().selectionStart).toBe(4)
    expect(field().selectionEnd).toBe(4)
    arrive()
    const input = await handedOver()
    expect(input).toHaveFocus()
    expect(input.selectionStart).toBe(4)
    await waitFor(() => expect(searchEntities).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'Iași' }), expect.any(AbortSignal)))
    await waitFor(() => expect(screen.getAllByRole('option').map((row) => row.getAttribute('href'))).toEqual(['/entities/4541580']))
  })

  it('where the combobox has loaded already, it takes the term, the focus and the caret, and shows the results', async () => {
    viewport({ narrow: false })
    const { DeferredLandingSearch } = await load()
    const first = render(<DeferredLandingSearch />, { queryClient: createTestQueryClient() })
    arrive()
    await handedOver(3000)
    first.unmount()
    render(<DeferredLandingSearch autoFocus initialTerm="Iași" />, { queryClient: createTestQueryClient() })
    const input = field()
    expect(isCombobox(input)).toBe(true)
    expect(input).toHaveValue('Iași')
    await waitFor(() => expect(input).toHaveFocus())
    expect(input.selectionStart).toBe(4)
    await waitFor(() => expect(screen.getAllByRole('option').map((row) => row.getAttribute('href'))).toEqual(['/entities/4541580']))
  })

  it('on a phone, shows the term without taking focus, and opens the results on the first tap', async () => {
    const { DeferredLandingSearch } = await load()
    const user = userEvent.setup()
    render(<DeferredLandingSearch autoFocus initialTerm="Iași" />, { queryClient: createTestQueryClient() })
    expect(field()).not.toHaveFocus()
    expect(field()).toHaveValue('Iași')
    arrive()
    const input = await handedOver()
    expect(input).not.toHaveFocus()
    expect(screen.queryAllByRole('option')).toHaveLength(0)
    await user.click(input)
    await waitFor(() => expect(screen.getAllByRole('option').map((row) => row.getAttribute('href'))).toEqual(['/entities/4541580']))
  })
})

describe('DeferredLandingSearch with autoFocusInView (the landing hero on a short window)', () => {
  /*
   * The hero's field is ≈370px down the page; on a short desktop window that is below the fold, and a plain focus()
   * scrolled the page to it once the page hydrated. jsdom lays nothing out and never scrolls, so the field is placed
   * by hand and what is checked is the focus call itself: none below the fold, and none that may scroll.
   */
  const realRect = HTMLElement.prototype.getBoundingClientRect
  function placeField(top: number) {
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return this instanceof HTMLInputElement
        ? ({ top, bottom: top + 28, left: 40, right: 640, width: 600, height: 28, x: 40, y: top, toJSON: () => ({}) } as DOMRect)
        : realRect.call(this)
    })
    const focus = vi.spyOn(HTMLElement.prototype, 'focus')
    onTestFinished(() => {
      rect.mockRestore()
      focus.mockRestore()
    })
    /** Each focus() the inputs were given, by its options. */
    return () => focus.mock.calls.filter((_, index) => focus.mock.contexts[index] instanceof HTMLInputElement).map(([options]) => options)
  }
  // jsdom's window is 1024×768.
  const BELOW_THE_FOLD = 800
  const ON_SCREEN = 370

  beforeEach(() => viewport({ narrow: false }))

  it('leaves a field below the fold unfocused, and the combobox that replaces it takes no focus either', async () => {
    const inputFocuses = placeField(BELOW_THE_FOLD)
    const { DeferredLandingSearch } = await load()
    render(<DeferredLandingSearch autoFocus autoFocusInView />, { queryClient: createTestQueryClient() })
    expect(field()).not.toHaveFocus()
    arrive()
    await handedOver(3000)
    expect(field()).not.toHaveFocus()
    expect(inputFocuses()).toEqual([])
  })

  it('focuses a field on screen without scrolling, and the hand-over keeps the focus without scrolling', async () => {
    const inputFocuses = placeField(ON_SCREEN)
    const { DeferredLandingSearch } = await load()
    render(<DeferredLandingSearch autoFocus autoFocusInView />, { queryClient: createTestQueryClient() })
    expect(field()).toHaveFocus()
    arrive()
    const input = await handedOver()
    expect(input).toHaveFocus()
    expect(inputFocuses()).toEqual([{ preventScroll: true }, { preventScroll: true }])
  })

  it('where the combobox has loaded already, takes no focus below the fold and focuses on screen without scrolling', async () => {
    const inputFocuses = placeField(BELOW_THE_FOLD)
    const { DeferredLandingSearch } = await load()
    const first = render(<DeferredLandingSearch />, { queryClient: createTestQueryClient() })
    arrive()
    await handedOver(3000)
    first.unmount()
    const below = render(<DeferredLandingSearch autoFocus autoFocusInView />, { queryClient: createTestQueryClient() })
    expect(isCombobox(field())).toBe(true)
    expect(field()).not.toHaveFocus()
    expect(inputFocuses()).toEqual([])
    below.unmount()
    placeField(ON_SCREEN)
    render(<DeferredLandingSearch autoFocus autoFocusInView initialTerm="Iași" />, { queryClient: createTestQueryClient() })
    await waitFor(() => expect(field()).toHaveFocus())
    expect(field().selectionStart).toBe(4)
    expect(inputFocuses()).toEqual([{ preventScroll: true }])
  })

  it('keeps ⌘K and the reader’s own focus on a field below the fold', async () => {
    placeField(BELOW_THE_FOLD)
    const { DeferredLandingSearch } = await load()
    const user = userEvent.setup()
    render(<DeferredLandingSearch autoFocus autoFocusInView />, { queryClient: createTestQueryClient() })
    expect(field()).not.toHaveFocus()
    fireEvent.keyDown(document.body, { key: 'k', code: 'KeyK', ctrlKey: true })
    expect(field()).toHaveFocus()
    await user.type(field(), 'Iasi')
    arrive()
    const input = await handedOver()
    expect(input).toHaveFocus()
    expect(input).toHaveValue('Iasi')
  })

  it('is the landing’s rule only: without it, a field below the fold is focused as before', async () => {
    placeField(BELOW_THE_FOLD)
    const { DeferredLandingSearch } = await load()
    render(<DeferredLandingSearch autoFocus />, { queryClient: createTestQueryClient() })
    expect(field()).toHaveFocus()
  })
})
