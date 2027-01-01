import { beforeEach, describe, expect, it, vi } from 'vitest'
import { deleteOwnList, readOwnList, relationsOf, saveOwnList, type OwnList } from './own-list'

const LIST: OwnList = { id: 'one', edition: 'edition-1', groups: [{ id: 'labc', label: 'Membru', codes: ['4305857'] }, { id: 'ldef', label: null, codes: ['4485391'] }] }

describe('the list kept in the browser', () => {
  beforeEach(() => localStorage.clear())

  it('is one account’s: another one never sees it', () => {
    expect(saveOwnList('user-1', LIST)).toBe(true)
    expect(readOwnList('user-1')).toEqual(LIST)
    expect(readOwnList('user-2')).toBeNull()
    expect(readOwnList(null)).toBeNull()
  })

  it('goes whole when it is deleted', () => {
    saveOwnList('user-1', LIST)
    deleteOwnList('user-1')
    expect(readOwnList('user-1')).toBeNull()
    expect(JSON.stringify(localStorage)).not.toContain('4305857')
  })

  it.each([['broken text', '{'], ['another shape', '{"groups":[]}'], ['a value that is no code', JSON.stringify({ ...LIST, groups: [{ id: 'l', label: null, codes: ['Popescu'] }] })]])('reads %s as no list', (_case, stored) => {
    localStorage.setItem('ngo-finder-list:user-1', stored)
    expect(readOwnList('user-1')).toBeNull()
  })

  it('says when the browser cannot keep it', () => {
    const full = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })
    expect(saveOwnList('user-1', LIST)).toBe(false)
    full.mockRestore()
  })
})

describe('the relations a question can ask for', () => {
  it('are the labels by their place in the list, and none', () => {
    expect(relationsOf(LIST)).toEqual([
      { id: 'labc', word: 'group_1', label: 'Membru' },
      { id: 'ldef', word: 'group_2', label: null },
      { id: 'one-none', word: 'none', label: null },
    ])
    expect(relationsOf(null)).toEqual([])
  })
})
