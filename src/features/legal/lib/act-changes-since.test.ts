import { describe, expect, it } from 'vitest'
import type { LegalTimelineEntry } from '@/schemas/legal'
import { changesSince } from './act-changes-since'

const change = (label: string, effectiveDate: string | null): LegalTimelineEntry => ({ label, effectiveDate, eventSource: 'portal', kind: 'amendment', relatedActId: '1' })
const TODAY = '2026-12-31'
const labels = (timeline: readonly LegalTimelineEntry[], since: string, today = TODAY) => {
  const { past, coming, undated } = changesSince(timeline, since, today)
  return { past: past.map((one) => one.label), coming: coming.map((one) => one.label), undated: undated.map((one) => one.label) }
}

describe('changesSince', () => {
  const SERVED = [change('before', '2026-05-18'), change('on the day', '2026-05-19'), change('after', '2026-05-20'), change('today', '2026-12-31'), change('tomorrow', '2027-01-01'), change('no day', null)]

  it('takes the chosen day and today with the days between them, newest first', () => {
    expect(labels(SERVED, '2026-05-19')).toEqual({ past: ['today', 'after', 'on the day'], coming: ['tomorrow'], undated: ['no day'] })
    expect(labels(SERVED, TODAY).past).toEqual(['today'])
  })

  it('finds nothing in a period that starts after today, and keeps what is coming apart', () => {
    expect(labels(SERVED, '2027-01-01')).toEqual({ past: [], coming: ['tomorrow'], undated: ['no day'] })
  })

  it('keeps two changes of one day in the order served, and what comes nearest first', () => {
    expect(labels([change('a', '2026-06-01'), change('b', '2026-06-01'), change('far', '2027-03-01'), change('near', '2027-02-01')], '2026-01-01')).toEqual({ past: ['a', 'b'], coming: ['near', 'far'], undated: [] })
  })

  it('takes a day the calendar does not have for no day, never for the day it rolls over to', () => {
    expect(labels([change('30 February', '2026-02-30')], '2026-01-01')).toEqual({ past: [], coming: [], undated: ['30 February'] })
  })

  it('knows the leap day, reads a date with a time, and leaves what it was given as it was', () => {
    const served = Object.freeze([change('28th', '2024-02-28'), change('29th', '2024-02-29T00:00:00.000Z')])
    expect(labels(served, '2024-02-29').past).toEqual(['29th'])
  })
})
