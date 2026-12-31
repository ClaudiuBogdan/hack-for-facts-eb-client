import { describe, expect, it, vi } from 'vitest'
import { getProgressStatusLabel } from './filter-constants'

const reader = vi.hoisted(() => ({ language: 'en' }))
vi.mock('@lingui/core/macro', () => ({ t: (text: TemplateStringsArray) => `${reader.language}: ${text.join('')}` }))

describe('the words of the status filter', () => {
  it('are translated when they are shown, not once for every reader', () => {
    expect(getProgressStatusLabel('mixed')).toBe('en: Several states')

    reader.language = 'ro'
    expect(getProgressStatusLabel('mixed')).toBe('ro: Several states')
  })
})
