// `Intl.ListFormat` (every supported browser, Node 12+) joins „2 minute și 44 de secunde"
// in the reader's language. The app's `lib` stops at ES2020; this reference adds the
// ES2021 Intl typings to the whole program, not to this file alone.
/// <reference lib="es2021.intl" />

/**
 * The audio player's pure half: the playback state machine and the formatting
 * of time. No React, no DOM — everything here is a function of its arguments,
 * so it is what the tests pin down.
 */

export type PlayerStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'ended' | 'error'

export type PlayerState = {
  readonly status: PlayerStatus
  /** Seconds from the start. */
  readonly position: number
  /** Seconds. Starts as the length recorded with the link (`AudioTrack.durationSeconds`), then the element's own figure once it reads the file. */
  readonly duration: number
  /** End of the buffered range around the position, in seconds. */
  readonly buffered: number
  readonly rate: number
}

/** What the `<audio>` element reports, plus the one thing the player does before it can: a seek. */
export type PlayerEvent =
  | { readonly type: 'play' }
  | { readonly type: 'playing' }
  | { readonly type: 'waiting' }
  | { readonly type: 'pause' }
  | { readonly type: 'ended' }
  | { readonly type: 'error' }
  | { readonly type: 'time'; readonly seconds: number }
  | { readonly type: 'seek'; readonly seconds: number }
  | { readonly type: 'duration'; readonly seconds: number }
  | { readonly type: 'buffered'; readonly seconds: number }
  | { readonly type: 'rate'; readonly rate: number }

export const PLAYBACK_RATES = [0.75, 1, 1.25, 1.5, 1.75, 2] as const

/**
 * How far the lock-screen and headset skip buttons jump when the system names
 * no distance. Fifteen seconds is a sentence or two of narration.
 */
export const SKIP_SECONDS = 15

export function initialPlayerState(recordedDuration: number): PlayerState {
  return { status: 'idle', position: 0, duration: Math.max(recordedDuration, 0), buffered: 0, rate: 1 }
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

/**
 * Whether the length is known. The link should always carry it (`AGENTS.md`);
 * a 0 means it did not, and stays unknown until the element reads the file.
 */
export function isDurationKnown(duration: number): boolean {
  return duration > 0
}

/** A time within the recording: from zero to its length, or just non-negative while the length is unknown. */
function withinLength(seconds: number, duration: number): number {
  return isDurationKnown(duration) ? clamp(seconds, 0, duration) : Math.max(seconds, 0)
}

/** Whether the listener has started the player — the switch that turns the entry row into the player. */
export function hasStarted(status: PlayerStatus): boolean {
  return status !== 'idle'
}

/** Whether the listener's intent is "playing", buffering included. */
export function isPlaybackIntended(status: PlayerStatus): boolean {
  return status === 'playing' || status === 'loading'
}

export function reducePlayer(state: PlayerState, event: PlayerEvent): PlayerState {
  switch (event.type) {
    case 'play':
      return state.status === 'playing' ? state : { ...state, status: 'loading' }
    case 'playing':
      return { ...state, status: 'playing' }
    case 'waiting':
      return isPlaybackIntended(state.status) ? { ...state, status: 'loading' } : state
    case 'pause':
      // `pause` also fires on the way to `ended`, which is not a pause the listener chose; before
      // the first press and after an error there is no playback to pause.
      return state.status === 'idle' || state.status === 'ended' || state.status === 'error'
        ? state
        : { ...state, status: 'paused' }
    case 'ended':
      return { ...state, status: 'ended', position: isDurationKnown(state.duration) ? state.duration : state.position }
    case 'error':
      return { ...state, status: 'error' }
    case 'time':
      return { ...state, position: withinLength(event.seconds, state.duration) }
    case 'seek': {
      const position = withinLength(event.seconds, state.duration)
      const leftTheEnd = state.status === 'ended' && (!isDurationKnown(state.duration) || position < state.duration)
      return { ...state, position, status: leftTheEnd ? 'paused' : state.status }
    }
    case 'duration':
      if (!Number.isFinite(event.seconds) || event.seconds <= 0) return state
      return { ...state, duration: event.seconds, position: clamp(state.position, 0, event.seconds) }
    case 'buffered':
      return { ...state, buffered: withinLength(event.seconds, state.duration) }
    case 'rate':
      return { ...state, rate: event.rate }
  }
}

/** Whole seconds, never negative; `NaN` and `Infinity` read as zero. */
export function wholeSeconds(seconds: number): number {
  return Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0
}

function splitSeconds(seconds: number) {
  const total = wholeSeconds(seconds)
  return { hours: Math.floor(total / 3600), minutes: Math.floor((total % 3600) / 60), seconds: total % 60 }
}

/** The clock a player prints: `m:ss`, or `h:mm:ss` from an hour up. */
export function formatClock(seconds: number): string {
  const parts = splitSeconds(seconds)
  const ss = String(parts.seconds).padStart(2, '0')
  if (parts.hours > 0) return `${parts.hours}:${String(parts.minutes).padStart(2, '0')}:${ss}`
  return `${parts.minutes}:${ss}`
}

const MINUS = '−'

/**
 * Time left, as `−m:ss`. Computed from the floored clocks, so elapsed and
 * remaining always add up to the total the player prints.
 */
export function formatRemaining(position: number, duration: number): string {
  // An unknown length has no time left to print, and „−0:00" would claim the end.
  if (!isDurationKnown(duration)) return `${MINUS}–:––`
  return `${MINUS}${formatClock(wholeSeconds(duration) - wholeSeconds(position))}`
}

function formatUnit(value: number, unit: 'hour' | 'minute' | 'second', locale: string): string {
  return new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'long' }).format(value)
}

/** A duration as words, for screen readers and labels: „2 minute și 44 de secunde". */
export function formatSpokenDuration(seconds: number, locale: string): string {
  const parts = splitSeconds(seconds)
  const words: string[] = []
  if (parts.hours > 0) words.push(formatUnit(parts.hours, 'hour', locale))
  if (parts.minutes > 0) words.push(formatUnit(parts.minutes, 'minute', locale))
  if (parts.seconds > 0 || words.length === 0) words.push(formatUnit(parts.seconds, 'second', locale))
  return new Intl.ListFormat(locale, { type: 'conjunction', style: 'long' }).format(words)
}

/** The slider's `aria-valuetext`: where the listener is, out of how long. */
export function formatPositionText(position: number, duration: number, locale: string, separator: string): string {
  if (!isDurationKnown(duration)) return formatSpokenDuration(position, locale)
  return `${formatSpokenDuration(position, locale)} ${separator} ${formatSpokenDuration(duration, locale)}`
}

/** Listening time rounded to whole minutes, never below one: the read-time line's twin, „3 min.". */
export function formatListenTime(seconds: number, locale: string): string {
  const minutes = Math.max(1, Math.round(wholeSeconds(seconds) / 60))
  return new Intl.NumberFormat(locale, { style: 'unit', unit: 'minute', unitDisplay: 'short' }).format(minutes)
}

/** A playback rate as the control prints it: „1,25×". */
export function formatRate(rate: number, locale: string): string {
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(rate)}×`
}

/** Share of the way through, 0–100, for a fill drawn by width. */
export function progressPercent(position: number, duration: number): number {
  if (!isDurationKnown(duration)) return 0
  return clamp((position / duration) * 100, 0, 100)
}

/** End of the buffered range that contains `position`, or 0 when none does. */
export function bufferedEndAt(ranges: ReadonlyArray<readonly [number, number]>, position: number): number {
  const containing = ranges.find(([start, end]) => start <= position && position <= end)
  return containing ? containing[1] : 0
}
