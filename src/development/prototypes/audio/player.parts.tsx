import { useRef, useState } from 'react'
import type { ReactNode, Ref } from 'react'
import * as SliderPrimitive from '@radix-ui/react-slider'
import { CircleAlert, LoaderCircle, Pause, Play, RefreshCw, RotateCcw, RotateCw } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'

import {
  PLAYBACK_RATES,
  SKIP_SECONDS,
  clamp,
  formatClock,
  formatPositionText,
  formatRate,
  formatSpokenDuration,
  isDurationKnown,
  isPlaybackIntended,
  progressPercent,
} from './player.model'
import type { PlayerStatus } from './player.model'
import type { AudioPlayer } from './player.engine'

/** What a design draws from: the hook's state and controls, or a fixed state on the states board. */
export type PlayerView = Pick<
  AudioPlayer,
  'status' | 'position' | 'duration' | 'buffered' | 'rate' | 'toggle' | 'seek' | 'skip' | 'setRate'
>

/**
 * The player's presentational atoms. Each takes values and callbacks, never the
 * hook, so the states board can draw every status without an `<audio>` behind it.
 * DESIGN.md holds throughout — navy as the only accent, borders rather than
 * shadows, nothing that glows — except where a look says otherwise: the circle
 * button breaks the 8px radius cap (the round knobs follow the app's own slider).
 */

/**
 * The locale the player formats in. Pinned to Romanian while its copy is not in
 * Lingui: formatting in the reader's locale inside Romanian sentences reads as
 * a mix („42 seconds din 2 minutes"). Unpin when the copy moves to Lingui.
 */
export function usePlayerLocale(): string {
  return 'ro'
}

const TOGGLE_LABEL: Readonly<Record<PlayerStatus, string>> = {
  idle: 'Ascultă',
  loading: 'Pauză',
  playing: 'Pauză',
  paused: 'Continuă',
  ended: 'Ascultă din nou',
  error: 'Reîncearcă',
}

export function toggleLabel(status: PlayerStatus): string {
  return TOGGLE_LABEL[status]
}

/**
 * Buffering: the pause glyph holds for 300ms and only then gives way to a
 * spinner (`@starting-style`, no timer), so a fast start never flashes one.
 */
function LoadingGlyph() {
  return (
    <span className="grid place-items-center">
      <Pause className="col-start-1 row-start-1 fill-current opacity-0 transition-opacity delay-300 duration-150 starting:opacity-100" />
      <LoaderCircle className="col-start-1 row-start-1 opacity-100 transition-opacity delay-300 duration-150 starting:opacity-0 motion-safe:animate-spin" />
    </span>
  )
}

/**
 * Play, drawn rather than taken from the icon set: a triangle with softened
 * corners, as wide as an equilateral one, set between its box's centre and its
 * centroid — where a triangle reads as centred in a circle.
 */
function PlayShape() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" stroke="currentColor" strokeWidth={1.5} strokeLinejoin="round">
      <path d="M3.75 2.25 13.75 8 3.75 13.75Z" />
    </svg>
  )
}

/**
 * Pause, drawn: two slim bars with an open gap, a touch shorter than the
 * triangle. Every edge sits on a whole pixel, so the bars stay crisp on 1×
 * screens.
 */
function PauseShape() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor">
      <rect x="3" y="2" width="3" height="12" rx="1" />
      <rect x="10" y="2" width="3" height="12" rx="1" />
    </svg>
  )
}

/**
 * Buffering, for the drawn glyphs: the pause glyph stays — pressing still
 * pauses — and an arc turns just inside the button's rim, clear of the focus
 * ring outside it. Like the spinner, it arrives only after 300ms; with reduced
 * motion it stands still.
 */
function BufferingRing() {
  return (
    <span
      aria-hidden="true"
      className="absolute inset-[3px] rounded-full border-[1.5px] border-current/25 border-t-current opacity-100 transition-opacity delay-300 duration-150 starting:opacity-0 motion-safe:animate-spin"
    />
  )
}

/**
 * - `icon`: the icon set's glyphs, buffering as a spinner.
 * - `drawn`: play and pause as `PlayShape` and `PauseShape`, buffering as the
 *   pause glyph inside `BufferingRing` (the box must be `relative`), and the
 *   replay and retry outlines a weight heavier, to sit beside the solid shapes.
 */
export type GlyphSet = 'icon' | 'drawn'

export function PlayerGlyph({ status, glyphs = 'icon' }: { readonly status: PlayerStatus; readonly glyphs?: GlyphSet }) {
  const drawn = glyphs === 'drawn'
  switch (status) {
    case 'loading':
      return drawn ? (
        <>
          <PauseShape />
          <BufferingRing />
        </>
      ) : (
        <LoadingGlyph />
      )
    case 'playing':
      return drawn ? <PauseShape /> : <Pause className="fill-current" />
    case 'ended':
      return <RotateCcw strokeWidth={drawn ? 2.5 : 2} />
    case 'error':
      return <RefreshCw strokeWidth={drawn ? 2.5 : 2} />
    case 'idle':
    case 'paused':
      // The triangle's optical centre sits right of its box.
      return drawn ? <PlayShape /> : <Play className="translate-x-px fill-current" />
  }
}

const TOGGLE_BOX = {
  sm: 'size-8 [&_svg]:size-3.5',
  md: 'size-10 [&_svg]:size-4.5',
  lg: 'size-12 [&_svg]:size-5',
} as const

/**
 * How the main button is drawn.
 * - `square`: the first draft — a navy block.
 * - `solid`: navy, at the 8px radius, with lighter glyphs.
 * - `outline`: a tinted navy outline at rest that fills while playback is on,
 *   so the state reads before the glyph does.
 * - `circle`: the chosen look (A3). A navy outline at rest that fills while
 *   playback is on (buffering included), with drawn glyphs and a buffering
 *   ring. Breaks DESIGN.md's 8px radius cap; log that when it is promoted.
 *
 * `rest` and `on` (playback intended) style the glyph's box; `round` rounds the
 * button's own focus ring when it has no text.
 */
export type ToggleLook = 'square' | 'solid' | 'outline' | 'circle'

// A named group, so a hover on some `.group` around the player cannot light it up.
const SOLID_FILL = 'bg-primary text-primary-foreground group-hover/toggle:bg-primary/90 group-active/toggle:bg-primary/85'

const TOGGLE_LOOK: Readonly<
  Record<ToggleLook, { readonly rest: string; readonly on: string; readonly glyphs: GlyphSet; readonly round: boolean }>
> = {
  square: { rest: `rounded-md ${SOLID_FILL}`, on: `rounded-md ${SOLID_FILL}`, glyphs: 'icon', round: false },
  solid: {
    rest: `rounded-lg [&_svg]:size-4 ${SOLID_FILL}`,
    on: `rounded-lg [&_svg]:size-4 ${SOLID_FILL}`,
    glyphs: 'icon',
    round: false,
  },
  outline: {
    rest: 'rounded-lg border border-primary/35 bg-primary/5 text-primary [&_svg]:size-4 group-hover/toggle:border-primary/60 group-hover/toggle:bg-primary/10',
    on: `rounded-lg border border-primary [&_svg]:size-4 ${SOLID_FILL}`,
    glyphs: 'icon',
    round: false,
  },
  circle: {
    rest: 'rounded-full border-[1.5px] border-primary text-primary [&_svg]:size-4 group-hover/toggle:bg-primary/[0.07] group-active/toggle:bg-primary/[0.14]',
    // A transparent rim, so the fill paints under it and a hover lightens the whole disc evenly.
    on: `rounded-full border-[1.5px] border-transparent [&_svg]:size-4 ${SOLID_FILL}`,
    glyphs: 'drawn',
    round: true,
  },
}

/**
 * The main button. Its meaning follows the status (play, pause, continue,
 * replay, retry) and so does its label. With `children` the visible text names
 * it and sits inside the same button, so a design can collapse the text away
 * without the button — and the keyboard focus on it — being replaced.
 */
export function PlayToggle({
  status,
  onToggle,
  size = 'md',
  look = 'square',
  children,
  className,
  ref,
}: {
  readonly status: PlayerStatus
  readonly onToggle: () => void
  readonly size?: keyof typeof TOGGLE_BOX
  readonly look?: ToggleLook
  readonly children?: ReactNode
  readonly className?: string
  readonly ref?: Ref<HTMLButtonElement>
}) {
  const box = TOGGLE_LOOK[look]
  return (
    <button
      ref={ref}
      type="button"
      onClick={onToggle}
      aria-label={children === undefined ? toggleLabel(status) : undefined}
      className={cn(
        'group/toggle inline-flex shrink-0 items-center gap-3 rounded-lg text-left ring-offset-background outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
        box.round && children === undefined && 'rounded-full',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'relative grid shrink-0 place-items-center transition-colors',
          TOGGLE_BOX[size],
          isPlaybackIntended(status) ? box.on : box.rest,
        )}
      >
        <PlayerGlyph status={status} glyphs={box.glyphs} />
      </span>
      {children}
    </button>
  )
}

/**
 * How the timeline is drawn.
 * - `playhead`: the first draft — a 4px bar with a caret-like playhead.
 * - `dot`: a 4px rounded track and a round knob rimmed in the background colour.
 * - `hairline`: a 2px line in the border colour that thickens under the
 *   pointer; its knob shows under the pointer, while pressed or on focus
 *   (always on touch screens).
 * - `rail`: the chosen look (A3). A 4px rail in two quiet greys — what is
 *   yet to play, and a step darker, what is already loaded — and a knob cut
 *   out of the rail by a rim of the page colour. Under the pointer the knob
 *   grows a step and the rail tints, in light navy, up to where a click would
 *   land. The unplayed grey is below 3:1 against the page; the knob and the
 *   played range carry the slider's state (≥5.6:1).
 */
export type TrackLook = 'playhead' | 'dot' | 'hairline' | 'rail'

const TRACK_LOOK: Readonly<
  Record<TrackLook, { readonly track: string; readonly buffered: string; readonly hover?: string; readonly thumb: string }>
> = {
  playhead: {
    track: 'h-1 rounded-xs bg-foreground/15',
    buffered: 'bg-foreground/15',
    thumb: 'h-4 w-1 rounded-xs bg-primary',
  },
  dot: {
    track: 'h-1 rounded-full bg-foreground/10',
    buffered: 'bg-foreground/10',
    thumb: 'size-3.5 rounded-full border-2 border-background bg-primary',
  },
  hairline: {
    track: 'h-0.5 bg-border group-hover/scrub:h-1',
    buffered: 'bg-foreground/10',
    thumb:
      'size-3 rounded-full bg-primary opacity-0 transition-opacity group-hover/scrub:opacity-100 group-active/scrub:opacity-100 focus:opacity-100 pointer-coarse:opacity-100',
  },
  rail: {
    track: 'h-1 rounded-full bg-foreground/[0.08]',
    buffered: 'bg-foreground/[0.09]',
    hover: 'bg-primary/25',
    thumb:
      'size-3.5 rounded-full border-2 border-background bg-primary group-hover/scrub:size-4 group-active/scrub:size-4 motion-safe:transition-[width,height] motion-safe:duration-100',
  },
}

/**
 * The timeline. Radix supplies the slider semantics and the keyboard (arrows
 * a second, Page keys ten, Home/End); the thumb is a playhead. While dragging,
 * the thumb and the clock follow the pointer and the audio seeks once, on
 * release — `timeupdate` never fights the hand. A mouse gets the time under the
 * pointer before it commits.
 */
export function Scrubber({
  position,
  duration,
  buffered,
  onSeek,
  onScrub,
  label = 'Poziția în înregistrare',
  look = 'playhead',
  className,
}: {
  readonly position: number
  readonly duration: number
  readonly buffered: number
  readonly onSeek: (seconds: number) => void
  /** The value under the hand while dragging, `null` on release — for a clock that follows the drag. */
  readonly onScrub?: (seconds: number | null) => void
  readonly label?: string
  readonly look?: TrackLook
  readonly className?: string
}) {
  const locale = usePlayerLocale()
  const drawn = TRACK_LOOK[look]
  const [dragged, setDragged] = useState<number | null>(null)
  const [hovered, setHovered] = useState<number | null>(null)
  // Only a pointer drags. Radix commits a key press *before* it reports the change,
  // so a change outside a drag must not open a preview that nothing will close.
  const pointerDown = useRef(false)
  // Whether a pointer drag is showing its preview, and whether the release that just
  // happened ended one: a press that never moved must not seek.
  const previewing = useRef(false)
  const releasedWithoutDrag = useRef(false)
  const known = isDurationKnown(duration)
  const max = known ? duration : 1
  const shown = dragged ?? position

  function scrub(seconds: number | null) {
    previewing.current = seconds !== null
    setDragged(seconds)
    onScrub?.(seconds)
  }

  return (
    <SliderPrimitive.Root
      value={[shown]}
      min={0}
      max={max}
      step={1}
      // Nothing to seek within until the length is known.
      disabled={!known}
      onValueChange={([seconds]) => {
        if (pointerDown.current && seconds !== undefined) scrub(seconds)
      }}
      onValueCommit={([seconds]) => {
        if (releasedWithoutDrag.current) return
        if (seconds !== undefined) onSeek(seconds)
        scrub(null)
      }}
      onPointerDown={() => {
        pointerDown.current = true
      }}
      // Runs before Radix's own handler, which commits whenever the value differs from
      // the one at the press. A drag that ends where it started commits nothing, so its
      // preview closes here; a press on the knob during which `timeupdate` moved the value
      // would commit a stale position, so that commit is skipped.
      onPointerUp={() => {
        releasedWithoutDrag.current = !previewing.current
        queueMicrotask(() => {
          releasedWithoutDrag.current = false
        })
        pointerDown.current = false
        scrub(null)
      }}
      onPointerCancel={() => {
        pointerDown.current = false
        scrub(null)
      }}
      onPointerMove={(event) => {
        if (event.pointerType !== 'mouse') return
        const box = event.currentTarget.getBoundingClientRect()
        // Whole seconds, rounded as Radix rounds a click, so the bubble names where it lands.
        setHovered(clamp(Math.round(clamp((event.clientX - box.left) / box.width, 0, 1) * max), 0, max))
      }}
      onPointerLeave={() => setHovered(null)}
      className={cn(
        'group/scrub relative flex h-6 w-full min-w-0 cursor-pointer touch-none items-center select-none data-disabled:cursor-default pointer-coarse:h-10',
        className,
      )}
    >
      {/* Under forced colours the greys and the navy would be dropped; system colours keep both bars. */}
      <SliderPrimitive.Track
        className={cn(
          'relative grow overflow-hidden forced-colors:bg-[GrayText] forced-colors:forced-color-adjust-none',
          drawn.track,
        )}
      >
        {/* Neither fill may take the pointer: Radix captures it on the pressed element. */}
        <span
          aria-hidden="true"
          className={cn('pointer-events-none absolute inset-y-0 left-0', drawn.buffered)}
          style={{ width: `${progressPercent(buffered, max)}%` }}
        />
        {drawn.hover !== undefined && hovered !== null && dragged === null && (
          <span
            aria-hidden="true"
            className={cn('pointer-events-none absolute inset-y-0 left-0', drawn.hover)}
            style={{ width: `${progressPercent(hovered, max)}%` }}
          />
        )}
        <SliderPrimitive.Range className="absolute h-full bg-primary forced-colors:bg-[Highlight]" />
      </SliderPrimitive.Track>
      {hovered !== null && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-full mb-0.5 -translate-x-1/2 rounded-sm bg-foreground px-1.5 py-0.5 text-xs font-medium text-background tabular-nums"
          // Held inside the track's ends, so the bubble never hangs over the clock beside it.
          style={{ left: `clamp(1.25rem, ${progressPercent(hovered, max)}%, calc(100% - 1.25rem))` }}
        >
          {formatClock(hovered)}
        </span>
      )}
      <SliderPrimitive.Thumb
        aria-label={label}
        aria-valuetext={formatPositionText(shown, duration, locale, 'din')}
        className={cn(
          'block ring-offset-background outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
          drawn.thumb,
        )}
      />
    </SliderPrimitive.Root>
  )
}

/** `0:42 / 2:44`: elapsed in the value tier, the total as metadata. */
export function PlaybackClock({
  position,
  duration,
  className,
}: {
  readonly position: number
  readonly duration: number
  readonly className?: string
}) {
  return (
    <span className={cn('shrink-0 text-xs whitespace-nowrap text-muted-foreground tabular-nums', className)}>
      <span className="text-foreground">{formatClock(position)}</span> / {formatClock(duration)}
    </span>
  )
}

/**
 * How the speed control is drawn.
 * - `ghost`: bare text, the first draft.
 * - `chip`: a bordered chip, so the figure reads as a control.
 * - `tag`: the chosen look (A3). A hairline tag in metadata grey at normal
 *   speed; any other speed turns it navy, since it is a setting the listener
 *   changed and may want to change back. 52px holds „1,75×" (about 50px), so
 *   the timeline does not shift when the speed changes.
 */
export type RateLook = 'ghost' | 'chip' | 'tag'

const RATE_TAG = {
  base: 'inline-flex h-7 min-w-13 shrink-0 items-center justify-center rounded-md border px-1.5 text-xs font-medium tabular-nums ring-offset-background transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 pointer-coarse:h-9',
  normal:
    'border-border text-muted-foreground hover:border-foreground/25 hover:text-foreground data-[state=open]:border-foreground/25 data-[state=open]:text-foreground',
  changed: 'border-primary/40 bg-primary/5 text-primary hover:border-primary/70 data-[state=open]:border-primary/70',
} as const

export function RateMenu({
  rate,
  onRate,
  look = 'ghost',
  className,
}: {
  readonly rate: number
  readonly onRate: (rate: number) => void
  readonly look?: RateLook
  readonly className?: string
}) {
  const locale = usePlayerLocale()
  const current = formatRate(rate, locale)
  const label = `Viteza de redare: ${current}`
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {look === 'tag' ? (
          <button
            type="button"
            aria-label={label}
            className={cn(RATE_TAG.base, rate === 1 ? RATE_TAG.normal : RATE_TAG.changed, className)}
          >
            {current}
          </button>
        ) : (
          <Button
            variant={look === 'chip' ? 'outline' : 'ghost'}
            size="sm"
            aria-label={label}
            className={cn(
              'tabular-nums',
              look === 'chip' ? 'h-7 min-w-11 px-1.5 text-xs shadow-none' : 'min-w-12 px-2',
              className,
            )}
          >
            {current}
          </Button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40">
        <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">Viteza de redare</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={String(rate)}
          onValueChange={(value) => {
            const chosen = PLAYBACK_RATES.find((option) => String(option) === value)
            if (chosen !== undefined) onRate(chosen)
          }}
        >
          {PLAYBACK_RATES.map((option) => (
            <DropdownMenuRadioItem key={option} value={String(option)} className="tabular-nums">
              {formatRate(option, locale)}
              {option === 1 && <span className="ml-auto pl-4 text-xs text-muted-foreground">normală</span>}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** `↺ 15` / `15 ↻` — the number is printed, not squeezed inside the glyph. */
export function SkipButton({
  direction,
  onSkip,
  className,
}: {
  readonly direction: 'back' | 'forward'
  readonly onSkip: (deltaSeconds: number) => void
  readonly className?: string
}) {
  const locale = usePlayerLocale()
  const spoken = formatSpokenDuration(SKIP_SECONDS, locale)
  const back = direction === 'back'
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => onSkip(back ? -SKIP_SECONDS : SKIP_SECONDS)}
      aria-label={back ? `Înapoi ${spoken}` : `Înainte ${spoken}`}
      className={cn('gap-1 px-2 tabular-nums', className)}
    >
      {back && <RotateCcw aria-hidden="true" />}
      <span className="text-xs font-medium">{SKIP_SECONDS}</span>
      {!back && <RotateCw aria-hidden="true" />}
    </Button>
  )
}

export function PlaybackError({ onRetry, className }: { readonly onRetry: () => void; readonly className?: string }) {
  return (
    <p role="alert" className={cn('flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-status-blocked-fg', className)}>
      <CircleAlert aria-hidden="true" className="size-3.5 shrink-0" />
      <span>Înregistrarea nu s-a putut încărca.</span>
      <button
        type="button"
        onClick={onRetry}
        className="rounded-xs font-medium underline underline-offset-2 ring-offset-background outline-none hover:no-underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        Reîncearcă
      </button>
    </p>
  )
}
