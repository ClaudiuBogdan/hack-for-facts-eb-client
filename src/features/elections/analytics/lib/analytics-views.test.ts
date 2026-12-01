import { describe, expect, it } from 'vitest'
import { putereText, viewSpec } from './analytics-views'

describe('putereText: Hartă › Putere follows the election shown', () => {
  it('maps a candidate for a presidential round', () => {
    expect(putereText('p2014b')).toEqual({ title: 'Unde e puternic un candidat', note: 'Partea candidatului din voturile valabile ale fiecărui județ, la Președinte 2014, turul 2.' })
  })

  it('names another election, never the Chamber 2024 it does not show', () => {
    const { title, note } = putereText('cj2004')
    expect(title).toBe('Unde e puternic un partid')
    expect(note).toBe('Partea partidului din voturile valabile ale fiecărui județ, la Consilii județene 2004.')
    expect(note).not.toMatch(/Camera 2024/u)
  })

  it('names the localities only at the Chamber 2024, the default', () => {
    expect(putereText('c2024').note).toBe('Partea partidului din voturile valabile ale fiecărui județ, la Camera 2024; cu un județ ales, a fiecărei localități.')
    expect(putereText()).toEqual(putereText('c2024'))
  })

  it('reaches the view’s Putere section', () => {
    const putere = viewSpec('harta', undefined, 'p2019a').sections.find((section) => section.key === 'putere')
    expect(putere?.title).toBe('Unde e puternic un candidat')
  })
})
