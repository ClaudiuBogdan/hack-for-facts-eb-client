import { describe, expect, it } from 'vitest'
import { isSamePublication } from './same-publication'

const REVIEWED = 'pnrr-release-v1:pnrr-v2-20261213T140237Z-a1de37def5e9'

describe('isSamePublication', () => {
  it('knows a publication by its id, and by its id with a version the API adds when it serves the same data again', () => {
    expect(isSamePublication(REVIEWED, REVIEWED)).toBe(true)
    expect(isSamePublication(`${REVIEWED}.a2`, REVIEWED)).toBe(true)
  })

  it.each([
    ['another publication', 'pnrr-release-v1:pnrr-v2-20261220T090000Z-0123456789ab'],
    ['an id that only begins alike', `${REVIEWED}0`],
    ['a version without a name', `${REVIEWED}.`],
    ['no release', undefined],
  ])('is not %s', (_what, release) => {
    expect(isSamePublication(release, REVIEWED)).toBe(false)
  })
})
