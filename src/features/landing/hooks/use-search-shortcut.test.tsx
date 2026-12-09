import { fireEvent } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { render } from '@/test/test-utils'
import { useClaimSearchShortcut, useFallbackSearchShortcut, usePageSearchShortcut } from './use-search-shortcut'

function Dock({ onOpen }: { readonly onOpen: () => void }) {
  useFallbackSearchShortcut(onOpen)
  return null
}
function QuickActions({ onOpen }: { readonly onOpen: () => void }) {
  usePageSearchShortcut(onOpen)
  return null
}
function HeroField() {
  useClaimSearchShortcut()
  return null
}

const pressCtrlK = () => fireEvent.keyDown(document.body, { key: 'k', code: 'KeyK', ctrlKey: true })

describe('one ⌘K, one search', () => {
  it('lets the dock open the search where the page has none of its own', () => {
    const dock = vi.fn()
    render(<Dock onOpen={dock} />)
    pressCtrlK()
    expect(dock).toHaveBeenCalledTimes(1)
  })

  it("gives it to a page's quick actions (a map-analytics page at a phone's width), and back when they go", () => {
    const dock = vi.fn()
    const page = vi.fn()
    const { rerender } = render(<><Dock onOpen={dock} /><QuickActions onOpen={page} /></>)
    pressCtrlK()
    expect(page).toHaveBeenCalledTimes(1)
    expect(dock).not.toHaveBeenCalled()

    rerender(<Dock onOpen={dock} />)
    pressCtrlK()
    expect(dock).toHaveBeenCalledTimes(1)
    expect(page).toHaveBeenCalledTimes(1)
  })

  it('tells the landing head’s early ⌘K that a page handler has taken over, and when it goes', () => {
    const { unmount } = render(<HeroField />)
    expect(window.__searchShortcutClaims).toBe(1)
    unmount()
    expect(window.__searchShortcutClaims).toBe(0)
  })

  it('leaves a press the landing head has already taken (before the field claimed it) to that one action', () => {
    const dock = vi.fn()
    render(<Dock onOpen={dock} />)
    // The landing head's early ⌘K, on the window in the capture phase: it focuses the field and takes the press.
    const headTakes = (event: KeyboardEvent) => event.preventDefault()
    window.addEventListener('keydown', headTakes, true)
    try {
      pressCtrlK()
    } finally {
      window.removeEventListener('keydown', headTakes, true)
    }
    expect(dock).not.toHaveBeenCalled()
  })

  it("stands the dock down for a page's own search field", () => {
    const dock = vi.fn()
    render(<><Dock onOpen={dock} /><HeroField /></>)
    pressCtrlK()
    expect(dock).not.toHaveBeenCalled()
  })
})
