import { describe, expect, it } from 'vitest'
import { decidingAnswer, pastDays, yearOfDay } from './past-days'

describe('the days an office was on the ballot', () => {
  it('gives a mayor’s race its deciding day, year by year, newest first', () => {
    const years = pastDays('mayor', '6468')
    expect(years.map((days) => yearOfDay(days[0]!))).toEqual(['2024', '2020', '2016', '2012', '2004'])
    expect(years[0]).toEqual(['ro:local:2024:2024-06-23'])
    expect(pastDays('mayor', '54975')[0]).toEqual(['ro:local:2024:2024-06-09'])
  })

  it('keeps a repeat held the next January in its edition', () => {
    expect(pastDays('mayor', '51056')[1]).toEqual(['ro:local:2020:2021-01-24'])
  })

  it('asks 2004’s days latest first, since no list of its runoffs exists here', () => {
    expect(pastDays('mayor', '54975')[4]).toEqual(['ro:local:2004:2004-06-27', 'ro:local:2004:2004-06-20', 'ro:local:2004:2004-06-13', 'ro:local:2004:2004-06-06'])
  })

  it('knows the days of the councils and of Parliament’s county contests, and none for a national office', () => {
    expect(pastDays('chamber', null).map((days) => days[0])).toEqual(['ro:parliamentary:2024:2024-12-01', 'ro:parliamentary:2020:2020-12-06', 'ro:parliamentary:2012:2012-12-09'])
    expect(pastDays('county_council_president', null).map((days) => yearOfDay(days[0]!))).toEqual(['2024', '2020', '2012'])
    expect(pastDays('president', null)).toEqual([])
    expect(pastDays('mayor', null)).toEqual([])
  })
})

describe('the day that decided an edition', () => {
  const day = (state: string, at: number) => ({ state, at })
  it('is the latest one served, past the days the place did not vote', () => {
    expect(decidingAnswer([day('none', 27), day('served', 20), day('none', 13), day('served', 6)])).toEqual(day('served', 20))
    expect(decidingAnswer([day('none', 27), day('none', 20)])).toEqual({ state: 'none' })
  })

  it('never falls back to an earlier round when a later day failed or is still read', () => {
    expect(decidingAnswer([day('none', 27), day('failed', 20), day('none', 13), day('served', 6)]).state).toBe('failed')
    expect(decidingAnswer([day('pending', 27), day('served', 20)]).state).toBe('pending')
  })
})
