import { describe, expect, it } from 'vitest'

import {
  bufferedEndAt,
  formatClock,
  formatListenTime,
  formatPositionText,
  formatRate,
  formatRemaining,
  formatSpokenDuration,
  initialPlayerState,
  isDurationKnown,
  progressPercent,
  reducePlayer,
} from './player.model'
import type { PlayerEvent, PlayerState } from './player.model'

const DURATION = 164.688

function run(events: ReadonlyArray<PlayerEvent>, from: PlayerState = initialPlayerState(DURATION)): PlayerState {
  return events.reduce(reducePlayer, from)
}

describe('reducePlayer — a listening session', () => {
  it('starts idle at zero with the recorded length, so the length prints before any audio loads', () => {
    expect(initialPlayerState(DURATION)).toEqual({ status: 'idle', position: 0, duration: DURATION, buffered: 0, rate: 1 })
  })

  it('with no length recorded, knows none until the element reports one, and still idles', () => {
    const before = initialPlayerState(0)
    expect(isDurationKnown(before.duration)).toBe(false)
    const after = run([{ type: 'duration', seconds: DURATION }], before)
    expect(after).toEqual({ ...before, duration: DURATION })
    expect(isDurationKnown(after.duration)).toBe(true)
  })

  it('turns an unreadable file into an error even from idle', () => {
    expect(run([{ type: 'error' }], initialPlayerState(0)).status).toBe('error')
  })

  it('plays through: loading until the element reports playing, then paused, then playing again', () => {
    expect(run([{ type: 'play' }]).status).toBe('loading')
    expect(run([{ type: 'play' }, { type: 'playing' }]).status).toBe('playing')
    expect(run([{ type: 'play' }, { type: 'playing' }, { type: 'pause' }]).status).toBe('paused')
    expect(run([{ type: 'play' }, { type: 'playing' }, { type: 'pause' }, { type: 'play' }, { type: 'playing' }]).status).toBe(
      'playing',
    )
  })

  it('shows buffering mid-play, and a stall while paused stays paused', () => {
    const playing = run([{ type: 'play' }, { type: 'playing' }])
    expect(reducePlayer(playing, { type: 'waiting' }).status).toBe('loading')
    expect(reducePlayer({ ...playing, status: 'paused' }, { type: 'waiting' }).status).toBe('paused')
  })

  it('a play event while already playing (a seek) does not flash the loading state', () => {
    const playing = run([{ type: 'play' }, { type: 'playing' }])
    expect(reducePlayer(playing, { type: 'play' }).status).toBe('playing')
  })

  it('ends at the full duration, and the pause the element fires around the end does not undo it', () => {
    const ended = run([{ type: 'play' }, { type: 'playing' }, { type: 'time', seconds: 160 }, { type: 'ended' }])
    expect(ended).toMatchObject({ status: 'ended', position: DURATION })
    expect(reducePlayer(ended, { type: 'pause' }).status).toBe('ended')
  })

  it('seeking back from the end leaves the ended state; seeking to the end does not', () => {
    const ended = run([{ type: 'ended' }])
    expect(reducePlayer(ended, { type: 'seek', seconds: 30 })).toMatchObject({ status: 'paused', position: 30 })
    expect(reducePlayer(ended, { type: 'seek', seconds: DURATION }).status).toBe('ended')
  })

  it('a reset returns to the not-started state, and the pause that follows it is ignored', () => {
    const reset = run([{ type: 'play' }, { type: 'playing' }, { type: 'time', seconds: 50 }, { type: 'reset' }])
    expect(reset).toMatchObject({ status: 'idle', position: 0 })
    expect(reducePlayer(reset, { type: 'pause' }).status).toBe('idle')
  })

  it('an error holds until the listener retries, and a retry goes back through loading', () => {
    const failed = run([{ type: 'play' }, { type: 'error' }])
    expect(failed.status).toBe('error')
    expect(reducePlayer(failed, { type: 'pause' }).status).toBe('error')
    expect(reducePlayer(failed, { type: 'play' }).status).toBe('loading')
  })

  it('clamps positions and seeks into the recording', () => {
    expect(run([{ type: 'seek', seconds: -5 }]).position).toBe(0)
    expect(run([{ type: 'seek', seconds: 999 }]).position).toBe(DURATION)
    expect(run([{ type: 'time', seconds: 999 }]).position).toBe(DURATION)
  })

  it("replaces the recorded length with the element's own, ignoring NaN, Infinity and 0", () => {
    expect(run([{ type: 'duration', seconds: 165.2 }]).duration).toBe(165.2)
    expect(run([{ type: 'duration', seconds: Number.NaN }]).duration).toBe(DURATION)
    expect(run([{ type: 'duration', seconds: Number.POSITIVE_INFINITY }]).duration).toBe(DURATION)
    expect(run([{ type: 'duration', seconds: 0 }]).duration).toBe(DURATION)
  })

  it('a shorter real duration pulls the position back inside it', () => {
    expect(run([{ type: 'seek', seconds: 160 }, { type: 'duration', seconds: 150 }]).position).toBe(150)
  })

  it('keeps the chosen rate across a reset', () => {
    expect(run([{ type: 'rate', rate: 1.5 }, { type: 'reset' }]).rate).toBe(1.5)
  })

  it('a pause while the recording loads is a pause', () => {
    expect(run([{ type: 'play' }, { type: 'pause' }]).status).toBe('paused')
  })

  it('ends after the pause the element fires on the way to the end', () => {
    const playing = run([{ type: 'play' }, { type: 'playing' }])
    expect(run([{ type: 'time', seconds: DURATION }, { type: 'pause' }, { type: 'ended' }], playing)).toMatchObject({
      status: 'ended',
      position: DURATION,
    })
  })

  it('replays from the end: the rewind the element makes, then loading, then playing', () => {
    const ended = run([{ type: 'ended' }])
    const replay = [{ type: 'seek', seconds: 0 }, { type: 'play' }, { type: 'playing' }] as const
    expect(run(replay, ended)).toMatchObject({ status: 'playing', position: 0 })
  })

  it('a stall outside playback changes nothing', () => {
    for (const from of [run([]), run([{ type: 'ended' }]), run([{ type: 'error' }])]) {
      expect(reducePlayer(from, { type: 'waiting' })).toBe(from)
    }
  })

  it('with the length unknown, still follows the position and keeps it at the end', () => {
    const unknown = run([{ type: 'time', seconds: 42 }], initialPlayerState(0))
    expect(unknown.position).toBe(42)
    expect(reducePlayer(unknown, { type: 'ended' }).position).toBe(42)
    expect(reducePlayer(unknown, { type: 'seek', seconds: -3 }).position).toBe(0)
  })

  it('keeps the buffered end inside the recording', () => {
    expect(run([{ type: 'buffered', seconds: 999 }]).buffered).toBe(DURATION)
  })
})

describe('time formatting', () => {
  it('prints m:ss under an hour and h:mm:ss from an hour, flooring to whole seconds', () => {
    expect(formatClock(0)).toBe('0:00')
    expect(formatClock(9.99)).toBe('0:09')
    expect(formatClock(DURATION)).toBe('2:44')
    expect(formatClock(3600)).toBe('1:00:00')
    expect(formatClock(3725)).toBe('1:02:05')
  })

  it('reads NaN, Infinity and negative times as zero', () => {
    expect(formatClock(Number.NaN)).toBe('0:00')
    expect(formatClock(Number.POSITIVE_INFINITY)).toBe('0:00')
    expect(formatClock(-3)).toBe('0:00')
  })

  it('prints the time left with a true minus, adding up with the elapsed clock to the total', () => {
    expect(formatRemaining(42.7, DURATION)).toBe('−2:02')
    expect(formatRemaining(0, DURATION)).toBe('−2:44')
    expect(formatRemaining(DURATION, DURATION)).toBe('−0:00')
  })

  it('prints no time left, and speaks no total, while the length is unknown', () => {
    expect(formatRemaining(0, 0)).toBe('−–:––')
    expect(formatPositionText(0, 0, 'ro', 'din')).toBe('0 secunde')
  })

  it('speaks durations in Romanian with the right plural forms', () => {
    expect(formatSpokenDuration(DURATION, 'ro')).toBe('2 minute și 44 de secunde')
    expect(formatSpokenDuration(61, 'ro')).toBe('1 minut și 1 secundă')
    expect(formatSpokenDuration(15, 'ro')).toBe('15 secunde')
    expect(formatSpokenDuration(120, 'ro')).toBe('2 minute')
    expect(formatSpokenDuration(0, 'ro')).toBe('0 secunde')
    expect(formatSpokenDuration(3725, 'ro')).toBe('1 oră, 2 minute și 5 secunde')
  })

  it('follows the active locale', () => {
    expect(formatSpokenDuration(DURATION, 'en')).toBe('2 minutes and 44 seconds')
    expect(formatRate(1.25, 'ro')).toBe('1,25×')
    expect(formatRate(1.25, 'en')).toBe('1.25×')
    expect(formatRate(1, 'ro')).toBe('1×')
  })

  it('gives the slider a value text a screen reader can say', () => {
    expect(formatPositionText(42, DURATION, 'ro', 'din')).toBe('42 de secunde din 2 minute și 44 de secunde')
  })

  it('rounds listening time to whole minutes and never prints zero', () => {
    expect(formatListenTime(DURATION, 'ro')).toBe('3 min.')
    expect(formatListenTime(20, 'ro')).toBe('1 min.')
  })
})

describe('progress', () => {
  it('is a 0–100 share, and zero for an unknown duration', () => {
    expect(progressPercent(82.344, DURATION)).toBeCloseTo(50)
    expect(progressPercent(500, DURATION)).toBe(100)
    expect(progressPercent(10, 0)).toBe(0)
    expect(progressPercent(10, Number.NaN)).toBe(0)
  })

  it('takes the buffered range that holds the position, not the last one', () => {
    const ranges: ReadonlyArray<readonly [number, number]> = [
      [0, 30],
      [60, 90],
    ]
    expect(bufferedEndAt(ranges, 10)).toBe(30)
    expect(bufferedEndAt(ranges, 70)).toBe(90)
    expect(bufferedEndAt(ranges, 45)).toBe(0)
    expect(bufferedEndAt([], 0)).toBe(0)
  })
})
