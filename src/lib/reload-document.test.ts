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
})
