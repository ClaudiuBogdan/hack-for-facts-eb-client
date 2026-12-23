import { describe, expect, it } from 'vitest'
import { chambersInView, transcriptDueDay, transcriptGap, transcriptGapsInView } from './transcript-gap'

describe('a chamber whose votes wait for their transcript', () => {
  it('is late when a vote older than the usual delay is newer than the newest transcript', () => {
    // The Senate on 23 December 2026: due by 2 December, and the last vote named is the newest of all.
    expect(transcriptGap('senat', { lastSitting: '2026-11-16', lastVote: '2026-12-21', lastDueVote: '2026-11-25' })).toEqual({
      chamber: 'senat',
      lastSitting: '2026-11-16',
      lastVote: '2026-12-21',
    })
  })

  it('is not late while the transcript is only younger than the usual delay', () => {
    expect(transcriptGap('camera', { lastSitting: '2026-12-16', lastVote: '2026-12-22', lastDueVote: '2026-11-25' })).toBeUndefined()
  })

  it('is not late on the first votes after a recess, however long it was', () => {
    // 2 February: the newest vote is of today, the one due is of before the recess and has its transcript.
    expect(transcriptGap('senat', { lastSitting: '2026-12-21', lastVote: '2027-02-02', lastDueVote: '2026-12-21' })).toBeUndefined()
  })

  it('stays late, with the new date, while a backlog comes in', () => {
    expect(transcriptGap('senat', { lastSitting: '2026-12-14', lastVote: '2026-12-21', lastDueVote: '2026-12-21' })).toMatchObject({ lastSitting: '2026-12-14' })
  })

  it('claims nothing without all three days', () => {
    expect(transcriptGap('senat', { lastSitting: undefined, lastVote: '2026-12-21', lastDueVote: '2026-11-25' })).toBeUndefined()
    expect(transcriptGap('senat', { lastSitting: '2026-11-16', lastVote: undefined, lastDueVote: undefined })).toBeUndefined()
  })

  it('counts the usual delay back from today', () => {
    expect(transcriptDueDay(new Date('2026-12-23T10:00:00Z'))).toBe('2026-12-02')
  })
})

describe('the lists a gap concerns', () => {
  const senate = { chamber: 'senat', lastSitting: '2026-11-16', lastVote: '2026-12-21' } as const
  const inView = (view: Parameters<typeof transcriptGapsInView>[1]) => transcriptGapsInView([senate], view).length === 1

  it('is a list of that chamber that goes past the newest transcript', () => {
    expect(inView({ chambers: ['camera', 'senat'], lastDay: undefined })).toBe(true)
    expect(inView({ chambers: ['senat'], lastDay: '2026-12-31' })).toBe(true)
    expect(inView({ chambers: ['camera'], lastDay: undefined })).toBe(false)
    expect(inView({ chambers: ['senat'], lastDay: '2026-11-16' })).toBe(false)
    expect(inView({ chambers: ['senat'], lastDay: '2025-12-31' })).toBe(false)
  })

  it('follows the chamber filter and the speaker', () => {
    const today = '2026-12-23'
    expect(chambersInView({ today })).toEqual(['camera', 'senat'])
    expect(chambersInView({ camera: 'senat', today })).toEqual(['senat'])
    expect(chambersInView({ camera: 'comun', today })).toEqual([])
    expect(chambersInView({ mandateKeys: ['1:2024:79'], today })).toEqual(['senat'])
    expect(chambersInView({ mandateKeys: ['2:2024:6'], camera: 'senat', today })).toEqual([])
    // Someone who left Parliament years ago has nothing missing; of two mandates only the running term counts.
    expect(chambersInView({ mandateKeys: ['1:2008:20'], today })).toEqual([])
    expect(chambersInView({ mandateKeys: ['1:2020:7', '2:2024:6'], today })).toEqual(['camera'])
  })
})
