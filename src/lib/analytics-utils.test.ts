import { describe, expect, it } from 'vitest'
import { getChapterMap, getIncomeSubchapterMap, useChapterMap, useIncomeSubchapterMap } from './analytics-utils'

describe('functional chapter names (QA SEO-037)', () => {
  it('names the chapters from the bundled classification, in each locale', () => {
    expect(getChapterMap('ro').get('66')).toBe('Sănătate')
    expect(getChapterMap('ro').get('84')).toBe('Transporturi')
    expect(getChapterMap('en').get('66')).toBe('Health')
    expect(getChapterMap('en').get('84')).toBe('Transport')
  })

  it('names the income subchapters, in each locale', () => {
    expect(getIncomeSubchapterMap('ro').get('07.02')).toBe('Impozit pe terenuri')
    expect(getIncomeSubchapterMap('en').get('07.02')).toBe('Tax on land')
  })

  it('has the names at once, the same map each time, so a render never waits for them', () => {
    // The tests' Lingui locale is English.
    expect(useChapterMap().data.get('66')).toBe('Health')
    expect(useChapterMap().data).toBe(useChapterMap().data)
    expect(useIncomeSubchapterMap().data.get('07.02')).toBe('Tax on land')
    expect(getChapterMap('ro')).toBe(getChapterMap('ro'))
  })
})
