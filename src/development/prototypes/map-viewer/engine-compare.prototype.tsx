import type { PrototypeDefinition } from '@/development/harness/entry'
import { EngineCompareFrame } from './engine-compare.frame'

/**
 * Public map viewer, phase 1, task 3: two map engines on the same published
 * TEST map (`73dyMJXG1FLg`), for measuring — the chunk's bytes, the time to
 * the first drawn map, long tasks, frame time while panning — before the new
 * viewer is built. Measurement scaffolding, not a design.
 *
 * - `a`  today's `InteractiveMap`, fed as the public view feeds it
 * - `b`  a lean MapLibre map modelled on the landing budget map's engine
 *
 * Measure one variant at a time (`?v=a`, `?v=b`): wait for
 * `[data-first-idle="true"]`, then read the `viewer:map-mounted`,
 * `viewer:map-engine-mounted` and `viewer:map-first-idle` performance marks.
 */

const PROTOTYPE_MARKER = 'TRANSPARENTA_PROTOTYPE_MUST_NOT_SHIP'

function VariantA() {
  return (
    <div data-dev-marker={PROTOTYPE_MARKER}>
      <EngineCompareFrame variant="A" />
    </div>
  )
}

function VariantB() {
  return (
    <div data-dev-marker={PROTOTYPE_MARKER}>
      <EngineCompareFrame variant="B" />
    </div>
  )
}

export const prototype = {
  title: 'Map viewer — engine comparison',
  spec: 'docs/superpowers/specs/2026-12-06-public-map-viewer-design.md',
  variants: {
    a: { title: 'A · InteractiveMap', component: VariantA, note: 'today’s shared map, fed as the public view feeds it' },
    b: { title: 'B · Lean MapLibre', component: VariantB, note: 'fills, no-data colour, group outlines and a hover; no labels or layers' },
  },
  compare: ['a', 'b'],
} satisfies PrototypeDefinition
