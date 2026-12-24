import { describe, it, expect, vi } from 'vitest'

// Mock Lingui modules before importing anything that uses them
vi.mock('@lingui/core/macro', () => ({
  msg: (strings: TemplateStringsArray) => strings[0],
  t: (strings: TemplateStringsArray) => strings[0],
}))

vi.mock('@lingui/core', () => ({
  i18n: {
    _: (msg: unknown) => (typeof msg === 'string' ? msg : String(msg)),
    locale: 'en',
  },
}))

// Mock JSON imports
vi.mock('@/assets/functional-classifications-general-ro.json', () => ({
  default: [],
}))

vi.mock('@/assets/functional-classifications-general-en.json', () => ({
  default: [],
}))

vi.mock('@/assets/economic-classifications-general-ro.json', () => ({
  default: [],
}))

vi.mock('@/assets/economic-classifications-general-en.json', () => ({
  default: [],
}))

// Mock getUserLocale
vi.mock('@/lib/utils', () => ({
  getUserLocale: vi.fn(() => 'en'),
}))

import {
  getClassificationLevel,
  parseClassificationCode,
  getParentCode,
  isChildOf,
  isDescendantOf,
  getAncestorCodes,
  getCodePath,
  filterClassifications,
  getSearchMatchesWithAncestors,
  codeMatchesSearch,
  buildClassificationTree,
  classificationHierarchy,
  mergeClassifications,
} from './classification-explorer-utils'
import type { FlatClassification } from '@/types/classification-explorer'

describe('classification-explorer-utils', () => {
  describe('getClassificationLevel', () => {
    it('returns chapter for codes without dots', () => {
      expect(getClassificationLevel('68')).toBe('chapter')
      expect(getClassificationLevel('10')).toBe('chapter')
      expect(getClassificationLevel('1')).toBe('chapter')
    })

    it('returns subchapter for codes with one dot', () => {
      expect(getClassificationLevel('68.03')).toBe('subchapter')
      expect(getClassificationLevel('10.01')).toBe('subchapter')
    })

    it('returns paragraph for codes with two or more dots', () => {
      expect(getClassificationLevel('68.03.01')).toBe('paragraph')
      expect(getClassificationLevel('10.01.30')).toBe('paragraph')
      expect(getClassificationLevel('10.01.30.01')).toBe('paragraph')
    })
  })

  describe('parseClassificationCode', () => {
    it('parses chapter-only code', () => {
      const result = parseClassificationCode('68')
      expect(result).toEqual({
        chapter: '68',
        subchapter: undefined,
        paragraph: undefined,
      })
    })

    it('parses subchapter code', () => {
      const result = parseClassificationCode('68.03')
      expect(result).toEqual({
        chapter: '68',
        subchapter: '68.03',
        paragraph: undefined,
      })
    })

    it('parses paragraph code', () => {
      const result = parseClassificationCode('68.03.01')
      expect(result).toEqual({
        chapter: '68',
        subchapter: '68.03',
        paragraph: '68.03.01',
      })
    })

    it('parses deeply nested code', () => {
      const result = parseClassificationCode('68.03.01.02')
      expect(result).toEqual({
        chapter: '68',
        subchapter: '68.03',
        paragraph: '68.03.01.02',
      })
    })
  })

  describe('getParentCode', () => {
    it('returns null for chapter-level code', () => {
      expect(getParentCode('68')).toBeNull()
      expect(getParentCode('10')).toBeNull()
    })

    it('returns chapter for subchapter', () => {
      expect(getParentCode('68.03')).toBe('68')
      expect(getParentCode('10.01')).toBe('10')
    })

    it('returns subchapter for paragraph', () => {
      expect(getParentCode('68.03.01')).toBe('68.03')
    })

    it('returns parent for deeply nested code', () => {
      expect(getParentCode('68.03.01.02')).toBe('68.03.01')
    })
  })

  describe('isChildOf', () => {
    it('returns true for direct children', () => {
      expect(isChildOf('68.03', '68')).toBe(true)
      expect(isChildOf('68.03.01', '68.03')).toBe(true)
    })

    it('returns false for self-reference', () => {
      expect(isChildOf('68', '68')).toBe(false)
    })

    it('returns true for grandchildren (implementation checks startsWith)', () => {
      // Note: The implementation uses startsWith(parent + '.'), so grandchildren also match
      // This effectively checks "is descendant" rather than "is direct child"
      expect(isChildOf('68.03.01', '68')).toBe(true)
    })

    it('returns false for unrelated codes', () => {
      expect(isChildOf('69.03', '68')).toBe(false)
      expect(isChildOf('10.01', '68')).toBe(false)
    })
  })

  describe('isDescendantOf', () => {
    it('returns true for direct children', () => {
      expect(isDescendantOf('68.03', '68')).toBe(true)
    })

    it('returns true for grandchildren', () => {
      expect(isDescendantOf('68.03.01', '68')).toBe(true)
      expect(isDescendantOf('68.03.01.02', '68')).toBe(true)
    })

    it('returns false for self', () => {
      expect(isDescendantOf('68', '68')).toBe(false)
    })

    it('returns false for unrelated codes', () => {
      expect(isDescendantOf('10.01', '68')).toBe(false)
    })
  })

  describe('getAncestorCodes', () => {
    it('returns empty array for chapter', () => {
      expect(getAncestorCodes('68')).toEqual([])
    })

    it('returns chapter for subchapter', () => {
      expect(getAncestorCodes('68.03')).toEqual(['68'])
    })

    it('returns all ancestors for paragraph', () => {
      expect(getAncestorCodes('68.03.01')).toEqual(['68', '68.03'])
    })

    it('returns all ancestors for deeply nested code', () => {
      expect(getAncestorCodes('68.03.01.02')).toEqual(['68', '68.03', '68.03.01'])
    })
  })

  describe('getCodePath', () => {
    it('returns single element for chapter', () => {
      expect(getCodePath('68')).toEqual(['68'])
    })

    it('returns full path for subchapter', () => {
      expect(getCodePath('68.03')).toEqual(['68', '68.03'])
    })

    it('returns full path for paragraph', () => {
      expect(getCodePath('68.03.01')).toEqual(['68', '68.03', '68.03.01'])
    })
  })

  describe('filterClassifications', () => {
    const classifications: FlatClassification[] = [
      { code: '68', name: 'Social Protection', description: undefined },
      { code: '68.03', name: 'Elderly Care', description: undefined },
      { code: '70', name: 'Education', description: undefined },
      { code: '70.11', name: 'Primary Education', description: undefined },
    ]

    it('returns all for empty search', () => {
      expect(filterClassifications(classifications, '')).toEqual(classifications)
      expect(filterClassifications(classifications, '   ')).toEqual(classifications)
    })

    it('filters by code', () => {
      const result = filterClassifications(classifications, '68')
      expect(result).toHaveLength(2)
      expect(result.map((c) => c.code)).toEqual(['68', '68.03'])
    })

    it('filters by name case-insensitive', () => {
      const result = filterClassifications(classifications, 'education')
      expect(result).toHaveLength(2)
      expect(result.map((c) => c.code)).toEqual(['70', '70.11'])
    })

    it('filters by partial name', () => {
      const result = filterClassifications(classifications, 'care')
      expect(result).toHaveLength(1)
      expect(result[0]!.code).toBe('68.03')
    })

    it('returns empty for no matches', () => {
      const result = filterClassifications(classifications, 'xyz')
      expect(result).toHaveLength(0)
    })
  })

  describe('getSearchMatchesWithAncestors', () => {
    const classifications: FlatClassification[] = [
      { code: '68', name: 'Social Protection', description: undefined },
      { code: '68.03', name: 'Elderly Care', description: undefined },
      { code: '68.03.01', name: 'Nursing Homes', description: undefined },
      { code: '70', name: 'Education', description: undefined },
    ]

    it('returns matches and their ancestors', () => {
      const result = getSearchMatchesWithAncestors(classifications, 'nursing')
      expect(result.has('68.03.01')).toBe(true) // match
      expect(result.has('68.03')).toBe(true) // ancestor
      expect(result.has('68')).toBe(true) // ancestor
      expect(result.has('70')).toBe(false)
    })

    it('returns empty set for no matches', () => {
      const result = getSearchMatchesWithAncestors(classifications, 'xyz')
      expect(result.size).toBe(0)
    })
  })

  describe('a search without diacritics', () => {
    const listed: FlatClassification[] = [
      { code: '65', name: 'Învățământ' },
      { code: '66', name: 'Sănătate' },
    ]

    it('finds the names written with them, and the other way round', () => {
      expect(filterClassifications(listed, 'invatamant').map(({ code }) => code)).toEqual(['65'])
      expect(filterClassifications(listed, 'SANATATE').map(({ code }) => code)).toEqual(['66'])
      expect(filterClassifications([{ code: '66', name: 'Sanatate' }], 'sănătate')).toHaveLength(1)
      // The old cedilla letters, as some of the lists still write them.
      expect(filterClassifications([{ code: '56.45', name: 'Transferuri destinate cofinanţării' }], 'cofinanțării')).toHaveLength(1)
      expect(codeMatchesSearch('65', listed, 'invatamant')).toBe(true)
    })
  })

  describe('a code the list files under another chapter', () => {
    // The economic list keeps 91.01 under 90: there is no chapter 91.
    const listed: FlatClassification[] = [
      { code: '90', name: 'Reserves, surplus/deficit' },
      { code: '91.01', name: 'Reserves', parent: '90' },
      { code: '92.01', name: 'Surplus', parent: '90' },
    ]

    it('is a child of the chapter the list gives it, and no chapter is made up from its number', () => {
      const tree = buildClassificationTree(listed)
      expect(tree.map((node) => node.code)).toEqual(['90'])
      expect(tree[0]!.children.map((node) => node.code)).toEqual(['91.01', '92.01'])
    })

    it('has that chapter as its path and the chapter\'s other codes beside it', () => {
      const hierarchy = classificationHierarchy({ tree: buildClassificationTree(listed), code: '91.01' })
      expect(hierarchy?.parents.map((node) => node.code)).toEqual(['90'])
      expect(hierarchy?.siblings.map((node) => node.code)).toEqual(['92.01'])
    })

    it('opens that chapter for a search that finds it', () => {
      expect([...getSearchMatchesWithAncestors(listed, 'surplus')]).toEqual(expect.arrayContaining(['92.01', '90']))
      expect(getSearchMatchesWithAncestors(listed, '92.01').has('92')).toBe(false)
    })
  })

  describe('mergeClassifications', () => {
    it('keeps the first list\'s names and places, and takes from the added one only the codes it lacks', () => {
      const merged = mergeClassifications(
        [{ code: '91.01', name: 'Reserves', parent: '90' }],
        [
          { code: '91.01', name: 'Rezerve' },
          { code: '65.02.03', name: 'Invatamant primar' },
        ],
      )
      expect(merged).toEqual([
        { code: '91.01', name: 'Reserves', parent: '90' },
        { code: '65.02.03', name: 'Invatamant primar' },
      ])
    })
  })

  describe('classificationHierarchy', () => {
    const tree = buildClassificationTree([
      { code: '65', name: 'Education' },
      { code: '65.02.03', name: 'Primary' },
      { code: '65.02.04', name: 'Secondary' },
      { code: '68', name: 'Social Protection' },
    ])

    it('gives a chapter its children and the other chapters', () => {
      const hierarchy = classificationHierarchy({ tree, code: '65' })
      expect(hierarchy?.parents).toEqual([])
      expect(hierarchy?.children.map((node) => node.code)).toEqual(['65.02'])
      expect(hierarchy?.siblings.map((node) => node.code)).toEqual(['68'])
    })

    it('names the path from the chapter down, through a level no list names', () => {
      const hierarchy = classificationHierarchy({ tree, code: '65.02.03' })
      expect(hierarchy?.parents.map((node) => [node.code, node.name])).toEqual([['65', 'Education'], ['65.02', '']])
      expect(hierarchy?.siblings.map((node) => node.code)).toEqual(['65.02.04'])
    })

    it('is null for a code the tree does not hold', () => {
      expect(classificationHierarchy({ tree, code: '99' })).toBeNull()
    })
  })

  describe('codeMatchesSearch', () => {
    const classifications: FlatClassification[] = [
      { code: '68', name: 'Social Protection', description: undefined },
      { code: '68.03', name: 'Elderly Care', description: undefined },
      { code: '68.03.01', name: 'Nursing Homes', description: undefined },
    ]

    it('returns true for empty search', () => {
      expect(codeMatchesSearch('68', classifications, '')).toBe(true)
    })

    it('returns true if code name matches', () => {
      expect(codeMatchesSearch('68', classifications, 'social')).toBe(true)
    })

    it('returns true if code matches', () => {
      expect(codeMatchesSearch('68.03', classifications, '68.03')).toBe(true)
    })

    it('returns true if descendant matches', () => {
      expect(codeMatchesSearch('68', classifications, 'nursing')).toBe(true)
    })

    it('returns false if no match', () => {
      expect(codeMatchesSearch('68', classifications, 'education')).toBe(false)
    })
  })
})
