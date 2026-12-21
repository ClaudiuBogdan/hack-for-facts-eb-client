import { useEffect, useId, useRef } from 'react'
import { STUDY_PLACE_ROLE } from '@/features/studies/components/study-theme'
import {
  FENCES_PATH,
  FURROWS_PATH,
  GROUND,
  LAYERS_BEHIND,
  LAYERS_IN_FRONT,
  LIMIT_FAR,
  LIMIT_NEAR,
  LIT_ALWAYS,
  LIT_GROUPS,
  PAVING_PATH,
  ROADS,
  SHADOWS_PATH,
  SLAB_SHADE,
  SLAB_SIDES,
  STREETS,
  VIEW_BOX,
} from './city-scene.geometry'
import type { SceneFill, SceneLayer, SceneTone } from './city-scene.geometry'

/**
 * The study's cover illustration: an isometric city that has outgrown the
 * dashed line of its administrative limit. A drop-in for `RevistaCoverScene`.
 *
 * It is decoration, not data, and `aria-hidden`. Its colours are the study's
 * place roles: the city's blocks, the old town's roofs and the church carry the
 * core colour, the houses and new blocks around it the surroundings colour, the
 * scattered houses the neutral of the rest of the country. Trees, ground, roads
 * and shadows are neutrals, so the key under the cover still has three entries.
 *
 * One light, from the left: every solid has a top, a lit side and a shaded
 * side. The tones are `accent` (dark in both themes) and `accent-foreground`
 * (light in both) laid over the role colour, so the light keeps its direction
 * in dark mode without a `dark:` override.
 *
 * Windows switch on and off in eight groups that take turns: one change at a
 * time, one every 2 s, in a seeded order (see `LIGHTS_CSS`). Opacity only,
 * no script drives a frame, and the cycle stops while the scene is off screen.
 * Under reduced motion nothing runs and half of the groups stay lit.
 *
 * The administrative limit is amber (`status-partial-fg`: dark amber on the
 * light theme, light amber on the dark one) over a casing in the page colour,
 * so its dashes stay visible on white ground, pale walls and blue blocks alike
 * (owner, 8 December 2026: the foreground-coloured limit vanished over white).
 */

const FILL: Readonly<Record<SceneFill, string>> = {
  core: STUDY_PLACE_ROLE.core.svgFill,
  surroundings: STUDY_PLACE_ROLE.surroundings.svgFill,
  rest: STUDY_PLACE_ROLE.rest.svgFill,
  conifer: 'fill-chart-3',
  leaf: 'fill-chart-4',
}

const TONE: Readonly<Record<SceneTone, string>> = {
  pale: 'fill-accent-foreground/60',
  top: 'fill-accent-foreground/25',
  half: 'fill-accent/12',
  shade: 'fill-accent/40',
}

/** A window with its light off: a dark pane on any wall, in both themes. */
const PANE_OFF = 'fill-accent/50'
/**
 * A window with its light on: the warm amber of `status-partial-fg` over a
 * pane that is light in both themes, which gives a warm, bright pane on navy
 * walls and on the dark theme's light-blue walls alike. No single token is
 * both warm and bright in the two themes, hence the two paints.
 */
const PANE_LIT = 'fill-accent-foreground'
const PANE_WARMTH = 'fill-status-partial-fg/50'

/**
 * The lights take turns (owner, 8 December 2026: „one transition at a time,
 * followed by the next”). All eight groups share one cycle of `SLOTS` turns of
 * `SLOT_SECONDS`; every slot belongs to exactly one group, which switches there, so one
 * change runs at a time and is over before the next slot begins. Each group
 * switches four times a cycle (on, off, on, off) and ends where it started.
 *
 * The order is a seeded shuffle, drawn once at module scope, so the server and
 * the browser agree and the sequence reads as chance: four rounds, each a
 * different order of the eight groups, and no group switches again within
 * `MIN_GAP` slots of its last change.
 *
 * Each change is eased by its own curve (a keyframe's `animation-timing-function`
 * applies to the interval that starts there, so the holds stay still): both
 * ease gently in and out over 1.6 s (owner: more fade time, with ease; then
 * 2.4 s was too slow), each inside its 2 s turn. Eight elements, opacity only; the scene repaints only during a
 * change, and the cycle pauses off screen. Under reduced motion nothing runs and
 * the groups keep their starting state, half of them lit.
 */
const SLOTS = 32
/** One turn. Each fade is shorter than a turn, so two never overlap. */
const SLOT_SECONDS = 2
const MIN_GAP = 3
const ON_SECONDS = 1.6
const OFF_SECONDS = 1.6
/** Both changes ease gently in and out, at the same pace (owner: the fade-in seemed too quick). */
const ON = 'cubic-bezier(.45,0,.55,1)'
const OFF = 'cubic-bezier(.45,0,.55,1)'

/** A small seeded generator (mulberry32): the same numbers on every run. */
function seeded(seed: number): () => number {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
}

/** Which group switches in each slot: four rounds of the eight groups, each round reshuffled until no group comes back too soon. */
function schedule(groups: number): readonly number[] {
  const random = seeded(0x5eed)
  const slots: number[] = []
  while (slots.length < SLOTS) {
    const round = Array.from({ length: groups }, (_, group) => group)
    for (let index = round.length - 1; index > 0; index -= 1) {
      const other = Math.floor(random() * (index + 1))
      const held = round[index] as number
      round[index] = round[other] as number
      round[other] = held
    }
    const tooSoon = round.some((group, index) => slots.slice(Math.max(0, slots.length + index - MIN_GAP + 1)).includes(group))
    if (!tooSoon) slots.push(...round)
  }
  return slots
}

const SCHEDULE = schedule(LIT_GROUPS.length)
const CYCLE_SECONDS = SLOTS * SLOT_SECONDS
const percent = (seconds: number) => `${Number(((seconds / CYCLE_SECONDS) * 100).toFixed(3))}%`

/** Whether a group is lit at the start of the cycle, and so whenever nothing animates. */
const LIT_AT_START = LIT_GROUPS.map((_, group) => group % 2 === 0)

/** The scene's only CSS: each group's static state, its keyframes, the cycle under motion-safe, and the pause off screen. */
const LIGHTS_CSS = LIT_GROUPS.map((_, group) => {
  const name = `city-scene-lights-${group}`
  const start = LIT_AT_START[group] ? 1 : 0
  let lit = start
  const frames: string[] = SCHEDULE[0] === group ? [] : [`0%{opacity:${start}}`]
  SCHEDULE.forEach((owner, slot) => {
    if (owner !== group) return
    const next = 1 - lit
    const at = slot * SLOT_SECONDS
    frames.push(`${percent(at)}{opacity:${lit};animation-timing-function:${next ? ON : OFF}}`)
    frames.push(`${percent(at + (next ? ON_SECONDS : OFF_SECONDS))}{opacity:${next}}`)
    lit = next
  })
  frames.push(`100%{opacity:${start}}`)
  return (
    `.${name}{opacity:${start}}@keyframes ${name}{${frames.join('')}}` +
    `@media (prefers-reduced-motion:no-preference){.${name}{animation:${name} ${CYCLE_SECONDS}s linear infinite}}` +
    `[data-paused] .${name}{animation-play-state:paused}`
  )
}).join('')

/** The limit: a casing in the page colour, then amber dashes on it. */
const LIMIT_CASING = 'fill-none stroke-background'
const LIMIT_DASHES = 'fill-none stroke-status-partial-fg'

function Layers({ layers }: { readonly layers: readonly SceneLayer[] }) {
  return layers.map((layer, index) => (
    // The layers never reorder: their index is their identity.
    <g key={index}>
      {layer.fills.map(({ fill, d }) => (
        <path key={fill} d={d} className={FILL[fill]} />
      ))}
      {layer.tones.map(({ tone, d }) => (
        <path key={tone} d={d} className={TONE[tone]} />
      ))}
      {layer.panes ? <path d={layer.panes} className={PANE_OFF} /> : null}
    </g>
  ))
}

/**
 * One set of lit panes, painted twice from one outline: the path in the light
 * base, and a `<use>` of it in the warm tint (the copy takes its fill from the
 * `<use>`, since the path sets none of its own).
 */
function Lights({ id, d, className = '' }: { readonly id: string; readonly d: string; readonly className?: string }) {
  return (
    <g className={`${PANE_LIT} ${className}`}>
      <path id={id} d={d} />
      <use href={`#${id}`} className={PANE_WARMTH} />
    </g>
  )
}

export function StudyCityScene({ className = '' }: { readonly className?: string }) {
  const scene = useRef<SVGSVGElement>(null)
  /** The scene may stand twice on a page: each copy's panes need their own ids. */
  const id = useId()

  useEffect(() => {
    const node = scene.current
    if (!node || typeof IntersectionObserver === 'undefined') return undefined
    const observer = new IntersectionObserver((entries) => {
      const entry = entries[entries.length - 1]
      if (entry) node.toggleAttribute('data-paused', !entry.isIntersecting)
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  return (
    <svg ref={scene} viewBox={VIEW_BOX} className={`h-auto w-full ${className}`} aria-hidden="true" focusable="false">
      <style>{LIGHTS_CSS}</style>
      <path d={SLAB_SIDES} className="fill-border" />
      <path d={SLAB_SHADE} className="fill-accent/10" />
      <path d={GROUND} className="fill-muted stroke-border" strokeWidth="1" strokeLinejoin="round" />
      <path d={FURROWS_PATH} className="fill-none stroke-muted-foreground/30" strokeWidth="0.7" />
      <path d={PAVING_PATH} className="fill-background" />
      <path d={STREETS} className="fill-none stroke-background" strokeWidth="3" />
      <path d={ROADS} className="fill-none stroke-background" strokeWidth="5.5" />
      <path d={SHADOWS_PATH} className="fill-accent/14" />
      <path d={FENCES_PATH} className="fill-none stroke-muted-foreground/50" strokeWidth="0.7" />
      <path d={LIMIT_FAR} className={LIMIT_CASING} strokeWidth="4.5" strokeLinejoin="round" />
      <path d={LIMIT_FAR} className={LIMIT_DASHES} strokeWidth="2.5" strokeDasharray="6 4" />
      <Layers layers={LAYERS_BEHIND} />
      <path d={LIMIT_NEAR} className={LIMIT_CASING} strokeWidth="4.5" strokeLinejoin="round" />
      <path d={LIMIT_NEAR} className={LIMIT_DASHES} strokeWidth="2.5" strokeDasharray="6 4" />
      <Layers layers={LAYERS_IN_FRONT} />
      <Lights id={`${id}on`} d={LIT_ALWAYS} />
      {LIT_GROUPS.map((d, index) => (
        // The groups are a fixed list: their index is their identity.
        <Lights key={index} id={`${id}g${index}`} d={d} className={`city-scene-lights-${index}`} />
      ))}
      {/* No copy of the limit over the front layers: buildings standing in front of it hide it (owner, 8 December 2026). */}
    </svg>
  )
}
