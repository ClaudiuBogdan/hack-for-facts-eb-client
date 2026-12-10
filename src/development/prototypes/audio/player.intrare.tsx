import { useState } from 'react'

import { useAudioPlayer } from './player.engine'
import { ArticleHead, PROTOTYPE_MARKER, useTestTrack } from './player.fixtures'
import { formatClock, formatListenTime, formatRemaining, hasStarted, isDurationKnown } from './player.model'
import { PlayToggle, PlaybackClock, PlaybackError, RateMenu, Scrubber, usePlayerLocale } from './player.parts'
import type { PlayerView, RateLook, ToggleLook, TrackLook } from './player.parts'

/**
 * How the entry row is drawn. The layout and the behaviour are the same in
 * every style; only the button, the timeline, the clock and the speed control
 * change.
 */
export type EntryLook = {
  readonly toggle: ToggleLook
  readonly track: TrackLook
  /** `total`: „0:42 / 2:44" after the track. `flank`: elapsed before it, time left after it. */
  readonly time: 'total' | 'flank'
  readonly rate: RateLook
}

export const ENTRY_LOOKS = {
  /** The first draft, kept for comparison. */
  baza: { toggle: 'square', track: 'playhead', time: 'total', rate: 'ghost' },
  plin: { toggle: 'solid', track: 'dot', time: 'flank', rate: 'chip' },
  contur: { toggle: 'outline', track: 'hairline', time: 'flank', rate: 'chip' },
  /** The chosen style. */
  cerc: { toggle: 'circle', track: 'rail', time: 'flank', rate: 'tag' },
} as const satisfies Readonly<Record<string, EntryLook>>

/**
 * Direction A — the entry under the title. At rest it is one quiet row
 * between hairlines: a play button labelled „Ascultă articolul", with „3 min.
 * · voce sintetică" beneath. The first press turns the same row into the
 * player — timeline, clock, speed — at the same height, so the article below
 * never moves. The play button is one button throughout; only its text
 * collapses, so keyboard focus stays put.
 */
export function EntryRow({
  view,
  title,
  look,
}: {
  readonly view: PlayerView
  readonly title: string
  readonly look: EntryLook
}) {
  const locale = usePlayerLocale()
  const [scrubbed, setScrubbed] = useState<number | null>(null)
  const started = hasStarted(view.status)
  const shown = scrubbed ?? view.position
  // Each clock is as wide as its longest reading („2:44", „−2:44"), so the
  // timeline between them never shifts as the digits change.
  const clockChars = formatClock(view.duration).length

  const scrubber = (
    <Scrubber
      position={view.position}
      duration={view.duration}
      buffered={view.buffered}
      onSeek={view.seek}
      onScrub={setScrubbed}
      look={look.track}
      className="flex-1"
    />
  )

  return (
    // A size container, so the row's own width — not the window's — decides what fits.
    <div role="group" aria-label={`Versiunea audio: ${title}`} className="@container border-y py-2.5">
      <div className="flex min-h-10 items-center gap-3">
        <PlayToggle status={view.status} onToggle={view.toggle} look={look.toggle}>
          {started ? undefined : (
            <span className="flex flex-col pr-1">
              <span className="text-sm font-medium group-hover/toggle:underline group-hover/toggle:underline-offset-4">
                Ascultă articolul
              </span>
              {/* A link recorded without its length (AGENTS.md) prints none rather than a guess;
                  the line keeps its height either way. */}
              <span className="text-xs text-muted-foreground tabular-nums">
                {isDurationKnown(view.duration) && `${formatListenTime(view.duration, locale)} · `}voce sintetică
              </span>
            </span>
          )}
        </PlayToggle>
        {started && look.time === 'total' && (
          <>
            {scrubber}
            <PlaybackClock position={shown} duration={view.duration} />
          </>
        )}
        {started && look.time === 'flank' && (
          <div className="flex min-w-0 flex-1 items-center gap-2.5 text-xs tabular-nums">
            <span className="shrink-0 text-right font-medium text-foreground" style={{ minWidth: `${clockChars}ch` }}>
              {formatClock(shown)}
            </span>
            {scrubber}
            {/* Below a 20rem row (a 320px phone) the time left gives its width to the timeline. */}
            <span className="hidden shrink-0 text-muted-foreground @xs:block" style={{ minWidth: `${clockChars + 1}ch` }}>
              {formatRemaining(shown, view.duration)}
            </span>
          </div>
        )}
        {started && (
          <RateMenu
            rate={view.rate}
            onRate={view.setRate}
            look={look.rate}
            className={look.rate === 'ghost' ? '-mr-2' : undefined}
          />
        )}
      </div>
      {/* From `sm` up, indented past the 40px button and its gap, so it lines up with the
          clock; on a phone it takes the full width rather than wrap into three lines. */}
      {view.status === 'error' && <PlaybackError onRetry={view.toggle} className="mt-2 sm:pl-13" />}
    </div>
  )
}

function EntryDemo({ look }: { readonly look: EntryLook }) {
  const track = useTestTrack()
  const player = useAudioPlayer(track)
  return (
    <div className="p-6 sm:p-8" data-dev-marker={PROTOTYPE_MARKER}>
      <ArticleHead>
        <div className="mt-6">
          <EntryRow view={player} title={track.title} look={look} />
        </div>
      </ArticleHead>
      <audio {...player.audioProps} />
    </div>
  )
}

export function PlayerIntrare() {
  return <EntryDemo look={ENTRY_LOOKS.baza} />
}

export function PlayerIntrarePlin() {
  return <EntryDemo look={ENTRY_LOOKS.plin} />
}

export function PlayerIntrareContur() {
  return <EntryDemo look={ENTRY_LOOKS.contur} />
}

export function PlayerIntrareCerc() {
  return <EntryDemo look={ENTRY_LOOKS.cerc} />
}
