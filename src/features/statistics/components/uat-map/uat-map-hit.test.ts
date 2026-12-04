import { describe, expect, it, vi } from 'vitest'
import { boxGrid, pathBox, uatHitTest } from './uat-map-hit'

describe('pathBox', () => {
  it('reads an absolute move, then relative lines', () => {
    expect(pathBox('M10 20l5-3 -8 10 3-7z')).toEqual([7, 17, 15, 27])
  })

  it('starts each ring over from its own move, holes and islands alike', () => {
    expect(pathBox('M0 0l100 0 0 100-100 0zM40 40l10 0 0 10-10 0zM200 5l1 1z')).toEqual([0, 0, 201, 100])
  })
})

describe('boxGrid', () => {
  const boxes = [
    [0, 0, 100, 100],
    [100, 0, 300, 50],
    [40, 40, 60, 60],
  ] as const
  const grid = boxGrid(boxes, 400, 200, 64)

  it('gives the UATs whose box holds the point, however many cells a box spans', () => {
    expect(grid.at(50, 50)).toEqual([0, 2])
    expect(grid.at(250, 10)).toEqual([1])
    expect(grid.at(250, 150)).toEqual([])
  })

  it('gives none outside the grid', () => {
    expect(grid.at(-1, 10)).toEqual([])
    expect(grid.at(10, 200)).toEqual([])
  })
})

it('shares a lazy hit index between panels using the same geometry object', () => {
  const shape = { width: 100, height: 100, paths: ['M0 0l100 0 0 100z'] }
  expect(uatHitTest(shape)).toBe(uatHitTest(shape))
  expect(uatHitTest({ ...shape })).not.toBe(uatHitTest(shape))
})

it('resolves known interior grid coordinates on the generated outlines and rejects an empty point', async () => {
  const { Resvg } = await import('@resvg/resvg-js')
  const geometry = (await import('../../data/uat-map-geometry.json')).default
  // jsdom has no canvas. Rasterise the actual candidate path at the queried
  // point; the browser integration spec exercises the native Path2D backend.
  class TestPath {
    constructor(readonly d: string) {}
  }
  const context = {
    isPointInPath: (path: TestPath, x: number, y: number, rule: string) => {
      const sample = new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1" viewBox="${x - 0.5} ${y - 0.5} 1 1"><path fill-rule="${rule}" d="${path.d}"/></svg>`)
      return sample.render().pixels[3]! > 127
    },
  }
  vi.stubGlobal('Path2D', TestPath)
  const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D)
  try {
    const index = uatHitTest(geometry)
    index.prepare()
    expect(geometry.siruta[index.at(1421, 898)!]).toBe('54975')
    expect(geometry.siruta[index.at(1527, 1052)!]).toBe('55357')
    expect(index.at(1, 1)).toBeNull()
  } finally {
    canvas.mockRestore()
    vi.unstubAllGlobals()
  }
})
