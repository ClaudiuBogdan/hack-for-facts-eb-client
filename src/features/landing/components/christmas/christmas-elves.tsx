import { cn } from '@/lib/utils'
import sheet from './art/christmas-elves.avif?no-inline'
import ledge from './art/christmas-ledge.avif?no-inline'

/**
 * Two elves on the snowy edge of the search field: one waves, the other looks
 * for something with a magnifying glass.
 *
 * They were modelled once, front-on, and taken apart: what moves is a part of
 * its own on one small sheet, turned by CSS about the joint it hangs from. So
 * all of their life is `transform`, which costs the page nothing.
 */

/** Where a part is on the sheet, and its joint within it. In pixels at the elves' own size. */
type Part = { readonly at: readonly [x: number, y: number]; readonly size: readonly [width: number, height: number]; readonly joint: readonly [x: number, y: number] }

const SHEET = [180, 138] as const
const HEAD = { size: [64, 72], joint: [32, 59] } as const
const BODY = { size: [52, 44], joint: [0, 0] } as const
const ARM = { size: [60, 66], joint: [17.5, 35] } as const
const LEG = { size: [20, 38], joint: [9.2, 10] } as const

/** From the elf's middle and the edge it sits on to a part's corner. */
const OFFSET = { head: [-32, -90], body: [-26, -38], arm: [-34, -58], leg: [-2, -12] } as const

function Piece({ part, offset, className, delay }: { readonly part: Part; readonly offset: readonly [number, number]; readonly className?: string; readonly delay?: number }) {
  return (
    <span
      className={cn('xmas-part', className)}
      style={{
        left: offset[0],
        top: offset[1],
        width: part.size[0],
        height: part.size[1],
        backgroundPosition: `${-part.at[0]}px ${-part.at[1]}px`,
        transformOrigin: `${part.joint[0]}px ${part.joint[1]}px`,
        animationDelay: delay === undefined ? undefined : `${delay}s`,
      }}
    />
  )
}

/** The legs hang behind the knees, and the arm is raised before the face. */
function Elf({ name, column, x, className }: { readonly name: 'green' | 'red'; readonly column: 0 | 1; readonly x: number; readonly className?: string }) {
  const leg = { ...LEG, at: [136 + 20 * column, 88] } as const
  return (
    <span className={cn('absolute bottom-0', className)} style={{ left: x }}>
      <Piece part={leg} offset={[OFFSET.leg[0] - 14.4, OFFSET.leg[1]]} className="xmas-leg" delay={-0.3 - column * 0.9} />
      <Piece part={leg} offset={OFFSET.leg} className="xmas-leg" delay={-1.4 - column * 0.9} />
      <Piece part={{ ...BODY, at: [128, 44 * column] }} offset={OFFSET.body} />
      <Piece part={{ ...HEAD, at: [64 * column, 0] }} offset={OFFSET.head} className={`xmas-head-${name}`} />
      <Piece part={{ ...ARM, at: [68 * column, 72] }} offset={OFFSET.arm} className={name === 'green' ? 'xmas-wave' : undefined} />
    </span>
  )
}

const CSS = `
.xmas-elves { position: absolute; right: 2px; bottom: calc(100% - 2px); width: 136px; height: 0; transform: scale(0.8); transform-origin: 100% 100%; }
.xmas-part { position: absolute; display: block; background: 0 0 / ${SHEET[0]}px ${SHEET[1]}px no-repeat; }
[data-xmas='in'] .xmas-part { background-image: url("${sheet}"); }
@media (scripting: none) { .xmas-part { background-image: url("${sheet}"); } }
.xmas-leg { animation: xmas-leg 1.1s ease-in-out infinite alternate; }
.xmas-wave { animation: xmas-wave 5.5s ease-in-out infinite; }
.xmas-head-green { animation: xmas-nod 2.6s ease-in-out infinite alternate; }
.xmas-head-red { animation: xmas-look 6.5s ease-in-out infinite; }
@keyframes xmas-leg { from { transform: rotate(10deg) scaleY(0.95); } to { transform: rotate(-8deg) scaleY(1.03); } }
@keyframes xmas-wave { 0%, 50%, 100% { transform: rotate(0deg); } 7%, 23%, 39% { transform: rotate(-16deg); } 15%, 31% { transform: rotate(12deg); } }
@keyframes xmas-nod { from { transform: rotate(-3deg); } to { transform: rotate(2.5deg); } }
@keyframes xmas-look { 0%, 100% { transform: rotate(0deg); } 18%, 34% { transform: rotate(-4.5deg); } 56%, 76% { transform: rotate(4deg); } }
@media (max-width: 359px) { .xmas-elf-second { display: none; } }
@media (min-width: 40rem) { .xmas-elves { right: 60px; transform: scale(1.12); } }
@media (min-width: 64rem) and (max-width: 74rem) { .xmas-elves { transform: scale(0.94); } }
@media (prefers-reduced-motion: reduce) { .xmas-part { animation: none; } }
`

/** Snow on the top edge of the box it is in, and the two who sit on it. */
export function ChristmasElves() {
  return (
    <div aria-hidden="true" data-xmas="" suppressHydrationWarning className="pointer-events-none absolute inset-x-0 top-0 z-10">
      <style>{CSS}</style>
      <img src={ledge} alt="" draggable={false} loading="lazy" decoding="async" fetchPriority="high" className="absolute -top-[15px] left-1.5 h-5 w-[calc(100%-0.75rem)] max-w-none select-none" />
      {/* The parts are backgrounds, which say nothing when they arrive and are fetched last; this one goes before them. */}
      <img src={sheet} alt="" loading="lazy" decoding="async" fetchPriority="high" className="absolute size-px opacity-0" />
      <div className="xmas-elves">
        <Elf name="green" column={0} x={37} className="xmas-elf-second" />
        <Elf name="red" column={1} x={99} />
      </div>
    </div>
  )
}
