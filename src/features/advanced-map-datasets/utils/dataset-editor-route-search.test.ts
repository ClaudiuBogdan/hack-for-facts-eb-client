import { afterEach, describe, expect, it } from 'vitest'
import { readDatasetEditorSearchString } from './dataset-editor-route-search'

afterEach(() => {
  window.history.replaceState(null, '', '/')
})

describe('readDatasetEditorSearchString', () => {
  it('never reads the address for a key the route read as unreadable (present and undefined)', () => {
    window.history.replaceState(null, '', '/maps/datasets/new?draftId=123')
    expect(readDatasetEditorSearchString({ draftId: undefined }, 'draftId')).toBeUndefined()
  })

  it('reads the address for a key the route search does not carry', () => {
    window.history.replaceState(null, '', '/maps/datasets/new?draftId=d-1')
    expect(readDatasetEditorSearchString({}, 'draftId')).toBe('d-1')
  })

  it('prefers the route search’s text', () => {
    window.history.replaceState(null, '', '/maps/datasets/new?draftId=d-1')
    expect(readDatasetEditorSearchString({ draftId: 'd-2' }, 'draftId')).toBe('d-2')
  })
})
