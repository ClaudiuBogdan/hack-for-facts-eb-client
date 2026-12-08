import { describe, expect, it, onTestFinished } from 'vitest'
import { render, waitFor } from '@/test/test-utils'
import { DotCanvas, type DotLayer } from './dot-canvas'

const LAYERS: DotLayer[] = [{ x: [10, 20, 30], y: [5, 5, 5], token: 'primary', alpha: 0.5, radius: 2 }]

describe('DotCanvas', () => {
  it('draws every dot, and draws again when the theme changes', async () => {
    const { container } = render(<DotCanvas left={0} top={0} width={100} height={40} layers={LAYERS} />)
    const canvas = container.querySelector('canvas')!
    const context = canvas.getContext('2d')!
    const draws = () => (context.clearRect as unknown as { mock: { calls: unknown[] } }).mock.calls.length
    const arcs = () => (context.arc as unknown as { mock: { calls: unknown[] } }).mock.calls.length
    const before = draws()
    expect(before).toBeGreaterThan(0)
    expect(arcs()).toBeGreaterThanOrEqual(3)

    onTestFinished(() => document.documentElement.classList.remove('dark'))
    document.documentElement.classList.add('dark')
    await waitFor(() => expect(draws()).toBeGreaterThan(before))
  })

  it('sizes the canvas to its box times the pixel ratio', () => {
    const { container } = render(<DotCanvas left={0} top={0} width={100} height={40} layers={LAYERS} />)
    const canvas = container.querySelector('canvas')!
    // The box plus 6 px on each side for the dots on its edges.
    expect(canvas.style.width).toBe('112px')
    expect(canvas.width).toBe(Math.round(112 * (window.devicePixelRatio || 1)))
  })
})
