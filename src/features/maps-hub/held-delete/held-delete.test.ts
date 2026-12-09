import { act, renderHook } from '@testing-library/react'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushHeldDeletes, HELD_DELETE_MS, holdDelete, useHeldDeleteKeys, type HeldKey, type HoldDeleteInput } from './held-delete'

interface ToastOptions {
  readonly duration: number
  readonly action: { readonly label: string; readonly onClick: () => void }
  readonly onAutoClose: () => void
  readonly onDismiss: () => void
}

// A callable `toast` whose `dismiss(id)` fires that toast's `onDismiss`, as sonner does.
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

const toast = sonner.toast

function lastToast(): ToastOptions {
  const call = toast.mock.lastCall
  if (!call) throw new Error('no notice')
  return call[1] as unknown as ToastOptions
}

function heldKeys(): ReadonlySet<HeldKey> {
  const { result, unmount } = renderHook(() => useHeldDeleteKeys())
  const keys = result.current
  unmount()
  return keys
}

async function settle() {
  await new Promise<void>((resolve) => setTimeout(resolve, 0))
}

let counter = 0
let key: HeldKey
let send: ReturnType<typeof vi.fn<() => Promise<void>>>
let onSent: ReturnType<typeof vi.fn<() => void>>
let onFailed: ReturnType<typeof vi.fn<(error: unknown) => void>>
let input: HoldDeleteInput

beforeEach(() => {
  counter += 1
  key = `series:d${counter}`
  toast.mockClear()
  toast.dismiss.mockClear()
  send = vi.fn<() => Promise<void>>(() => Promise.resolve())
  onSent = vi.fn<() => void>()
  onFailed = vi.fn<(error: unknown) => void>()
  input = { key, notice: 'Seria „Populație” a fost ștearsă.', undoLabel: 'Anulează', send, onSent, onFailed }
})

afterEach(async () => {
  flushHeldDeletes()
  await settle()
})

describe('holdDelete', () => {
  it('hides the item at once and sends when the notice closes', async () => {
    holdDelete(input)
    expect(heldKeys()).toContain(key)
    expect(send).not.toHaveBeenCalled()
    lastToast().onAutoClose()
    expect(send).toHaveBeenCalledTimes(1)
    await settle()
    expect(onSent).toHaveBeenCalledTimes(1)
    expect(heldKeys()).not.toContain(key)
  })

  it('shows the notice for 8 s with the translated text and undo label', () => {
    holdDelete(input)
    expect(HELD_DELETE_MS).toBe(8000)
    expect(toast).toHaveBeenCalledWith('Seria „Populație” a fost ștearsă.', expect.objectContaining({ duration: 8000 }))
    expect(lastToast().action.label).toBe('Anulează')
  })

  it('sends when the notice is dismissed', () => {
    holdDelete(input)
    lastToast().onDismiss()
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('undo releases it: a dismiss after the click sends nothing', () => {
    holdDelete(input)
    lastToast().action.onClick()
    lastToast().onDismiss()
    lastToast().onAutoClose()
    expect(send).not.toHaveBeenCalled()
    expect(onSent).not.toHaveBeenCalled()
    expect(onFailed).not.toHaveBeenCalled()
    expect(heldKeys()).not.toContain(key)
  })

  it('ignores a second hold of the same key', () => {
    holdDelete(input)
    holdDelete(input)
    expect(toast).toHaveBeenCalledTimes(1)
  })

  it('keeps the row hidden while the request is out, sends once, and ignores a hold or undo meanwhile', async () => {
    let finish: () => void = () => {}
    send.mockReturnValue(
      new Promise<void>((resolve) => {
        finish = resolve
      }),
    )
    holdDelete(input)
    const notice = lastToast()
    notice.onAutoClose()
    notice.onDismiss()
    notice.action.onClick()
    flushHeldDeletes()
    holdDelete(input)
    expect(send).toHaveBeenCalledTimes(1)
    expect(toast).toHaveBeenCalledTimes(1)
    expect(heldKeys()).toContain(key)
    finish()
    await settle()
    expect(onSent).toHaveBeenCalledTimes(1)
    expect(heldKeys()).not.toContain(key)
  })

  it('drops the key only after onSent has run', async () => {
    let seen: ReadonlySet<HeldKey> | undefined
    onSent.mockImplementation(() => {
      seen = heldKeys()
    })
    holdDelete(input)
    lastToast().onAutoClose()
    await settle()
    expect(seen).toContain(key)
    expect(heldKeys()).not.toContain(key)
  })

  it('a refused send puts the row back and reports the error object itself', async () => {
    const refusal = new Error('refused')
    send.mockRejectedValue(refusal)
    holdDelete(input)
    lastToast().onAutoClose()
    await settle()
    expect(heldKeys()).not.toContain(key)
    expect(onFailed).toHaveBeenCalledTimes(1)
    expect(onFailed.mock.calls[0]?.[0]).toBe(refusal)
    expect(onSent).not.toHaveBeenCalled()
  })

  it('a send that throws synchronously counts as a refusal, and the rest of a flush still goes', async () => {
    const broken = new Error('storage')
    send.mockImplementation(() => {
      throw broken
    })
    holdDelete(input)
    const otherSend = vi.fn<() => Promise<void>>(() => Promise.resolve())
    const otherKey: HeldKey = `map:m${counter}`
    holdDelete({ ...input, key: otherKey, send: otherSend })
    expect(() => flushHeldDeletes()).not.toThrow()
    expect(otherSend).toHaveBeenCalledTimes(1)
    await settle()
    expect(onFailed).toHaveBeenCalledWith(broken)
    expect(heldKeys()).not.toContain(key)
    expect(heldKeys()).not.toContain(otherKey)
  })

  it('a send that throws synchronously from the notice closing reports too', async () => {
    const broken = new Error('storage')
    send.mockImplementation(() => {
      throw broken
    })
    holdDelete(input)
    expect(() => lastToast().onAutoClose()).not.toThrow()
    await settle()
    expect(onFailed).toHaveBeenCalledWith(broken)
    expect(heldKeys()).not.toContain(key)
  })
})

describe('flushHeldDeletes', () => {
  it('sends every held delete now and closes their notices', () => {
    holdDelete(input)
    const firstNotice = toast.mock.results[toast.mock.results.length - 1]?.value as number
    const otherSend = vi.fn<() => Promise<void>>(() => Promise.resolve())
    holdDelete({ ...input, key: `draft:x${counter}`, send: otherSend })
    flushHeldDeletes()
    expect(send).toHaveBeenCalledTimes(1)
    expect(otherSend).toHaveBeenCalledTimes(1)
    expect(toast.dismiss).toHaveBeenCalledWith(firstNotice)
    expect(toast.dismiss).toHaveBeenCalledTimes(2)
  })
})

describe('useHeldDeleteKeys', () => {
  it('re-renders a mounted reader when a key is held and released', () => {
    const { result, rerender, unmount } = renderHook(() => useHeldDeleteKeys())
    act(() => holdDelete(input))
    expect(result.current).toContain(key)
    const held = result.current
    rerender()
    expect(result.current).toBe(held)
    act(() => lastToast().action.onClick())
    expect(result.current).not.toContain(key)
    unmount()
  })

  it('renders the empty set on the server, whatever is held', () => {
    const error = vi.spyOn(console, 'error')
    holdDelete(input)
    function Count() {
      return createElement('span', null, String(useHeldDeleteKeys().size))
    }
    expect(renderToString(createElement(Count))).toBe('<span>0</span>')
    expect(error).not.toHaveBeenCalled()
    error.mockRestore()
  })
})
