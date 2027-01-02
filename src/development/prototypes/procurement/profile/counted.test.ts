import { expect, it } from 'vitest'
import { countedDirect, uncountedDirect } from './counted'

it('counts the purchases whose money it says, and the other records apart', () => {
  const direct = { count: 534, valued: 303, value: 20_686_485.92 }
  expect(countedDirect({ direct, name: 'x' })).toEqual({ direct: { ...direct, count: 303 }, name: 'x' })
  expect(uncountedDirect(direct)).toBe(231)
})

it('guesses nothing when a number is unknown', () => {
  expect(countedDirect({ direct: { count: 5, valued: null } }).direct.count).toBe(5)
  expect(uncountedDirect({ count: 5, valued: null })).toBeNull()
  expect(uncountedDirect({ count: 5, valued: 5 })).toBeNull()
})
