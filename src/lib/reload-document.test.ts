import { describe, expect, it, vi } from 'vitest'
import { reloadDocumentAt } from './reload-document'

describe('reloadDocumentAt', () => {
  it('loads the new address in place of the current entry and keeps its history state (the cookie settings’ way back)', () => {
    const state = { cookiesReturn: '/charts', __TSR_index: 3 }
    const calls: string[] = []
    const win = {
      history: { state, replaceState: vi.fn((..._args: unknown[]) => calls.push('replaceState')) },
      location: { reload: vi.fn(() => calls.push('reload')) },
    }
    reloadDocumentAt('/cookies?lang=en', win)
    expect(win.history.replaceState).toHaveBeenCalledWith(state, '', '/cookies?lang=en')
    expect(calls).toEqual(['replaceState', 'reload'])
  })

  it('changes the address without the router hearing of it: its wrapper on the instance would start a load (Codex review, round 2)', () => {
    const native = vi.fn()
    class FakeHistory {
      state = { cookiesReturn: '/charts' }
      replaceState(...args: unknown[]) {
        native(...args)
      }
    }
    const history = new FakeHistory()
    // What @tanstack/history does to window.history: an own property that notifies the router.
    const routerWrapper = vi.fn()
    Object.defineProperty(history, 'replaceState', { value: routerWrapper, configurable: true })
    const reload = vi.fn()
    reloadDocumentAt('/ins?lang=en', { history, location: { reload } })
    expect(native).toHaveBeenCalledWith({ cookiesReturn: '/charts' }, '', '/ins?lang=en')
    expect(routerWrapper).not.toHaveBeenCalled()
    expect(reload).toHaveBeenCalledTimes(1)
  })
})
