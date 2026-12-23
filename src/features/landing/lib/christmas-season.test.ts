import { describe, expect, it } from 'vitest'
import { isChristmas } from './christmas-season'

describe('isChristmas', () => {
  it.each([
    ['the last minute of November', '2026-11-30T23:59:59+02:00', false],
    ['the first of December, in Romania', '2026-12-01T00:00:00+02:00', true],
    ['Christmas Eve', '2026-12-24T18:00:00+02:00', true],
    ['the last minute of the sixth of January', '2027-01-06T23:59:59+02:00', true],
    ['the seventh of January', '2027-01-07T00:00:00+02:00', false],
    ['the summer after', '2027-07-01T12:00:00+03:00', false],
  ])('%s', (_, at, dressed) => {
    expect(isChristmas(new Date(at))).toBe(dressed)
  })
})
