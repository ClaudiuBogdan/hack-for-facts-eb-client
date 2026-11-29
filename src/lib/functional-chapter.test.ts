import { describe, expect, it } from 'vitest'
import { functionalChapterOf } from './functional-chapter'

describe('functionalChapterOf', () => {
  it('groups as the page does: two digits, unclassified and invisible characters out', () => {
    expect(functionalChapterOf('65.04.02')).toBe('65')
    expect(functionalChapterOf(`${String.fromCharCode(0x200b)}65.03`)).toBe('65')
    expect(functionalChapterOf('00.00.00')).toBeNull()
    expect(functionalChapterOf('0')).toBeNull()
    expect(functionalChapterOf(undefined)).toBeNull()
  })
})
