import { describe, expect, it, vi } from 'vitest'
import { periodFiguresText } from './profile-period-text'

vi.mock('@/lib/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/utils')>()), getUserLocale: () => 'ro' }))

describe('periodFiguresText', () => {
  it('says a period by its direct money and its contracts', () => {
    expect(periodFiguresText(4_835_000, 1)).toMatch(/^4,8\smil\.\slei · 1 contract$/u)
    expect(periodFiguresText(null, 0)).toBeNull()
  })

  it('says purchases with no published value by their count, never as a period with none (PROC-001)', () => {
    expect(periodFiguresText(null, 0, 3)).toBe('3 achiziții directe')
    expect(periodFiguresText(null, 2, 1)).toBe('1 achiziție directă · 2 contracte')
  })

  it('counts the contracts in its page’s own words, when the page gives them', () => {
    expect(periodFiguresText(null, 2, 1, (count) => `${count} de amândouă felurile`)).toBe('1 achiziție directă · 2 de amândouă felurile')
  })
})
