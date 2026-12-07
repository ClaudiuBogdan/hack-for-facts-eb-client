import { describe, expect, it } from 'vitest'
import { resolveViewerBody } from './viewer-look.gate'

describe('resolveViewerBody', () => {
  it('waits while the map state is the empty one, whatever the status says', () => {
    expect(resolveViewerBody({ status: 'loading', hasMapState: false })).toBe('place')
    expect(resolveViewerBody({ status: 'ready', hasMapState: false })).toBe('place')
  })

  it('mounts the viewer as soon as the map state is in, before the values', () => {
    expect(resolveViewerBody({ status: 'loading', hasMapState: true })).toBe('viewer')
    expect(resolveViewerBody({ status: 'ready', hasMapState: true })).toBe('viewer')
  })

  it('keeps the viewer mounted when the values fail, and reports a map that cannot be read', () => {
    expect(resolveViewerBody({ status: 'error', hasMapState: true })).toBe('viewer')
    expect(resolveViewerBody({ status: 'error', hasMapState: false })).toBe('error')
    expect(resolveViewerBody({ status: 'unavailable', hasMapState: false })).toBe('unavailable')
  })
})
