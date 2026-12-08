import { useEffect, useReducer, useRef } from 'react'
import type { ComponentPropsWithRef, SyntheticEvent } from 'react'

import { SKIP_SECONDS, bufferedEndAt, clamp, initialPlayerState, reducePlayer } from './player.model'
import type { PlayerState } from './player.model'

/**
 * The audio player's DOM half. A real `<audio preload="none">` is rendered by
 * the component (spread `audioProps` onto it), so the server prints the
 * element and nothing is fetched until the listener asks. State is derived
 * from the element's own events, never set optimistically, except for a seek,
 * which the element reports only once it has data.
 */

/** One recording, as its link is added to an article or a summary. See `AGENTS.md` in this folder. */
export type AudioTrack = {
  readonly src: string
  readonly title: string
  /**
   * The recording's length, measured from the hosted file and recorded with
   * the link. The player prints it before any audio loads — on the server
   * too — and the element's own figure replaces it once playback starts.
   */
  readonly durationSeconds: number
}

export type AudioPlayer = PlayerState & {
  readonly audioProps: ComponentPropsWithRef<'audio'>
  /** Play, pause, replay after the end, or retry after an error — whatever the main button means now. */
  readonly toggle: () => void
  readonly seek: (seconds: number) => void
  readonly skip: (deltaSeconds: number) => void
  readonly setRate: (rate: number) => void
  /** Pause, rewind and return to the not-started state (a docked player's close button). */
  readonly stop: () => void
}

/**
 * The one element allowed to make sound. Two players on a page (or four in the
 * compare view) must never talk over each other: starting one pauses the other.
 * Written only from event handlers, so the server never touches it.
 */
let activeElement: HTMLAudioElement | null = null

function claimPlayback(element: HTMLAudioElement): void {
  if (activeElement !== null && activeElement !== element) activeElement.pause()
  activeElement = element
}

const MEDIA_SESSION_ACTIONS = ['play', 'pause', 'seekbackward', 'seekforward', 'seekto'] as const

function setActionHandler(action: MediaSessionAction, handler: MediaSessionActionHandler | null): void {
  try {
    navigator.mediaSession.setActionHandler(action, handler)
  } catch {
    // An action this browser does not know; the others still work.
  }
}

/** Clears the lock-screen title and controls, so they cannot play an element that has left the page. */
function releaseMediaSession(): void {
  if (!('mediaSession' in navigator)) return
  navigator.mediaSession.metadata = null
  for (const action of MEDIA_SESSION_ACTIONS) setActionHandler(action, null)
}

/** Lock-screen and headset controls on phones: the title, and play/pause/skip wired to this element. */
function claimMediaSession(element: HTMLAudioElement, track: AudioTrack): void {
  if (!('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return
  navigator.mediaSession.metadata = new MediaMetadata({ title: track.title, artist: 'Transparenta.eu' })
  setActionHandler('play', () => void element.play().catch(() => undefined))
  setActionHandler('pause', () => element.pause())
  setActionHandler('seekbackward', (details) => {
    element.currentTime = Math.max(element.currentTime - (details.seekOffset ?? SKIP_SECONDS), 0)
  })
  setActionHandler('seekforward', (details) => {
    element.currentTime = element.currentTime + (details.seekOffset ?? SKIP_SECONDS)
  })
  setActionHandler('seekto', (details) => {
    if (details.seekTime !== undefined) element.currentTime = details.seekTime
  })
}

function readBuffered(element: HTMLAudioElement): number {
  const ranges: Array<readonly [number, number]> = []
  for (let index = 0; index < element.buffered.length; index += 1) {
    ranges.push([element.buffered.start(index), element.buffered.end(index)])
  }
  return bufferedEndAt(ranges, element.currentTime)
}

type MediaEvent = SyntheticEvent<HTMLAudioElement>

export function useAudioPlayer(track: AudioTrack): AudioPlayer {
  const ref = useRef<HTMLAudioElement>(null)
  const [state, dispatch] = useReducer(reducePlayer, track.durationSeconds, initialPlayerState)

  useEffect(() => {
    const element = ref.current
    return () => {
      if (element === null || activeElement !== element) return
      activeElement = null
      releaseMediaSession()
    }
  }, [])

  function play(element: HTMLAudioElement): void {
    // A rejected play() (a pause that interrupts the load, a blocked autoplay) leaves the
    // element paused without a `pause` event; an unplayable file reports through `error`.
    element.play().catch(() => {
      if (element.error === null && element.paused) dispatch({ type: 'pause' })
    })
  }

  function seek(seconds: number): void {
    const element = ref.current
    if (element === null) return
    const target = clamp(seconds, 0, state.duration)
    // Before the first byte this sets the start position, which the element honours once it loads.
    element.currentTime = target
    dispatch({ type: 'seek', seconds: target })
  }

  const audioProps: ComponentPropsWithRef<'audio'> = {
    ref,
    src: track.src,
    // Nothing before the first press: the length is recorded with the link, so a page view
    // costs no audio download.
    preload: 'none',
    // A CORS request, as the map tiles make: the bucket answers it, and the dev server's
    // `Cross-Origin-Embedder-Policy: require-corp` blocks a no-cors cross-origin media load.
    crossOrigin: 'anonymous',
    onPlay: (event: MediaEvent) => {
      claimPlayback(event.currentTarget)
      claimMediaSession(event.currentTarget, track)
      dispatch({ type: 'play' })
    },
    onPlaying: () => dispatch({ type: 'playing' }),
    onWaiting: () => dispatch({ type: 'waiting' }),
    onPause: () => dispatch({ type: 'pause' }),
    onEnded: () => dispatch({ type: 'ended' }),
    onError: () => dispatch({ type: 'error' }),
    onTimeUpdate: (event: MediaEvent) => dispatch({ type: 'time', seconds: event.currentTarget.currentTime }),
    // Seeks the player did not make — from the lock screen or a headset — still leave the end behind.
    onSeeking: (event: MediaEvent) => dispatch({ type: 'seek', seconds: event.currentTarget.currentTime }),
    onDurationChange: (event: MediaEvent) => dispatch({ type: 'duration', seconds: event.currentTarget.duration }),
    onProgress: (event: MediaEvent) => dispatch({ type: 'buffered', seconds: readBuffered(event.currentTarget) }),
    onRateChange: (event: MediaEvent) => dispatch({ type: 'rate', rate: event.currentTarget.playbackRate }),
  }

  return {
    ...state,
    audioProps,
    toggle: () => {
      const element = ref.current
      if (element === null) return
      if (state.status === 'error') {
        // `load()` rewinds to zero; a recording that failed mid-way resumes where it stopped.
        const resumeAt = element.currentTime
        element.load()
        element.currentTime = resumeAt
        play(element)
        return
      }
      // An ended element restarts from zero on play(), by the spec.
      if (element.paused) play(element)
      else element.pause()
    },
    seek,
    skip: (deltaSeconds) => seek((ref.current?.currentTime ?? state.position) + deltaSeconds),
    setRate: (rate) => {
      const element = ref.current
      if (element === null) return
      // The default survives a reload of the source; the current rate does not.
      element.defaultPlaybackRate = rate
      element.playbackRate = rate
    },
    stop: () => {
      const element = ref.current
      if (element === null) return
      element.pause()
      element.currentTime = 0
      dispatch({ type: 'reset' })
    },
  }
}
