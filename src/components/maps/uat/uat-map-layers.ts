/**
 * One path the map fills: a class's UATs drawn as a single shape. A new
 * series then restyles a handful of elements, not 3,181 — each restyle runs
 * the page's whole stylesheet, ~15 µs a path.
 */
export interface MapLayer {
  readonly key: string
  /** The fill and matching stroke; null is hatched (no figure). */
  readonly fill: string | null
  readonly opacity: number
  /** The class's paths, joined. */
  readonly d: string
}

/**
 * The map's fills: the scale's classes, then all UATs with no figure, hatched.
 * A class with no UAT draws nothing.
 */
export function classLayers(scale: {
  readonly classes: readonly { readonly fill: string; readonly opacity: number }[]
  readonly classAt: (index: number) => number | null
}, paths: readonly string[], include?: (index: number) => boolean): readonly MapLayer[] {
  const members: string[][] = scale.classes.map(() => [])
  const hatched: string[] = []
  paths.forEach((d, index) => {
    if (include && !include(index)) return
    const step = scale.classAt(index)
    if (step !== null) members[step]!.push(d)
    else hatched.push(d)
  })
  const layers: MapLayer[] = [
    ...scale.classes.map((drawn, step) => ({ key: `class-${step}`, fill: drawn.fill, opacity: drawn.opacity, d: members[step]!.join('') })),
    { key: 'no-data', fill: null, opacity: 1, d: hatched.join('') },
  ]
  return layers.filter((layer) => layer.d !== '')
}
