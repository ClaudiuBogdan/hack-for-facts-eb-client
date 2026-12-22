import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import ballGold from './art/christmas-ball-gold.avif?no-inline'
import ballRed from './art/christmas-ball-red.avif?no-inline'
import ballWhite from './art/christmas-ball-white.avif?no-inline'
import garlandGlowADay from './art/christmas-garland-glow-day-a.avif?no-inline'
import garlandGlowBDay from './art/christmas-garland-glow-day-b.avif?no-inline'
import garlandGlowADusk from './art/christmas-garland-glow-dusk-a.avif?no-inline'
import garlandGlowBDusk from './art/christmas-garland-glow-dusk-b.avif?no-inline'
import garlandTallDay from './art/christmas-garland-tall-day.avif?no-inline'
import garlandTallDusk from './art/christmas-garland-tall-dusk.avif?no-inline'
import garlandWideDay from './art/christmas-garland-wide-day.avif?no-inline'
import garlandWideDusk from './art/christmas-garland-wide-dusk.avif?no-inline'
import snowTallDay from './art/christmas-snow-tall-day.avif?no-inline'
import snowTallDusk from './art/christmas-snow-tall-dusk.avif?no-inline'
import snowWideDay from './art/christmas-snow-wide-day.avif?no-inline'
import snowWideDusk from './art/christmas-snow-wide-dusk.avif?no-inline'
import treeDay from './art/christmas-tree-day.avif?no-inline'
import treeDusk from './art/christmas-tree-dusk.avif?no-inline'
import treeGlowADay from './art/christmas-tree-glow-day-a.avif?no-inline'
import treeGlowBDay from './art/christmas-tree-glow-day-b.avif?no-inline'
import treeGlowADusk from './art/christmas-tree-glow-dusk-a.avif?no-inline'
import treeGlowBDusk from './art/christmas-tree-glow-dusk-b.avif?no-inline'

/**
 * The hero's Christmas scenery, on the page's own ground: a garland and its
 * balls above, a line of snow below, and on a phone, where there is room under
 * the list, a tree with its gifts. By daylight in the
 * light theme, by lamplight in the dark one.
 *
 * It is the promo film's own art (branch `feat/christmas-promo`), flattened
 * there by `scripts/flatten-christmas-header.mjs` so that a header can carry
 * it: everything that never moves against itself is one picture, and nothing is
 * computed in the browser but the snow and the scarf (`christmas-motion.ts`).
 *
 * How it stays out of the page's way:
 *
 * - It is behind the content and takes no pointer. Its box is the hero's own,
 *   so nothing it loads can move anything.
 * - Every picture is lazy, so the headline goes first. What greets the reader
 *   comes next, before the page's code; what stands under the list comes when
 *   it is near. Under a colour scheme or a width that does not show it, a
 *   picture is not displayed, and a lazy picture that is not displayed is not
 *   downloaded. None is written into the page itself (`?no-inline`), where
 *   it would hold the headline back.
 * - A group shows when all of it is there (`christmas-arrival-script.ts`).
 * - The lamps twinkle and the balls swing by `opacity` and `transform` alone,
 *   which the compositor animates by itself.
 */

type Shot = { readonly day: string; readonly dusk: string }

/** Below this the hero is a phone's: one column, and there is room for the tree under the list. */
const WIDE = '(min-width: 40rem)'

/** One picture in its versions, of which one is ever downloaded. */
function Art({ tall, wide, first, className }: { readonly tall?: Shot; readonly wide: Shot; readonly first?: boolean; readonly className?: string }) {
  const one = (time: keyof Shot, theme: string) => (
    <picture className={theme}>
      {tall ? <source media={WIDE} srcSet={wide[time]} /> : null}
      <img src={(tall ?? wide)[time]} alt="" draggable={false} loading="lazy" decoding="async" fetchPriority={first ? 'high' : undefined} className={cn('absolute max-w-none select-none', className)} />
    </picture>
  )
  return (
    <>
      {one('day', 'contents dark:hidden')}
      {one('dusk', 'hidden dark:contents')}
    </>
  )
}

/** Shown once all the pictures in it are there. The attribute is the script's to change, before React has the page. */
function Group({ children, className }: { readonly children: ReactNode; readonly className?: string }) {
  return (
    <div data-xmas="" suppressHydrationWarning className={cn('absolute inset-0', className)}>
      {children}
    </div>
  )
}

/*
 * Written out rather than built from utilities: the sizes are the art's own.
 *
 * On a phone the snow and the tree are laid out from one middle, so that its
 * foot meets the crest at every width.
 */
const CSS = `
/*
 * Drawn while still hidden (will-change), so showing a group draws nothing new. And in a font of the system's:
 * when the page's own arrives, the browser draws whatever inherits it again, pictures too. Either would make a
 * late picture the page's largest paint, after the headline (7.4s instead of 0.9s on a slow phone).
 */
[data-xmas] { opacity: 0; will-change: opacity; font-family: serif; transition: opacity 0.7s ease-out; }
[data-xmas='in'] { opacity: 1; }
@media (scripting: none) { [data-xmas] { opacity: 1; } }
/* The rules down the page's column would be drawn over the ornaments. */
.xmas-hero > [data-frame] > span { display: none; }
.xmas-scene { --lamps: 0.42; --garland: 40px; }
.dark .xmas-scene { --lamps: 0.95; }
.xmas-snow { left: 50%; bottom: 0; translate: -50% 0; width: max(100%, 640px); height: 54px; }
.xmas-tree { left: calc(50% - 170px); bottom: 0; width: 256px; height: 200px; }
.xmas-garland { position: absolute; inset: 4px 0 auto; height: 95px; background: url("${garlandTallDay}") 50% 0 / 460px 95px repeat-x; }
.dark .xmas-garland { background-image: url("${garlandTallDusk}"); }
.xmas-garland i { position: absolute; inset: 0; background: url("${garlandGlowADay}") 50% 0 / 460px 95px repeat-x; }
.xmas-garland .xmas-glow-b { background-image: url("${garlandGlowBDay}"); }
.dark .xmas-garland i { background-image: url("${garlandGlowADusk}"); }
.dark .xmas-garland .xmas-glow-b { background-image: url("${garlandGlowBDusk}"); }
.xmas-ball { position: absolute; top: var(--garland); transform-origin: 50% 0; animation: xmas-swing 2.7s ease-in-out infinite alternate; }
.xmas-ball::before { content: ''; position: absolute; left: 50%; top: 0; width: 1.5px; height: calc(100% - var(--ball) + 4px); translate: -50% 0; background: linear-gradient(90deg, #a9762a, #f0cf86, #a9762a); }
.xmas-ball img { position: absolute; left: 50%; bottom: 0; translate: -50% 0; height: var(--ball); width: auto; max-width: none; }
.xmas-glow { animation: xmas-glow 1.5s ease-in-out infinite alternate; }
.xmas-glow-b { animation-delay: -1.5s; }
@keyframes xmas-glow { from { opacity: 0.06; } to { opacity: var(--lamps); } }
@keyframes xmas-swing { from { transform: rotate(-1.7deg); } to { transform: rotate(1.7deg); } }
@media ${WIDE} {
  .xmas-scene { --garland: 52px; }
  .xmas-snow { width: max(100%, 1920px); height: 48px; }
  .xmas-garland { inset: 6px 0 auto; height: 132px; background-image: url("${garlandWideDay}"); background-size: 640px 132px; }
  .dark .xmas-garland { background-image: url("${garlandWideDusk}"); }
  .xmas-garland i { background-size: 640px 132px; }
}
/* The narrowest phones have no room beside the headline. */
@media (max-width: 359px) { .xmas-ball { margin-top: -26px; } }
@media (prefers-reduced-motion: reduce) {
  .xmas-ball, .xmas-glow { animation: none; }
  .xmas-glow { opacity: calc(var(--lamps) / 2); }
}
`

/** A ball on its string. `drop` is how far down it hangs, `size` its height with the cap. */
function Ball({ src, drop, size, seconds, className }: { readonly src: string; readonly drop: number; readonly size: number; readonly seconds: number; readonly className: string }) {
  return (
    <span className={cn('xmas-ball', className)} style={{ height: drop + size, width: size, ['--ball' as string]: `${size}px`, animationDuration: `${seconds}s` }}>
      <img src={src} alt="" draggable={false} loading="lazy" decoding="async" fetchPriority="high" />
    </span>
  )
}

/** The landing's own arrangement of balls: between its headline and the institutions window. */
const LANDING_BALLS = {
  gold: 'right-[92px] max-[359px]:hidden sm:right-[150px] lg:right-auto lg:left-[calc(50%-64px)]',
  red: 'right-[8px] sm:right-[72px] lg:right-auto lg:left-[calc(50%-24px)]',
  white: 'hidden lg:left-[calc(50%+46px)] lg:block',
}

/**
 * `balls` says where each hangs, for a hero laid out otherwise than the
 * landing's; `standing` is for one with somebody in it: no tree of its own,
 * and the snow in front of their feet.
 */
export function ChristmasScenery({ balls = LANDING_BALLS, standing = false }: { readonly balls?: Readonly<Record<'gold' | 'red' | 'white', string>>; readonly standing?: boolean }) {
  return (
    <div aria-hidden="true" className="xmas-scene pointer-events-none absolute inset-0 overflow-hidden">
      <style>{CSS}</style>
      <Group>
        <Ball src={ballGold} drop={26} size={44} seconds={2.3} className={balls.gold} />
        <Ball src={ballRed} drop={50} size={66} seconds={3.1} className={balls.red} />
        <Ball src={ballWhite} drop={24} size={62} seconds={2.6} className={balls.white} />
        {/* The garland is a background, which says nothing when it arrives; this one is asked for by name. */}
        <Art first tall={{ day: garlandTallDay, dusk: garlandTallDusk }} wide={{ day: garlandWideDay, dusk: garlandWideDusk }} className="size-px opacity-0" />
        <div className="xmas-garland">
          <i className="xmas-glow" />
          <i className="xmas-glow xmas-glow-b" />
        </div>
      </Group>
      <Group className={standing ? 'z-10' : undefined}>
        {standing ? null : (
          <>
            <Art wide={{ day: treeDay, dusk: treeDusk }} className="xmas-tree sm:hidden" />
            <Art wide={{ day: treeGlowADay, dusk: treeGlowADusk }} className="xmas-tree xmas-glow sm:hidden" />
            <Art wide={{ day: treeGlowBDay, dusk: treeGlowBDusk }} className="xmas-tree xmas-glow xmas-glow-b sm:hidden" />
          </>
        )}
        <Art tall={{ day: snowTallDay, dusk: snowTallDusk }} wide={{ day: snowWideDay, dusk: snowWideDusk }} className="xmas-snow" />
      </Group>
      <div data-christmas-snow className="absolute inset-0 opacity-0 transition-opacity duration-1000" />
    </div>
  )
}
