import { describe, expect, it, vi } from 'vitest'
import { act, render } from '@/test/test-utils'
import { useElementWidth } from './use-element-width'

describe('useElementWidth', () => {
  it('renders again when the width changes, not when only the height does', () => {
    let notify: ResizeObserverCallback = () => {}
    class ControlledObserver {
      constructor(callback: ResizeObserverCallback) {
        notify = callback
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    vi.stubGlobal('ResizeObserver', ControlledObserver)
    let renders = 0
    function Probe() {
      const [ref, width] = useElementWidth<HTMLDivElement>()
      renders += 1
      return <div ref={ref}>{width}</div>
    }
    const { container } = render(<Probe />)
    const resize = (width: number, height: number) =>
      act(() => notify([{ contentRect: { width, height } } as ResizeObserverEntry], {} as ResizeObserver))
    resize(600, 300)
    expect(container.textContent).toBe('600')
    const settled = renders
    resize(600, 900)
    expect(renders).toBe(settled)
    resize(420, 900)
    expect(container.textContent).toBe('420')
  })
})
