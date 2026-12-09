import { render } from '@testing-library/react'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushHeldDeletes, holdDelete, type HeldKey, type HoldDeleteInput } from './held-delete'
import { useHeldDeleteFlush } from './use-held-delete-flush'

const sonner = vi.hoisted(() => {
  const options = new Map<string | number, { readonly onDismiss?: () => void }>()
  let next = 0
  const toast = Object.assign(
    vi.fn((_message: string, opts: { readonly onDismiss?: () => void }) => {
      next += 1
      options.set(next, opts)
      return next
    }),
    { dismiss: vi.fn((id: string | number) => options.get(id)?.onDismiss?.()) },
  )
  return { toast }
})
vi.mock('sonner', () => ({ toast: sonner.toast }))

type BeforeNavigate = (event: { readonly toLocation: { readonly pathname: string } }) => void

// One router for the file: the listeners installed by the first page stay bound to it for the app's life.
const fakeRouter = vi.hoisted(() => {
  const listeners = new Map<string, Set<(event: never) => void>>()
  return {
    subscribe: vi.fn((name: string, listener: (event: never) => void) => {
      const set = listeners.get(name) ?? new Set()
      set.add(listener)
      listeners.set(name, set)
      return () => set.delete(listener)
    }),
    emit(name: string, event: unknown) {
      for (const listener of listeners.get(name) ?? []) (listener as (event: unknown) => void)(event)
    },
  }
})
vi.mock('@tanstack/react-router', () => ({ useRouter: () => fakeRouter }))

// Set before the first render, so the one installation is counted.
const addWindowListener = vi.spyOn(window, 'addEventListener')
const addDocumentListener = vi.spyOn(document, 'addEventListener')

function Page() {
  useHeldDeleteFlush()
  return null
}

async function settle() {
  await new Promise<void>((resolve) => setImmediate(resolve))
}

let visibility: DocumentVisibilityState = 'visible'
function setVisibility(next: DocumentVisibilityState) {
  visibility = next
  document.dispatchEvent(new Event('visibilitychange'))
}

let counter = 0
let send: ReturnType<typeof vi.fn<() => Promise<void>>>
let onFailed: ReturnType<typeof vi.fn<(error: unknown) => void>>
let input: HoldDeleteInput

beforeEach(() => {
  counter += 1
  const key: HeldKey = `series:d${counter}`
  send = vi.fn<() => Promise<void>>(() => Promise.resolve())
  onFailed = vi.fn<(error: unknown) => void>()
  input = { key, notice: 'Seria a fost ștearsă.', undoLabel: 'Anulează', send, onFailed }
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility })
  visibility = 'visible'
})

afterEach(async () => {
  flushHeldDeletes()
  await settle()
  // The prototype's own getter comes back.
  Reflect.deleteProperty(document, 'visibilityState')
})

afterAll(() => {
  addWindowListener.mockRestore()
  addDocumentListener.mockRestore()
})

describe('useHeldDeleteFlush', () => {
  it('installs its listeners once however many pages call it', () => {
    const first = render(<Page />)
    const second = render(<Page />)
    first.unmount()
    second.unmount()
    render(<Page />).unmount()
    expect(addWindowListener.mock.calls.filter(([name]) => name === 'pagehide')).toHaveLength(1)
    expect(addDocumentListener.mock.calls.filter(([name]) => name === 'visibilitychange')).toHaveLength(1)
    expect(fakeRouter.subscribe).toHaveBeenCalledTimes(1)
    expect(fakeRouter.subscribe).toHaveBeenCalledWith('onBeforeNavigate', expect.any(Function))
  })

  it('keeps listening after the page that installed it is gone', () => {
    render(<Page />).unmount()
    holdDelete(input)
    window.dispatchEvent(new Event('pagehide'))
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('pagehide sends synchronously', () => {
    render(<Page />)
    holdDelete(input)
    window.dispatchEvent(new Event('pagehide'))
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('a refused send on pagehide is handled: no unhandled rejection, the row comes back, onFailed has the error', async () => {
    const unhandled = vi.fn()
    process.on('unhandledRejection', unhandled)
    try {
      render(<Page />)
      const refusal = new TypeError('Failed to fetch')
      send.mockRejectedValue(refusal)
      holdDelete(input)
      window.dispatchEvent(new Event('pagehide'))
      await settle()
      await settle()
      expect(unhandled).not.toHaveBeenCalled()
      expect(onFailed).toHaveBeenCalledTimes(1)
      expect(onFailed.mock.calls[0]?.[0]).toBe(refusal)
    } finally {
      process.off('unhandledRejection', unhandled)
    }
  })

  it('the tab going hidden sends once; coming back sends nothing more', () => {
    render(<Page />)
    holdDelete(input)
    setVisibility('hidden')
    expect(send).toHaveBeenCalledTimes(1)
    setVisibility('visible')
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('the tab coming back to visible does not send a hold', () => {
    render(<Page />)
    holdDelete(input)
    setVisibility('visible')
    expect(send).not.toHaveBeenCalled()
  })

  it('a route change off the hub sends; between the two hub paths it does not', () => {
    render(<Page />)
    holdDelete(input)
    fakeRouter.emit('onBeforeNavigate', { toLocation: { pathname: '/maps/datasets' } } satisfies Parameters<BeforeNavigate>[0])
    fakeRouter.emit('onBeforeNavigate', { toLocation: { pathname: '/maps/editor/' } } satisfies Parameters<BeforeNavigate>[0])
    expect(send).not.toHaveBeenCalled()
    fakeRouter.emit('onBeforeNavigate', { toLocation: { pathname: '/maps/editor/m1' } } satisfies Parameters<BeforeNavigate>[0])
    expect(send).toHaveBeenCalledTimes(1)
  })
})
