import { describe, expect, it } from 'vitest'
import { isFullHeightPage } from './full-height-page'

describe('isFullHeightPage', () => {
  it('holds for a public map page only', () => {
    expect(isFullHeightPage('/maps/public/73dyMJXG1FLg')).toBe(true)
    expect(isFullHeightPage('/maps/public/73dyMJXG1FLg/')).toBe(true)
    for (const path of ['/maps', '/maps/public', '/maps/editor/new', '/maps/public/a/b', '/map']) expect(isFullHeightPage(path)).toBe(false)
  })
})
