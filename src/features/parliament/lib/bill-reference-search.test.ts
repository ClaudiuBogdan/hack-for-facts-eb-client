import { describe, expect, it } from 'vitest'
import { matchesBillReference } from './bill-reference-search'

describe('matchesBillReference', () => {
  const bill = ['PL-x 406/2024', 'L337/2024']

  it('finds a bill by either number, however it is written', () => {
    for (const typed of ['PL-x 406/2024', 'pl 406/2024', 'PLx 406', 'Pl. 406/2024', 'L337/2024', 'l 337 / 2024', '337/2024', '406', '/2024']) {
      expect(matchesBillReference(bill, typed), typed).toBe(true)
    }
  })

  it('does not take one register for the other, nor words for a number', () => {
    for (const typed of ['L406/2024', 'PL-x 337', '405', 'lege', 'buget', '', ' ']) expect(matchesBillReference(bill, typed), typed).toBe(false)
  })
})
