import { describe, expect, it } from 'vitest'
import { listReadFailure } from './list-read-failure'

const refusal = () => Object.assign(new Error('refused'), { code: 'AUTH_REQUIRED' })

describe('listReadFailure', () => {
  it('is none when nothing failed', () => {
    expect(listReadFailure({ isError: false, error: null, isFetchNextPageError: false, rowCount: 20 })).toBe('none')
  })

  it('is none when a later page is refused with rows on screen: the sign-in control stands where „more" was', () => {
    expect(listReadFailure({ isError: true, error: refusal(), isFetchNextPageError: true, rowCount: 20 })).toBe('none')
  })

  it('keeps the rows when a later page failed', () => {
    expect(listReadFailure({ isError: true, error: new Error('down'), isFetchNextPageError: true, rowCount: 20 })).toBe('later-page')
  })

  it('is the list when there are no rows to keep', () => {
    expect(listReadFailure({ isError: true, error: new Error('down'), isFetchNextPageError: false, rowCount: 0 })).toBe('list')
    expect(listReadFailure({ isError: true, error: refusal(), isFetchNextPageError: false, rowCount: 0 })).toBe('list')
  })

  it('keeps the rows while the whole list is read again after a later page failed', () => {
    expect(listReadFailure({ isError: true, error: new Error('down'), isFetchNextPageError: false, isRefetching: true, rowCount: 20 })).toBe('none')
    expect(listReadFailure({ isError: true, error: new Error('down'), isFetchNextPageError: false, isRefetching: true, rowCount: 0 })).toBe('list')
  })

  it('is the list when a refresh of the whole list failed, rows or not', () => {
    expect(listReadFailure({ isError: true, error: new Error('down'), isFetchNextPageError: false, rowCount: 20 })).toBe('list')
  })
})
